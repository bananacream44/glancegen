import {
  GlanceData,
  HistoricalYear,
  MultipleYear,
  Projection,
  ProjectionYear,
  ExitCalc,
  Shareholder,
  BalanceSheet,
  OwnershipBreakdown,
} from "./glance";
import {
  getLatestPrice,
  getCompanyProfile,
  getHistoricalFinancials,
  getHistoricalDividends,
  approxUsdRate,
  CURRENCY_DRAG,
  MARKET_CURRENCY,
} from "./price";
import { getInvestingComData, InvestingComData } from "./investing-com";
import { getCafefShareholders } from "./cafef";

/** Build a new GlanceData from scratch using Yahoo Finance data */
export async function buildNewGlance(
  ticker: string,
  market: string,
  onProgress?: (pct: number, msg: string) => void
): Promise<GlanceData> {
  const progress = onProgress || (() => {});

  // Step 1: Identify company
  progress(10, "Identifying company...");
  const profile = await getCompanyProfile(ticker, market);
  const companyName = profile?.name || ticker;
  const currency = profile?.currency || MARKET_CURRENCY[market] || "USD";
  const isBank = profile?.isBank || false;

  // Step 2: Fetch share price
  progress(20, "Fetching latest share price...");
  const priceData = await getLatestPrice(ticker, market);
  const sharePrice = priceData?.price || 0;
  const sharePriceDate = priceData?.date || new Date().toISOString().split("T")[0];
  const sharesOutstanding = priceData?.sharesOutstanding || 0;
  const marketCap = sharePrice * sharesOutstanding;
  const fxRate = approxUsdRate(currency);
  const marketCapUSD = marketCap / fxRate;

  // Step 3: Fetch historical financials (Yahoo + investing.com + dividend history in parallel)
  progress(35, "Fetching historical financial data...");
  const [financials, icData, divByYear] = await Promise.all([
    getHistoricalFinancials(ticker, market),
    getInvestingComData(ticker, market).catch((e) => {
      console.warn("[glance-builder] investing.com fetch failed:", e);
      return null;
    }),
    getHistoricalDividends(ticker, market).catch(() => ({} as Record<number, number>)),
  ]);

  // Step 4: Parse financials from fundamentalsTimeSeries, then overlay investing.com
  progress(50, "Processing financial data...");
  const historicals = mergeHistoricals(
    parseTimeSeries(financials?.timeSeries || [], sharesOutstanding, divByYear),
    icData
  );
  const latestBS = mergeBalanceSheet(
    parseBalanceSheetFromTimeSeries(financials?.timeSeries || []),
    icData
  );

  // Calculate net debt = total financial debt - (cash + short-term investments)
  // Yahoo's own `netDebt` field only subtracts bare cash, ignoring term deposits that
  // SE Asian companies routinely hold as `otherShortTermInvestments`. We compute ourselves.
  const latestTS = (financials?.timeSeries || []).sort(
    (a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()
  )[0];
  const totalFinancialDebt = n(latestTS?.totalDebt) ?? latestBS.longTermDebt;
  // Full liquidity = cash + short-term investments (term deposits, money market)
  const fullLiquidity = n(latestTS?.cashCashEquivalentsAndShortTermInvestments)
    || (latestBS.cash + latestBS.shortTermInvestment)
    || latestBS.cash;
  const netDebt = totalFinancialDebt - fullLiquidity;
  const enterpriseValue = marketCap + netDebt;
  const priceToBook = latestBS.equity > 0 ? marketCap / latestBS.equity : 0;

  // Step 5: Compute historical multiples
  progress(60, "Computing valuation multiples...");
  const multiples = computeMultiples(historicals, sharePrice, sharesOutstanding, enterpriseValue);

  // Step 6: Build projections
  progress(70, "Building projections...");
  const projections = buildProjections(
    historicals,
    sharePrice,
    sharesOutstanding,
    enterpriseValue,
    currency,
    5
  );

  // Step 7: Shareholder structure
  progress(80, "Fetching shareholder structure...");
  let shareholders: Shareholder[] = [];
  let ownershipBreakdown: OwnershipBreakdown | undefined;

  const cafefResult = await getCafefShareholders(ticker, market).catch((e) => {
    console.warn("[glance-builder] cafef shareholder fetch failed:", e);
    return null;
  });

  if (cafefResult) {
    shareholders = cafefResult.shareholders;
    ownershipBreakdown = {
      foreignPct: cafefResult.breakdown?.foreignPct ?? 0,
      statePct: cafefResult.breakdown?.statePct ?? 0,
      otherPct: cafefResult.breakdown?.otherPct ?? 0,
      asOfDate: cafefResult.breakdown?.asOfDate,
      source: "cafef.vn",
    };
  }

  progress(90, "Finalizing glance...");

  const today = new Date().toISOString().split("T")[0];

  // Build screeningMetrics from historicals so the Valuation & Ratios pane works
  const years = historicals.map(h => h.year);
  const mk = (f: (h: typeof historicals[0]) => number | null) => historicals.map(f);

  // Compute averages for forecast scenarios
  const validGrowths = historicals.slice(1).map(h => h.revenueGrowth).filter(g => isFinite(g) && g !== 0);
  const avgGrowth = validGrowths.length > 0 ? validGrowths.reduce((a,b) => a+b, 0) / validGrowths.length : 0.1;
  const validEbitMargins = historicals.map(h => h.ebitMargin).filter(m => m > 0);
  const avgEbitMargin = validEbitMargins.length > 0 ? validEbitMargins.reduce((a,b) => a+b, 0) / validEbitMargins.length : 0;
  const validNetMargins = historicals.map(h => h.netMargin).filter(m => m !== 0);
  const avgNetMargin = validNetMargins.length > 0 ? validNetMargins.reduce((a,b) => a+b, 0) / validNetMargins.length : 0;
  const validEbitdaMargins = historicals.map(h => h.ebitdaMargin).filter(m => m > 0);
  const avgEbitdaMargin = validEbitdaMargins.length > 0 ? validEbitdaMargins.reduce((a,b) => a+b, 0) / validEbitdaMargins.length : 0;
  const validROE = historicals.map(h => h.roe).filter(r => r > 0);
  const avgROE = validROE.length > 0 ? validROE.reduce((a,b)=>a+b,0) / validROE.length : 0;

  /**
   * Project historicals forward using growth rate + historical avg margins.
   * Returns { year, revenue, ebitda, ebit, npatmi, equity, totalAssets, fcf }.
   */
  function projectForward(startYear: number, startHist: typeof historicals[0], growthRate: number, nYears: number) {
    const out: { year: number; revenue: number; ebitda: number; ebit: number; npatmi: number; equity: number; totalAssets: number; fcf: number; }[] = [];
    let revenue = startHist.revenue;
    let equity = startHist.totalEquity;
    let totalAssets = startHist.totalAssets;
    // Assume retention = 70% of NPATMI, reinvested into equity/assets
    for (let i = 1; i <= nYears; i++) {
      revenue = revenue * (1 + growthRate);
      const ebitda = revenue * (avgEbitdaMargin || avgEbitMargin);
      const ebit = revenue * avgEbitMargin;
      const npatmi = revenue * avgNetMargin;
      equity = equity + npatmi * 0.7;  // retention
      totalAssets = totalAssets * (1 + growthRate * 0.8);
      const fcf = npatmi * 0.9; // rough proxy
      out.push({ year: startYear + i, revenue, ebitda, ebit, npatmi, equity, totalAssets, fcf });
    }
    return out;
  }

  const lastHist = historicals.length > 0 ? historicals[historicals.length - 1] : null;
  const lastYear = lastHist?.year || new Date().getFullYear() - 1;
  const asIsForecast = lastHist ? projectForward(lastYear, lastHist, avgGrowth, 6) : [];      // 6 years As-is
  const fullPotForecast = lastHist ? projectForward(lastYear, lastHist, 0.10, 5) : [];         // 5 years @ 10%
  const forecastYears = asIsForecast.map(f => f.year);
  const fullPotYears = fullPotForecast.map(f => f.year);

  /** Extract ratio from a forecast year */
  const fRatio = (forecast: typeof asIsForecast, f: (p: typeof asIsForecast[0]) => number | null) => forecast.map(f);

  const screeningMetrics = {
    years,
    forecastYears,
    fullPotYears,
    brokerYears: [] as number[],
    evSales: mk(h => h.revenue > 0 ? enterpriseValue / h.revenue : null),
    evEbitda: mk(h => h.ebitda > 0 ? enterpriseValue / h.ebitda : null),
    evEbit: mk(h => h.ebit > 0 ? enterpriseValue / h.ebit : null),
    pe: mk(h => h.npatmi > 0 ? marketCap / h.npatmi : null),
    pb: mk(h => h.totalEquity > 0 ? marketCap / h.totalEquity : null),
    netDebtEquity: mk(h => h.totalEquity > 0 ? (h.totalDebt - h.cash) / h.totalEquity : null),
    revenueGrowth: mk(h => h.revenueGrowth || null),
    netProfitGrowth: historicals.map((h, i) => {
      if (i === 0) return null;
      const prev = historicals[i - 1].npatmi;
      return prev > 0 ? (h.npatmi - prev) / prev : null;
    }),
    grossMargin: mk(h => h.grossProfit && h.revenue > 0 ? h.grossProfit / h.revenue : null),
    ebitMargin: mk(h => h.ebitMargin || null),
    netMargin: mk(h => h.netMargin || null),
    fcfMargin: mk(h => h.revenue > 0 && h.fcf ? h.fcf / h.revenue : null),
    sgaGrossProfit: mk(h => h.sga && h.grossProfit && h.grossProfit > 0 ? h.sga / h.grossProfit : null),
    depGrossProfit: mk(h => h.da && h.grossProfit && h.grossProfit > 0 ? h.da / h.grossProfit : null),
    intExpOpIncome: mk(h => h.interestExpense && h.ebit > 0 ? Math.abs(h.interestExpense) / h.ebit : null),
    fcfExTaxEbit: mk(h => h.ebit > 0 && h.fcf ? h.fcf / h.ebit : null),
    cfoEbitda: mk(h => h.ebitda > 0 && h.fcf ? h.fcf / h.ebitda : null),
    capexNetEarnings: mk(h => h.npatmi > 0 && h.capex ? Math.abs(h.capex) / h.npatmi : null),
    stDebtAsset: mk(h => h.totalAssets > 0 ? h.totalDebt / h.totalAssets : null),
    ltDebtNetEarnings: mk(h => h.npatmi > 0 ? h.totalDebt / h.npatmi : null),
    totalLiabEquity: mk(h => h.totalEquity > 0 ? (h.totalAssets - h.totalEquity) / h.totalEquity : null),
    roe: mk(h => h.roe || null),
    roa: mk(h => h.totalAssets > 0 ? h.npatmi / h.totalAssets : null),
    roce: mk(h => h.totalEquity + h.totalDebt > 0 ? h.ebit / (h.totalEquity + h.totalDebt) : null),
    roic: mk(h => h.roic || null),
    // EBITA/NWC: uses per-year NWC from investing.com BS (recv + inv − AP).
    // EBITA ≈ EBIT (amortisation is usually small for non-software/pharma companies).
    // Shows — when investing.com BS data is unavailable for that year.
    ebitaNwc: mk(h => h.nwc && h.nwc > 0 && h.ebit > 0 ? h.ebit / h.nwc : null),
    // Dividend yield per year.
    // h.dividendPerShare now uses: CF statement → chart events → 0 (in that priority order).
    // Final fallback for latest year only: Yahoo quote's forward dividendYield.
    divYield: historicals.map((h, i) => {
      if (h.dividendPerShare > 0 && sharePrice > 0) return h.dividendPerShare / sharePrice;
      if (i === historicals.length - 1 && priceData?.dividendYield) return priceData.dividendYield;
      return null;
    }),
    fcfYield: mk(h => marketCap > 0 && h.fcf ? h.fcf / marketCap : null),
    // As-is forecasts (computed using historical avg growth + margins)
    f_evSales: fRatio(asIsForecast, p => p.revenue > 0 ? enterpriseValue / p.revenue : null),
    f_evEbitda: fRatio(asIsForecast, p => p.ebitda > 0 ? enterpriseValue / p.ebitda : null),
    f_evEbit: fRatio(asIsForecast, p => p.ebit > 0 ? enterpriseValue / p.ebit : null),
    f_pe: fRatio(asIsForecast, p => p.npatmi > 0 ? marketCap / p.npatmi : null),
    f_pb: fRatio(asIsForecast, p => p.equity > 0 ? marketCap / p.equity : null),
    f_netDebtEquity: fRatio(asIsForecast, p => p.equity > 0 ? netDebt / p.equity : null),
    f_revenueGrowth: fRatio(asIsForecast, _p => avgGrowth),
    f_netProfitGrowth: asIsForecast.map((p, i) => {
      const prev = i === 0 ? (lastHist?.npatmi || 0) : asIsForecast[i - 1].npatmi;
      return prev > 0 ? (p.npatmi - prev) / prev : null;
    }),
    f_grossMargin: fRatio(asIsForecast, _p => null),
    f_ebitMargin: fRatio(asIsForecast, _p => avgEbitMargin),
    f_netMargin: fRatio(asIsForecast, _p => avgNetMargin),
    f_fcfMargin: fRatio(asIsForecast, p => p.revenue > 0 ? p.fcf / p.revenue : null),
    f_roe: fRatio(asIsForecast, p => p.equity > 0 ? p.npatmi / p.equity : null),
    f_roa: fRatio(asIsForecast, p => p.totalAssets > 0 ? p.npatmi / p.totalAssets : null),
    f_roce: fRatio(asIsForecast, p => (p.equity + lastHist!.totalDebt) > 0 ? p.ebit / (p.equity + lastHist!.totalDebt) : null),
    f_roic: fRatio(asIsForecast, p => p.totalAssets > 0 ? p.ebit / p.totalAssets : null),
    f_divYield: fRatio(asIsForecast, _p => null),
    f_fcfYield: fRatio(asIsForecast, p => marketCap > 0 ? p.fcf / marketCap : null),
    // Full-potential forecasts (10% growth + historical avg margins)
    fp_evSales: fRatio(fullPotForecast, p => p.revenue > 0 ? enterpriseValue / p.revenue : null),
    fp_evEbitda: fRatio(fullPotForecast, p => p.ebitda > 0 ? enterpriseValue / p.ebitda : null),
    fp_evEbit: fRatio(fullPotForecast, p => p.ebit > 0 ? enterpriseValue / p.ebit : null),
    fp_pe: fRatio(fullPotForecast, p => p.npatmi > 0 ? marketCap / p.npatmi : null),
    fp_pb: fRatio(fullPotForecast, p => p.equity > 0 ? marketCap / p.equity : null),
    fp_netDebtEquity: fRatio(fullPotForecast, p => p.equity > 0 ? netDebt / p.equity : null),
    fp_revenueGrowth: fRatio(fullPotForecast, _p => 0.10),
    fp_netProfitGrowth: fullPotForecast.map((p, i) => {
      const prev = i === 0 ? (lastHist?.npatmi || 0) : fullPotForecast[i - 1].npatmi;
      return prev > 0 ? (p.npatmi - prev) / prev : null;
    }),
    fp_grossMargin: fRatio(fullPotForecast, _p => null),
    fp_ebitMargin: fRatio(fullPotForecast, _p => avgEbitMargin),
    fp_netMargin: fRatio(fullPotForecast, _p => avgNetMargin),
    fp_fcfMargin: fRatio(fullPotForecast, p => p.revenue > 0 ? p.fcf / p.revenue : null),
    fp_roe: fRatio(fullPotForecast, p => p.equity > 0 ? p.npatmi / p.equity : null),
    fp_roa: fRatio(fullPotForecast, p => p.totalAssets > 0 ? p.npatmi / p.totalAssets : null),
    fp_roce: fRatio(fullPotForecast, p => (p.equity + lastHist!.totalDebt) > 0 ? p.ebit / (p.equity + lastHist!.totalDebt) : null),
    fp_roic: fRatio(fullPotForecast, p => p.totalAssets > 0 ? p.ebit / p.totalAssets : null),
    fp_divYield: fRatio(fullPotForecast, _p => null),
    fp_fcfYield: fRatio(fullPotForecast, p => marketCap > 0 ? p.fcf / marketCap : null),
    // Broker consensus — empty (not available from Yahoo)
    bc_evSales: [] as (number|null)[], bc_evEbitda: [] as (number|null)[], bc_evEbit: [] as (number|null)[],
    bc_pe: [] as (number|null)[], bc_pb: [] as (number|null)[], bc_netDebtEquity: [] as (number|null)[],
    bc_revenueGrowth: [] as (number|null)[], bc_netProfitGrowth: [] as (number|null)[],
    bc_grossMargin: [] as (number|null)[], bc_ebitMargin: [] as (number|null)[], bc_netMargin: [] as (number|null)[], bc_fcfMargin: [] as (number|null)[],
    bc_roe: [] as (number|null)[], bc_roa: [] as (number|null)[], bc_roce: [] as (number|null)[], bc_roic: [] as (number|null)[],
    bc_divYield: [] as (number|null)[], bc_fcfYield: [] as (number|null)[],
  };

  // Compute upside calculations (P/E, EV/EBIT) based on terminal year projections
  const termHist = asIsForecast[asIsForecast.length - 1];
  const termHistFP = fullPotForecast[fullPotForecast.length - 1];
  const terminalYear = termHist?.year || (lastYear + 5);
  const fwdPE = 15;
  const fwdEVEBIT = 10;
  const fxDrag = CURRENCY_DRAG[currency] || 0;
  const holdYears = terminalYear - lastYear;

  const buildPEUpside = (proj: typeof termHist) => {
    if (!proj || proj.npatmi <= 0) return { netIncomeTerminal: null, terminalYear, fwdPE, marketCap: null, marketCapUSD: null, exitPrice: null, impliedPB: null, accDivYield: null, totalUpside: null, irr: null, historicalPE: null, peersPE: null };
    const exitMcap = proj.npatmi * fwdPE;
    const exitMcapUSD = exitMcap / approxUsdRate(currency);
    const exitPrice = sharesOutstanding > 0 ? exitMcap / sharesOutstanding : 0;
    const impliedPB = proj.equity > 0 ? exitMcap / proj.equity : null;
    const totalReturn = marketCap > 0 ? (exitMcap - marketCap) / marketCap : 0;
    const irrLocal = marketCap > 0 ? Math.pow(exitMcap / marketCap, 1/holdYears) - 1 : 0;
    const irrUSD = irrLocal + fxDrag;
    return {
      netIncomeTerminal: proj.npatmi / 1e9,
      terminalYear, fwdPE,
      marketCap: exitMcap / 1e9,
      marketCapUSD: exitMcapUSD / 1e6,
      exitPrice, impliedPB,
      accDivYield: 0,
      totalUpside: totalReturn,
      irr: irrUSD,
      historicalPE: null, peersPE: null,
    };
  };

  const buildEVEBITUpside = (proj: typeof termHist) => {
    if (!proj || proj.ebit <= 0) return { ebit2029E: null, evEbitMult: fwdEVEBIT, ev: null, adjNetDebt: null, minorityInt: null, marketCap: null, marketCapUSD: null, exitPrice: null, accDivYield: null, totalUpside: null, irr: null };
    const exitEV = proj.ebit * fwdEVEBIT;
    const exitMcap = exitEV - netDebt;
    const exitMcapUSD = exitMcap / approxUsdRate(currency);
    const exitPrice = sharesOutstanding > 0 ? exitMcap / sharesOutstanding : 0;
    const totalReturn = marketCap > 0 ? (exitMcap - marketCap) / marketCap : 0;
    const irrLocal = marketCap > 0 && exitMcap > 0 ? Math.pow(exitMcap / marketCap, 1/holdYears) - 1 : 0;
    const irrUSD = irrLocal + fxDrag;
    return {
      ebit2029E: proj.ebit / 1e9,
      evEbitMult: fwdEVEBIT,
      ev: exitEV / 1e9,
      adjNetDebt: netDebt / 1e9,
      minorityInt: null,
      marketCap: exitMcap / 1e9,
      marketCapUSD: exitMcapUSD / 1e6,
      exitPrice,
      accDivYield: 0,
      totalUpside: totalReturn,
      irr: irrUSD,
    };
  };

  const excelUpside = buildPEUpside(termHist);
  const excelUpsideFullPot = buildPEUpside(termHistFP);
  const excelEVEBITUpside = buildEVEBITUpside(termHist);
  const excelEVEBITUpsideFullPot = buildEVEBITUpside(termHistFP);

  // Expose forecasts for the Data sheet
  (screeningMetrics as any).__asIsForecast = asIsForecast;
  (screeningMetrics as any).__fullPotForecast = fullPotForecast;

  // Build excelStats so the share pane and BS pane work for new glances
  const lastH = historicals.length > 0 ? historicals[historicals.length - 1] : null;
  const excelStats = {
    latestYear: lastH?.year || new Date().getFullYear() - 1,
    latestRevenueBn: lastH ? lastH.revenue / 1e9 : 0,
    latestRevenueMUSD: lastH ? (lastH.revenue / fxRate) / 1e6 : 0,
    latestNPATMIBn: lastH ? lastH.npatmi / 1e9 : 0,
    adtv180dUSD: 0,
    adjustedNetDebt: netDebt / 1e9,
    premium: 0,
  };

  // Compute derived fields on top of the merged balance sheet.
  // All granular fields (payables, cip, longTermInvestments, investmentProperties,
  // minorityInterests, otherCurrentAssets, otherNonCurrentAssets, nonCurrentLiabilities)
  // are now parsed directly from Yahoo in parseBalanceSheetFromTimeSeries.
  const fullBS = {
    ...latestBS,
    // Recompute NWC from parsed components
    nwc: latestBS.receivables + latestBS.inventories - latestBS.currentLiabilities,
    // Prefer actual payables (from accountsPayable); fall back to current liabilities as rough proxy
    payables: latestBS.payables || -latestBS.currentLiabilities,
    // Prefer parsed non-current liabilities over total debt as a proxy
    nonCurrentLiabilities: latestBS.nonCurrentLiabilities || latestBS.longTermDebt,
  };

  return {
    ticker: ticker.toUpperCase(),
    companyName,
    market,
    currency,
    glanceDate: today,
    sharePrice,
    sharePriceDate,
    sharesOutstanding,
    marketCap,
    marketCapUSD,
    netDebt,
    enterpriseValue,
    priceToBook,
    fiftyTwoWeekHigh: priceData?.fiftyTwoWeekHigh || null,
    fiftyTwoWeekLow: priceData?.fiftyTwoWeekLow || null,
    historicals,
    multiples,
    projections,
    shareholders,
    ownershipBreakdown,
    balanceSheet: fullBS,
    isBank,
    source: "new",
    screeningMetrics,
    excelStats,
    excelUpside,
    excelUpsideFullPot,
    excelEVEBITUpside,
    excelEVEBITUpsideFullPot,
  };
}

// ── investing.com merge helpers ────────────────────────────────────────────

/**
 * Overlay investing.com data onto the Yahoo-sourced historicals array.
 * For each year in historicals, look for a matching year in icData and fill
 * in the fields Yahoo doesn't provide (grossProfit, cogs, sga, interestExpense, da, capex).
 * Also corrects EBITDA and FCF when Yahoo's values are missing/zero.
 */
function mergeHistoricals(
  historicals: HistoricalYear[],
  icData: InvestingComData | null
): HistoricalYear[] {
  if (!icData) return historicals;

  return historicals.map((h) => {
    // Find the matching year index in each investing.com statement
    const isIdx = icData.isYears.indexOf(h.year);
    const cfIdx = icData.cfYears.indexOf(h.year);

    const gp = isIdx >= 0 ? icData.grossProfit[isIdx] ?? undefined : undefined;
    const cogs = isIdx >= 0 ? icData.cogs[isIdx] ?? undefined : undefined;
    const sga = isIdx >= 0 ? icData.sga[isIdx] ?? undefined : undefined;
    const interestExpense = isIdx >= 0 ? icData.interestExpense[isIdx] ?? undefined : undefined;
    // da is derived from IS data (EBITDA - EBIT), so indexed by isYears not cfYears
    const da = isIdx >= 0 ? icData.da[isIdx] ?? undefined : undefined;
    const capex = cfIdx >= 0 ? icData.capex[cfIdx] ?? undefined : undefined;
    const icFcf = cfIdx >= 0 ? icData.fcf[cfIdx] ?? undefined : undefined;
    const icEbitda = isIdx >= 0 ? icData.ebitda[isIdx] ?? undefined : undefined;

    const icRevenue = isIdx >= 0 ? icData.revenue[isIdx] ?? undefined : undefined;
    const icEbit = isIdx >= 0 ? icData.operatingIncome[isIdx] ?? undefined : undefined;
    const icNetIncome = isIdx >= 0 ? icData.netIncome[isIdx] ?? undefined : undefined;

    // ── Per-year NWC from investing.com BS ──────────────────────────────────
    // NWC = Current Assets − Current Liabilities (or more granularly: recv + inv − payables)
    // IC gives us per-year BS arrays indexed by bsYears
    const bsIdx = icData.bsYears.indexOf(h.year);
    let nwc: number | undefined;
    if (bsIdx >= 0) {
      const recv = icData.receivables[bsIdx] ?? 0;
      const inv  = icData.inventory[bsIdx] ?? 0;
      const ap   = icData.accountsPayable[bsIdx] ?? 0;
      // Prefer granular (recv + inv − AP) when all three are available; else use CA − CL
      if (recv !== 0 || inv !== 0 || ap !== 0) {
        nwc = recv + inv - ap;
      } else {
        const ca = icData.currentAssets[bsIdx] ?? 0;
        const cl = icData.currentLiabilities[bsIdx] ?? 0;
        nwc = ca > 0 || cl > 0 ? ca - cl : undefined;
      }
    }

    // Prefer Yahoo values; fall back to investing.com when Yahoo returned 0/null
    const revenue = h.revenue || icRevenue || 0;
    const ebit = h.ebit || icEbit || 0;
    const npatmi = h.npatmi || icNetIncome || 0;
    const ebitda = h.ebitda || icEbitda || 0;
    const fcf = h.fcf || icFcf || 0;

    return {
      ...h,
      revenue,
      ebit,
      npatmi,
      // investing.com overrides Yahoo when available; ?? falls back to Yahoo-sourced value
      grossProfit: gp ?? h.grossProfit,
      cogs:        cogs ?? h.cogs,
      sga:         sga ?? h.sga,
      interestExpense: interestExpense ?? h.interestExpense,
      da:          da ?? h.da,
      capex:       capex ?? h.capex,
      ebitda,
      fcf,
      // Per-year NWC: prefer IC (more granular label matching) over Yahoo's raw fields
      nwc: nwc ?? h.nwc,
      // Recompute margins based on resolved values
      ebitMargin: revenue > 0 ? ebit / revenue : h.ebitMargin,
      ebitdaMargin: revenue > 0 ? ebitda / revenue : h.ebitdaMargin,
      netMargin: revenue > 0 ? npatmi / revenue : h.netMargin,
      roe: h.totalEquity > 0 ? npatmi / h.totalEquity : h.roe,
    };
  });
}

/**
 * Overlay investing.com balance sheet data onto the Yahoo-parsed balance sheet.
 * Only fills fields that Yahoo left as 0 (not overriding good Yahoo data).
 */
function mergeBalanceSheet(
  bs: BalanceSheet,
  icData: InvestingComData | null
): BalanceSheet {
  if (!icData || icData.bsYears.length === 0) return bs;

  // Use most recent investing.com BS year
  const latestIdx = icData.bsYears.length - 1;
  const get = (arr: (number | null)[]) => arr[latestIdx] ?? undefined;

  return {
    ...bs,
    cash: bs.cash || get(icData.bsCash) || 0,
    shortTermInvestment: bs.shortTermInvestment || get(icData.shortTermInvestments) || 0,
    receivables: bs.receivables || get(icData.receivables) || 0,
    inventories: bs.inventories || get(icData.inventory) || 0,
    currentAssets: bs.currentAssets || get(icData.currentAssets) || 0,
    fixedAssets: bs.fixedAssets || get(icData.ppe) || 0,
    longTermInvestments: bs.longTermInvestments || get(icData.ltInvestments) || 0,
    totalAssets: bs.totalAssets || get(icData.totalAssets) || 0,
    // Payables: investing.com gives AP, use as proxy for payables
    payables: bs.payables || (get(icData.accountsPayable) ? -(get(icData.accountsPayable)!) : 0),
    currentLiabilities: bs.currentLiabilities || get(icData.currentLiabilities) || 0,
    longTermDebt: bs.longTermDebt || get(icData.ltDebt) || 0,
    nonCurrentLiabilities: bs.nonCurrentLiabilities || get(icData.ltDebt) || 0,
    totalLiabilities: bs.totalLiabilities || get(icData.totalLiabilities) || 0,
    minorityInterests: bs.minorityInterests || get(icData.minorityInterest) || 0,
    equity: bs.equity || get(icData.totalEquity) || 0,
    nwc:
      bs.nwc ||
      ((get(icData.currentAssets) || 0) - (get(icData.currentLiabilities) || 0)),
  };
}

/** Parse fundamentalsTimeSeries data into HistoricalYear array */
function parseTimeSeries(timeSeries: any[], sharesOutstanding: number, divByYear: Record<number, number> = {}): HistoricalYear[] {
  if (!timeSeries || timeSeries.length === 0) return [];

  // Sort by date ascending
  const sorted = [...timeSeries].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const result: HistoricalYear[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    const prev = i > 0 ? sorted[i - 1] : null;
    const year = new Date(s.date).getFullYear();

    const revenue = n(s.totalRevenue) || n(s.operatingRevenue) || 0;
    const ebit = n(s.EBIT) || n(s.operatingIncome) || 0;
    const ebitda = n(s.EBITDA) || (ebit + (n(s.reconciledDepreciation) || n(s.depreciationAndAmortization) || 0));
    const npatmi = n(s.netIncomeCommonStockholders) || n(s.netIncome) || n(s.netIncomeFromContinuingOperationNetMinorityInterest) || 0;
    const totalAssets = n(s.totalAssets) || 0;
    const totalEquity = n(s.stockholdersEquity) || n(s.commonStockEquity) || 0;
    const totalDebt = n(s.totalDebt) || n(s.currentDebtAndCapitalLeaseObligation) || 0;
    const cash = n(s.cashAndCashEquivalents) || n(s.cashCashEquivalentsAndShortTermInvestments) || n(s.cashFinancial) || 0;
    const opCF = n(s.operatingCashFlow) || 0;
    const capex = n(s.capitalExpenditure) || 0;
    const fcf = n(s.freeCashFlow) || (opCF + capex); // capex is typically negative
    const eps = n(s.dilutedEPS) || n(s.basicEPS) || (sharesOutstanding > 0 ? npatmi / sharesOutstanding : 0);
    const bvps = sharesOutstanding > 0 ? totalEquity / sharesOutstanding : 0;

    // DPS: prefer CF-statement total ÷ shares; fall back to chart events aggregated by year
    const cfDivTotal = n(s.commonStockDividendPaid) || n(s.cashDividendsPaid);
    const dps = cfDivTotal
      ? Math.abs(cfDivTotal) / (sharesOutstanding || 1)
      : (divByYear[year] ?? 0);

    const prevRevenue = prev ? (n(prev.totalRevenue) || n(prev.operatingRevenue) || 0) : 0;

    // ── Per-year NWC from Yahoo BS fields on each timeSeries entry ────────
    // Every annual entry carries a balance sheet snapshot for that year.
    // Prefer granular (recv + inv − AP); fall back to CA − CL.
    const recv = n(s.accountsReceivable) || n(s.otherReceivables) || 0;
    const inv  = n(s.inventory) || 0;
    const ap   = n(s.accountsPayable) || 0;
    const ca   = n(s.currentAssets) || 0;
    const cl   = n(s.currentLiabilities) || 0;
    const nwcYahoo: number | undefined =
      (recv !== 0 || inv !== 0 || ap !== 0)
        ? recv + inv - ap
        : (ca > 0 || cl > 0 ? ca - cl : undefined);

    // Proper ROIC = EBIT / Invested Capital.
    // Use Yahoo's investedCapital if available; fall back to (Equity + Debt - Cash).
    const investedCap = n(s.investedCapital) || (totalEquity + totalDebt - cash) || totalAssets;

    // ── P&L detail fields — populate from Yahoo directly ──────────────────
    // These are available in fundamentalsTimeSeries and don't require investing.com.
    // mergeHistoricals will override with investing.com values when available.
    const grossProfitYahoo = n(s.grossProfit) ?? undefined;
    const cogsYahoo        = n(s.costOfRevenue) ?? undefined;
    // SG&A = Selling & Marketing + General & Administrative
    const sgaYahoo = ((n(s.sellingAndMarketingExpense) || 0) + (n(s.generalAndAdministrativeExpense) || 0)) || undefined;
    // D&A from Yahoo reconciliation table (same concept as EBITDA - EBIT)
    const daYahoo = n(s.reconciledDepreciation) || n(s.depreciationAndAmortization) || undefined;
    // Interest expense: Yahoo uses interestExpenseNonOperating (excludes bank interest income)
    const intExpYahoo = n(s.interestExpenseNonOperating) ?? undefined;

    result.push({
      year,
      revenue,
      ebitda,
      ebit,
      npatmi,
      totalAssets,
      totalEquity,
      totalDebt,
      cash,
      fcf,
      // Store capex so CAPEX/Net earnings ratio can be computed (negative = outflow)
      capex: capex !== 0 ? capex : undefined,
      dividendPerShare: dps,
      eps,
      bvps,
      roe: totalEquity > 0 ? npatmi / totalEquity : 0,
      roic: investedCap > 0 ? ebit / investedCap : 0,
      revenueGrowth: prevRevenue > 0 ? (revenue - prevRevenue) / prevRevenue : 0,
      ebitMargin: revenue > 0 ? ebit / revenue : 0,
      ebitdaMargin: revenue > 0 ? ebitda / revenue : 0,
      netMargin: revenue > 0 ? npatmi / revenue : 0,
      // P&L detail from Yahoo (may be refined by investing.com in mergeHistoricals)
      grossProfit: grossProfitYahoo,
      cogs:        cogsYahoo,
      sga:         sgaYahoo,
      da:          daYahoo,
      interestExpense: intExpYahoo,
      // Per-year NWC from Yahoo BS snapshot on this entry (refined by IC in mergeHistoricals)
      nwc: nwcYahoo,
    });
  }

  return result;
}

/** Extract balance sheet from the latest timeSeries entry */
function parseBalanceSheetFromTimeSeries(timeSeries: any[]): BalanceSheet {
  if (!timeSeries || timeSeries.length === 0) {
    return { cash: 0, shortTermInvestment: 0, nwc: 0, receivables: 0, inventories: 0, payables: 0, otherCurrentAssets: 0, longTermReceivables: 0, fixedAssets: 0, investmentProperties: 0, cip: 0, longTermInvestments: 0, otherNonCurrentAssets: 0, totalAssets: 0, currentLiabilities: 0, nonCurrentLiabilities: 0, minorityInterests: 0, currentAssets: 0, longTermDebt: 0, totalLiabilities: 0, equity: 0 };
  }

  // Use the latest entry
  const sorted = [...timeSeries].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
  const s = sorted[0];

  return {
    cash: n(s.cashAndCashEquivalents) || n(s.cashFinancial) || 0,
    // otherShortTermInvestments = term deposits, money market funds etc. — very common for SE Asian co's
    shortTermInvestment: n(s.otherShortTermInvestments) || n(s.shortTermInvestments) || 0,
    nwc: 0, // computed later in fullBS
    // Actual trade payables from Yahoo (stored negative = liability convention)
    payables: -(n(s.accountsPayable) || 0),
    otherCurrentAssets: n(s.otherCurrentAssets) || 0,
    longTermReceivables: n(s.longTermProvisionForRisksAndCharges) || 0,
    // Investment properties (land use rights etc.)
    investmentProperties: n(s.investmentProperties) || 0,
    // Construction in progress
    cip: n(s.constructionInProgress) || 0,
    // Long-term equity investments (associates, JVs)
    longTermInvestments: n(s.longTermEquityInvestment) || n(s.longTermInvestments) || 0,
    otherNonCurrentAssets: n(s.nonCurrentPrepaidAssets) || n(s.otherNonCurrentAssets) || 0,
    // Total non-current liabilities (preferred over total debt as proxy)
    nonCurrentLiabilities: n(s.totalNonCurrentLiabilitiesNetMinorityInterest) || n(s.totalDebt) || 0,
    // Minority / non-controlling interests from balance sheet
    minorityInterests: n(s.minorityInterest) || 0,
    receivables: n(s.accountsReceivable) || n(s.otherReceivables) || 0,
    inventories: n(s.inventory) || 0,
    currentAssets: n(s.currentAssets) || 0,
    fixedAssets: n(s.netPPE) || 0,
    totalAssets: n(s.totalAssets) || 0,
    currentLiabilities: n(s.currentLiabilities) || 0,
    longTermDebt: n(s.totalDebt) || 0,
    totalLiabilities: n(s.totalLiabilitiesNetMinorityInterest) || 0,
    equity: n(s.stockholdersEquity) || n(s.commonStockEquity) || 0,
  };
}

/** Safe number extraction — returns number or null */
function n(val: any): number | null {
  if (val === undefined || val === null) return null;
  const num = Number(val);
  return isFinite(num) ? num : null;
}

function computeMultiples(
  historicals: HistoricalYear[],
  currentPrice: number,
  sharesOut: number,
  ev: number
): MultipleYear[] {
  return historicals.map((h) => {
    const mcap = currentPrice * sharesOut;
    return {
      year: h.year,
      pe: h.npatmi > 0 && sharesOut > 0 ? mcap / h.npatmi : null,
      evEbitda: h.ebitda > 0 ? ev / h.ebitda : null,
      evEbit: h.ebit > 0 ? ev / h.ebit : null,
      evRevenue: h.revenue > 0 ? ev / h.revenue : null,
      pb: h.totalEquity > 0 ? mcap / h.totalEquity : null,
      dividendYield: h.dividendPerShare > 0 && currentPrice > 0 ? h.dividendPerShare / currentPrice : null,
    };
  });
}

function buildProjections(
  historicals: HistoricalYear[],
  currentPrice: number,
  sharesOut: number,
  ev: number,
  currency: string,
  holdingYears: number
): Projection[] {
  if (historicals.length < 2) return [];

  const lastHist = historicals[historicals.length - 1];
  const currentYear = new Date().getFullYear();

  // Calculate averages
  const growthRates = historicals
    .slice(1)
    .map((h) => h.revenueGrowth)
    .filter((g) => g !== 0 && isFinite(g));
  const avgGrowth = growthRates.length > 0 ? growthRates.reduce((a, b) => a + b, 0) / growthRates.length : 0.1;

  const avgEbitMargin =
    historicals.filter((h) => h.ebitMargin > 0).reduce((a, h) => a + h.ebitMargin, 0) /
    (historicals.filter((h) => h.ebitMargin > 0).length || 1);
  const avgNetMargin =
    historicals.filter((h) => h.netMargin !== 0).reduce((a, h) => a + h.netMargin, 0) /
    (historicals.filter((h) => h.netMargin !== 0).length || 1);

  const drag = CURRENCY_DRAG[currency] || 0;

  function projectScenario(
    label: string,
    scenarioId: "historical_avg" | "ten_pct_growth",
    growthRate: number
  ): Projection {
    const years: ProjectionYear[] = [];
    let revenue = lastHist.revenue;

    for (let i = 1; i <= holdingYears; i++) {
      revenue = revenue * (1 + growthRate);
      const ebit = revenue * avgEbitMargin;
      const npatmi = revenue * avgNetMargin;
      const eps = sharesOut > 0 ? npatmi / sharesOut : 0;
      years.push({
        year: currentYear + i,
        revenue,
        ebit,
        npatmi,
        eps,
      });
    }

    const terminalEPS = years[years.length - 1].eps;
    const terminalEBIT = years[years.length - 1].ebit;

    // 15x P/E exit
    const pe15Target = terminalEPS * 15;
    const pe15Upside = currentPrice > 0 ? (pe15Target - currentPrice) / currentPrice : 0;
    const pe15IrrLocal = currentPrice > 0 && pe15Target > 0 ? Math.pow(pe15Target / currentPrice, 1 / holdingYears) - 1 : 0;
    const pe15IrrUSD = pe15IrrLocal + drag;

    // 10x EV/EBIT exit
    const evEbit10EV = terminalEBIT * 10;
    const netDebt = ev - currentPrice * sharesOut;
    const equityValue = evEbit10EV - netDebt;
    const evEbit10Target = sharesOut > 0 ? equityValue / sharesOut : 0;
    const evEbit10Upside = currentPrice > 0 ? (evEbit10Target - currentPrice) / currentPrice : 0;
    const evEbit10IrrLocal = currentPrice > 0 && evEbit10Target > 0
      ? Math.pow(evEbit10Target / currentPrice, 1 / holdingYears) - 1
      : 0;
    const evEbit10IrrUSD = evEbit10IrrLocal + drag;

    return {
      scenario: scenarioId,
      label,
      years,
      exitPE15: { targetPrice: pe15Target, upside: pe15Upside, irr: pe15IrrUSD },
      exitEVEBIT10: { targetPrice: evEbit10Target, upside: evEbit10Upside, irr: evEbit10IrrUSD },
    };
  }

  return [
    projectScenario(
      `Historical avg growth (${(avgGrowth * 100).toFixed(1)}%)`,
      "historical_avg",
      avgGrowth
    ),
    projectScenario("10% annual growth", "ten_pct_growth", 0.1),
  ];
}
