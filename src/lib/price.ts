import YahooFinance from "yahoo-finance2";

const yf = new (YahooFinance as any)({ suppressNotices: ["yahooSurvey"] });

// Market → Yahoo Finance suffix mapping
const YAHOO_SUFFIX: Record<string, string> = {
  Vietnam: ".VN",
  VN: ".VN",
  Indonesia: ".JK",
  ID: ".JK",
  Malaysia: ".KL",
  MY: ".KL",
  Philippines: ".PS",
  PH: ".PS",
  Thailand: ".BK",
  TH: ".BK",
  Singapore: ".SI",
  SG: ".SI",
};

// Market → local currency
export const MARKET_CURRENCY: Record<string, string> = {
  Vietnam: "VND",
  VN: "VND",
  Indonesia: "IDR",
  ID: "IDR",
  Malaysia: "MYR",
  MY: "MYR",
  Philippines: "PHP",
  PH: "PHP",
  Thailand: "THB",
  TH: "THB",
  Singapore: "SGD",
  SG: "SGD",
};

// Annual FX drag vs USD (from EC strategy doc)
export const CURRENCY_DRAG: Record<string, number> = {
  VND: -0.03,
  IDR: -0.04,
  PHP: -0.02,
  MYR: -0.015,
  SGD: 0,
  THB: -0.02,
  USD: 0,
};

export interface PriceData {
  price: number;
  currency: string;
  date: string;
  marketCap: number | null;
  sharesOutstanding: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  /** Forward annual dividend per share in local currency (Yahoo quote.dividendRate) */
  dividendRate: number | null;
  /** Forward annual dividend yield as a decimal fraction (Yahoo quote.dividendYield / 100) */
  dividendYield: number | null;
}

export interface CompanyProfile {
  name: string;
  sector: string;
  industry: string;
  currency: string;
  exchange: string;
  isBank: boolean;
}

/** Build the Yahoo Finance ticker symbol */
export function yahooTicker(ticker: string, market: string): string {
  const suffix = YAHOO_SUFFIX[market] || "";
  const clean = ticker.toUpperCase().replace(/\s+/g, "");
  if (clean.includes(".")) return clean;
  const overseas: Record<string, string> = {
    SE: "SE",
    GRAB: "GRAB",
    GOTO: "GOTO",
  };
  if (overseas[clean]) return overseas[clean];
  return clean + suffix;
}

/** Fetch latest closing price */
export async function getLatestPrice(ticker: string, market: string): Promise<PriceData | null> {
  try {
    const symbol = yahooTicker(ticker, market);
    const quote: any = await yf.quote(symbol);
    if (!quote || !quote.regularMarketPrice) return null;

    // Yahoo stores dividendYield as a percentage (e.g. 2.72 = 2.72%), convert to decimal
    const rawDivYield = typeof quote.dividendYield === "number" && quote.dividendYield > 0
      ? quote.dividendYield / 100
      : null;

    return {
      price: quote.regularMarketPrice,
      currency: quote.currency || MARKET_CURRENCY[market] || "USD",
      date: quote.regularMarketTime
        ? new Date(quote.regularMarketTime).toISOString().split("T")[0]
        : new Date().toISOString().split("T")[0],
      marketCap: quote.marketCap || null,
      sharesOutstanding: quote.sharesOutstanding || null,
      fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh || null,
      fiftyTwoWeekLow: quote.fiftyTwoWeekLow || null,
      dividendRate: typeof quote.dividendRate === "number" && quote.dividendRate > 0 ? quote.dividendRate : null,
      dividendYield: rawDivYield,
    };
  } catch (e) {
    console.error(`Failed to fetch price for ${ticker} (${market}):`, e);
    return null;
  }
}

/** Fetch company profile info */
export async function getCompanyProfile(
  ticker: string,
  market: string
): Promise<CompanyProfile | null> {
  try {
    const symbol = yahooTicker(ticker, market);
    const quote: any = await yf.quote(symbol);
    if (!quote) return null;

    const sector = quote.sector || "";
    const industry = quote.industry || "";
    const isBank =
      sector.toLowerCase().includes("financial") ||
      industry.toLowerCase().includes("bank") ||
      industry.toLowerCase().includes("banking");

    return {
      name: quote.longName || quote.shortName || ticker,
      sector,
      industry,
      currency: quote.currency || MARKET_CURRENCY[market] || "USD",
      exchange: quote.fullExchangeName || market,
      isBank,
    };
  } catch (e) {
    console.error(`Failed to fetch profile for ${ticker}:`, e);
    return null;
  }
}

/** Fetch historical financials using fundamentalsTimeSeries (v3 recommended) */
export async function getHistoricalFinancials(ticker: string, market: string): Promise<any> {
  try {
    const symbol = yahooTicker(ticker, market);

    // Use fundamentalsTimeSeries — the modern endpoint that actually returns data
    const timeSeries: any[] = await yf.fundamentalsTimeSeries(symbol, {
      period1: "2018-01-01",
      period2: new Date().toISOString().split("T")[0],
      type: "annual",
      module: "all",
    });

    // Also fetch financialData and defaultKeyStatistics via quoteSummary (these still work)
    let summary: any = {};
    try {
      summary = await yf.quoteSummary(symbol, {
        modules: ["financialData", "defaultKeyStatistics"] as any,
      });
    } catch (_) {
      // Not critical
    }

    return { timeSeries, summary };
  } catch (e) {
    console.error(`Failed to fetch financials for ${ticker}:`, e);
    return null;
  }
}

/**
 * Fetch per-year dividend-per-share history from Yahoo's chart events API.
 * This is more complete than the CF statement's `commonStockDividendPaid`,
 * which is missing for many SE Asian tickers on Yahoo.
 *
 * Returns a map of { year → total DPS paid that calendar year } in local currency.
 * Returns an empty object if no dividend data is available.
 */
export async function getHistoricalDividends(
  ticker: string,
  market: string
): Promise<Record<number, number>> {
  try {
    const symbol = yahooTicker(ticker, market);
    const url = `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&events=div&range=7y`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return {};
    const json = await res.json();
    const divEvents: Record<string, { date: number; amount: number }> =
      json?.chart?.result?.[0]?.events?.dividends ?? {};

    // Sum all dividend payments within each calendar year
    const byYear: Record<number, number> = {};
    for (const d of Object.values(divEvents)) {
      const yr = new Date(d.date * 1000).getFullYear();
      byYear[yr] = (byYear[yr] ?? 0) + d.amount;
    }
    return byYear;
  } catch {
    return {};
  }
}

/** Approximate USD exchange rate for a currency */
export function approxUsdRate(currency: string): number {
  const rates: Record<string, number> = {
    VND: 25500,
    IDR: 16200,
    MYR: 4.5,
    PHP: 57,
    THB: 35,
    SGD: 1.35,
    USD: 1,
  };
  return rates[currency] || 1;
}
