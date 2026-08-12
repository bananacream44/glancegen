/**
 * investing-com.ts
 *
 * Fetches financial statement data from investing.com using Playwright.
 * Supplements the Yahoo Finance data with fields Yahoo doesn't provide:
 * gross profit, COGS, SG&A, interest expense, capex, dividends paid,
 * granular balance sheet line items, and D&A.
 *
 * Flow:
 *   1. Search API (no auth) → resolve ticker to slug + internal ID
 *   2. Playwright (headless Chromium) → load IS / BS / CF pages, bypassing Cloudflare
 *   3. DOM evaluation → extract financial tables as structured JSON
 */

import { chromium as chromiumExtra } from "playwright-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import type { Browser } from "playwright";

// Apply stealth plugin to evade Cloudflare managed challenge
chromiumExtra.use(StealthPlugin());

// ── Types ──────────────────────────────────────────────────────────────────

/** Raw per-statement table data from the DOM */
interface TableData {
  years: number[];
  data: Record<string, (number | null)[]>;
}

/** Structured output — all monetary values in ABSOLUTE local currency units (not millions) */
export interface InvestingComData {
  slug: string;
  id: number;

  // Income Statement
  isYears: number[];
  revenue: (number | null)[];
  cogs: (number | null)[];
  grossProfit: (number | null)[];
  sga: (number | null)[];
  operatingIncome: (number | null)[];
  interestExpense: (number | null)[];
  ebt: (number | null)[];
  incomeTax: (number | null)[];
  netIncome: (number | null)[];
  dilutedEPS: (number | null)[];          // actual currency (e.g. VND/share)
  dilutedSharesAbs: (number | null)[];    // absolute share count
  ebitda: (number | null)[];
  da: (number | null)[];                  // D&A (from CF statement)

  // Balance Sheet
  bsYears: number[];
  bsCash: (number | null)[];
  shortTermInvestments: (number | null)[];
  receivables: (number | null)[];
  inventory: (number | null)[];
  currentAssets: (number | null)[];
  ppe: (number | null)[];
  ltInvestments: (number | null)[];
  intangibles: (number | null)[];
  totalAssets: (number | null)[];
  accountsPayable: (number | null)[];
  currentLiabilities: (number | null)[];
  ltDebt: (number | null)[];
  totalLiabilities: (number | null)[];
  minorityInterest: (number | null)[];
  totalEquity: (number | null)[];

  // Cash Flow
  cfYears: number[];
  operatingCF: (number | null)[];
  capex: (number | null)[];
  dividendsPaid: (number | null)[];
  fcf: (number | null)[];
}

// ── Exchange mapping for market → investing.com exchange label ─────────────

const MARKET_EXCHANGES: Record<string, string[]> = {
  Vietnam: ["Ho Chi Minh", "Hanoi", "Vietnam"],
  Indonesia: ["Jakarta", "IDX", "Indonesia"],
  Malaysia: ["Kuala Lumpur", "KLSE", "Malaysia"],
  Philippines: ["Philippine", "PSE", "Philippines"],
  Thailand: ["Bangkok", "SET", "Thailand"],
  Singapore: ["Singapore", "SGX"],
  "Overseas Listed": [],
};

// ── Browser singleton ──────────────────────────────────────────────────────

let _browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (_browser && _browser.isConnected()) return _browser;
  _browser = await chromiumExtra.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-blink-features=AutomationControlled",
    ],
  }) as unknown as Browser;
  return _browser;
}

// ── Search API ─────────────────────────────────────────────────────────────

/** Resolve a ticker + market to an investing.com slug and internal ID */
export async function searchInvestingCom(
  ticker: string,
  market: string
): Promise<{ slug: string; id: number } | null> {
  try {
    const url = `https://api.investing.com/api/search/v2/search?q=${encodeURIComponent(ticker)}&domain=www.investing.com`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "application/json",
        "domain-id": "www.investing.com",
        Referer: "https://www.investing.com/",
      },
    });
    if (!res.ok) return null;
    const json = await res.json();
    const quotes: any[] = json.quotes || [];

    const validExchanges = MARKET_EXCHANGES[market] || [];

    // Prefer exact ticker + exchange match
    const match =
      quotes.find(
        (q) =>
          q.symbol?.toUpperCase() === ticker.toUpperCase() &&
          validExchanges.some((ex) =>
            (q.exchange || "").toLowerCase().includes(ex.toLowerCase())
          )
      ) ||
      // Fall back to any exchange for "Overseas Listed"
      quotes.find(
        (q) =>
          q.symbol?.toUpperCase() === ticker.toUpperCase() &&
          q.type?.startsWith("Stock")
      );

    if (!match) return null;

    // url is like "/equities/fpt-corp" → slug is "fpt-corp"
    const slug = (match.url as string).replace(/^\/equities\//, "");
    return { slug, id: match.id as number };
  } catch (e) {
    console.error("[investing-com] search error:", e);
    return null;
  }
}

// ── Page fetcher ───────────────────────────────────────────────────────────

/**
 * Extract the financial table from an investing.com financial statement page.
 * Waits for Cloudflare to clear, then scrapes the data table via DOM evaluation.
 */
async function fetchTableData(url: string): Promise<TableData | null> {
  const browser = await getBrowser();
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    locale: "en-US",
    viewport: { width: 1280, height: 800 },
    extraHTTPHeaders: {
      "Accept-Language": "en-US,en;q=0.9",
    },
  });

  const page = await context.newPage();

  try {
    // Navigate and wait for Cloudflare + data to load
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });

    // Wait until Cloudflare challenge is gone (title changes from "Just a moment...")
    // and a table or financial data element is present
    await page.waitForFunction(
      () => !document.title.includes("Just a moment"),
      { timeout: 20000 }
    );

    // Wait for table content to appear
    await page
      .waitForSelector("table, [data-test='financials-table'], .genTbl", {
        timeout: 15000,
      })
      .catch(() => null);

    // Small settle delay
    await page.waitForTimeout(1500);

    // Pass the evaluate body as a raw string so tsx/esbuild never processes it
    // and cannot inject __name() helpers that are absent in the browser context.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result: TableData | null = await (page.evaluate as any)(/* js */ `(function() {
      var parseNum = function(text) {
        if (!text) return null;
        var clean = text.trim()
          .replace(/,/g, '')
          .replace(/\\(([^)]+)\\)/, '-$1')
          .replace(/^[\\u2014\\u2013]$|^N\\/A$|^NM$/, '');
        if (!clean || clean === '-') return null;
        var n = parseFloat(clean);
        return isNaN(n) ? null : n;
      };

      var allRows = Array.from(document.querySelectorAll('tr'));
      var years = [];
      var yearColIndices = [];
      var headerRowEl = null;

      for (var ri = 0; ri < allRows.length; ri++) {
        var row = allRows[ri];
        var cells = Array.from(row.querySelectorAll('th, td'));
        var found = [];
        for (var ci = 0; ci < cells.length; ci++) {
          var text = (cells[ci].textContent || '').trim();
          // Year cells may contain just "2021" or "202131/12" (year + date suffix)
          var yearMatch = text.match(/^(20(?:1[5-9]|2[0-9]))/);
          if (yearMatch) {
            found.push({ idx: ci, year: parseInt(yearMatch[1], 10) });
          }
        }
        if (found.length >= 2) {
          years = found.map(function(f) { return f.year; });
          yearColIndices = found.map(function(f) { return f.idx; });
          headerRowEl = row;
          break;
        }
      }

      if (!headerRowEl || years.length === 0) return null;

      var tableEl = headerRowEl.closest('table');
      var dataRows;
      if (tableEl) {
        dataRows = Array.from(tableEl.querySelectorAll('tr')).filter(function(r) { return r !== headerRowEl; });
      } else {
        dataRows = [];
        var el = headerRowEl.nextElementSibling;
        while (el && el.tagName === 'TR') { dataRows.push(el); el = el.nextElementSibling; }
      }

      // Label column is the last column before the first year column
      var labelColIdx = yearColIndices.length > 0 ? Math.max(0, yearColIndices[0] - 1) : 0;

      var data = {};
      for (var di = 0; di < dataRows.length; di++) {
        var drow = dataRows[di];
        var dcells = Array.from(drow.querySelectorAll('td'));
        if (dcells.length === 0) continue;
        // If the row has fewer cells than the last year column, skip (collapsed sub-rows)
        if (dcells.length <= yearColIndices[yearColIndices.length - 1]) continue;
        var label = (dcells[labelColIdx] ? (dcells[labelColIdx].textContent) : '') || '';
        label = label.trim();
        if (!label || label.length > 100) continue;
        var values = yearColIndices.map(function(colIdx) {
          var cell = dcells[colIdx];
          return cell ? parseNum(cell.textContent || '') : null;
        });
        if (values.some(function(v) { return v !== null; })) {
          data[label] = values;
        }
      }

      return { years: years, data: data };
    })()`
    );

    return result;
  } catch (e) {
    console.error(`[investing-com] fetch error for ${url}:`, e);
    return null;
  } finally {
    await context.close();
  }
}

// ── Label matcher ──────────────────────────────────────────────────────────

/**
 * Find first key in data matching any of the patterns.
 * Tries exact case-insensitive match first, then substring match.
 * This ensures "net income" matches "Net Income" before "Net Income to Company".
 */
function pick(
  data: Record<string, (number | null)[]>,
  patterns: string[],
  years: number[]
): (number | null)[] {
  const keys = Object.keys(data);
  for (const pattern of patterns) {
    const patLower = pattern.toLowerCase();
    // 1. Prefer exact match
    const exact = keys.find((k) => k.toLowerCase() === patLower);
    if (exact) return data[exact];
    // 2. Fall back to substring match
    const sub = keys.find((k) => k.toLowerCase().includes(patLower));
    if (sub) return data[sub];
  }
  return years.map(() => null);
}

/** Scale millions → absolute (×1e6). Leaves null as null. EPS/shares handled separately. */
function scale(arr: (number | null)[], factor = 1e6): (number | null)[] {
  return arr.map((v) => (v == null ? null : v * factor));
}

// ── Main export ────────────────────────────────────────────────────────────

/**
 * Fetch all available financial data from investing.com for a given ticker.
 * Returns null if the company is not found or pages fail to load.
 */
export async function getInvestingComData(
  ticker: string,
  market: string
): Promise<InvestingComData | null> {
  // Step 1: resolve slug
  const found = await searchInvestingCom(ticker, market);
  if (!found) {
    console.warn(`[investing-com] ${ticker} (${market}) not found in search`);
    return null;
  }
  const { slug, id } = found;
  const base = `https://www.investing.com/equities/${slug}`;

  // Step 2: fetch all three pages in parallel
  const [isTable, bsTable, cfTable] = await Promise.all([
    fetchTableData(`${base}-income-statement`),
    fetchTableData(`${base}-balance-sheet`),
    fetchTableData(`${base}-cash-flow`),
  ]);

  if (!isTable && !bsTable && !cfTable) {
    console.warn(`[investing-com] all pages failed for ${ticker}`);
    return null;
  }

  // ── Income Statement ──
  const isYears = isTable?.years ?? [];
  const isData = isTable?.data ?? {};

  // D&A derived from EBITDA − Operating Income (more reliable than CF statement on this site)
  const ebitdaRaw = pick(isData, ["ebitda"], isYears);
  const ebitRaw = pick(isData, ["operating income", "operating profit", "ebit"], isYears);
  const daRaw: (number | null)[] = ebitdaRaw.map((ebitda, i) => {
    const ebit = ebitRaw[i];
    return ebitda != null && ebit != null ? ebitda - ebit : null;
  });

  // ── Balance Sheet ──
  const bsYears = bsTable?.years ?? [];
  const bsData = bsTable?.data ?? {};

  // ── Cash Flow ──
  const cfYears = cfTable?.years ?? [];
  const cfData = cfTable?.data ?? {};

  return {
    slug,
    id,

    // Income Statement (monetary values in millions → scale to absolute)
    isYears,
    revenue: scale(pick(isData, ["total revenues", "total revenue", "revenues"], isYears)),
    cogs: scale(pick(isData, ["cost of revenues", "cost of goods sold", "cost of revenue"], isYears)),
    grossProfit: scale(pick(isData, ["gross profit"], isYears)),
    // investing.com lumps SG&A into "Other Operating Expenses, Total"
    sga: scale(pick(isData, [
      "selling general & admin",
      "sg&a",
      "selling, general",
      "other operating expenses, total",
    ], isYears)),
    operatingIncome: scale(pick(isData, ["operating income", "operating profit", "ebit"], isYears)),
    // "Interest Expense, Total" is the gross interest cost (negative = expense)
    interestExpense: scale(pick(isData, [
      "interest expense, total",
      "interest expense",
    ], isYears)),
    ebt: scale(pick(isData, [
      "ebt, incl. unusual items",
      "ebt, excl. unusual items",
      "earnings before tax",
      "income before tax",
      "ebt",
    ], isYears)),
    incomeTax: scale(pick(isData, ["income tax expense", "income tax", "tax expense"], isYears)),
    // Exact "Net Income" match prevents picking "Net Income to Company" (before minority interest)
    netIncome: scale(pick(isData, ["net income", "net profit"], isYears)),
    // EPS is per-share, not in millions — no scaling
    dilutedEPS: pick(isData, ["diluted eps - continuing", "diluted eps", "diluted earnings per share"], isYears),
    // Shares are in millions on investing.com → scale to absolute
    dilutedSharesAbs: scale(
      pick(isData, ["diluted weighted average shares", "diluted shares outstanding", "diluted shares"], isYears)
    ),
    ebitda: scale(pick(isData, ["ebitda"], isYears)),
    // D&A derived from EBITDA − Operating Income
    da: scale(daRaw),

    // Balance Sheet — only summary totals are visible without account expansion
    bsYears,
    bsCash: scale(pick(bsData, ["cash and equivalents", "cash & equivalents", "cash and cash equivalents", "cash"], bsYears)),
    shortTermInvestments: scale(pick(bsData, ["short term investments", "short-term investments"], bsYears)),
    receivables: scale(pick(bsData, ["total receivables", "accounts receivable", "receivables"], bsYears)),
    inventory: scale(pick(bsData, ["inventory", "inventories"], bsYears)),
    currentAssets: scale(pick(bsData, ["total current assets", "current assets"], bsYears)),
    ppe: scale(pick(bsData, ["net ppe", "property, plant", "net property", "fixed assets"], bsYears)),
    ltInvestments: scale(pick(bsData, ["long-term investments", "long term investments"], bsYears)),
    intangibles: scale(pick(bsData, ["intangible assets", "intangibles", "goodwill"], bsYears)),
    totalAssets: scale(pick(bsData, ["total assets"], bsYears)),
    accountsPayable: scale(pick(bsData, ["accounts payable"], bsYears)),
    currentLiabilities: scale(pick(bsData, ["total current liabilities", "current liabilities"], bsYears)),
    ltDebt: scale(pick(bsData, ["long-term debt", "long term debt", "total debt"], bsYears)),
    totalLiabilities: scale(pick(bsData, ["total liabilities"], bsYears)),
    minorityInterest: scale(pick(bsData, ["minority interest", "non-controlling interest"], bsYears)),
    totalEquity: scale(pick(bsData, ["total equity", "stockholders equity", "shareholders equity"], bsYears)),

    // Cash Flow — only summary lines visible (no capex/dividends breakdown)
    cfYears,
    operatingCF: scale(pick(cfData, ["cash from operations", "operating cash flow", "net cash from operating"], cfYears)),
    capex: scale(pick(cfData, ["capital expenditure", "capex", "purchases of property"], cfYears)),
    dividendsPaid: scale(pick(cfData, ["dividends paid", "dividend payments", "cash dividends"], cfYears)),
    fcf: scale(pick(cfData, ["levered free cash flow", "free cash flow", "fcf"], cfYears)),
  };
}

/** Safely close the shared browser — call on server shutdown if needed */
export async function closeInvestingComBrowser(): Promise<void> {
  if (_browser) {
    await _browser.close();
    _browser = null;
  }
}
