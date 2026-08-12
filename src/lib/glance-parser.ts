/**
 * EC Glance Excel Parser
 *
 * Parses the standardized EC "Deck" / "Glance" sheet format.
 * Layout is consistent across all EC case files:
 *
 * COLS 1-7:   Share & market stats (left panel)
 * COLS 10-23: Valuation multiples & screening metrics (center-right)
 * ROWS 60-83: Simplified balance sheet (left) + division breakdown (center) + upside calc (right)
 * ROWS 84+:   Worst-case scenario, SOTP
 */

import * as XLSX from "xlsx";
import type {
  GlanceData, HistoricalYear, MultipleYear, Projection, ProjectionYear,
  ExitCalc, Shareholder, BalanceSheet,
} from "./glance";

// Safe number extraction
function n(v: any): number | null {
  if (v === undefined || v === null || v === "" || v === "N.M") return null;
  const num = Number(v);
  return isFinite(num) ? num : null;
}
function nn(v: any): number { return n(v) ?? 0; }

export interface ParsedGlance {
  // Header
  ticker: string;
  priceDate: string;        // e.g. "27 Feb 2026"
  sharePrice: number;
  sharesOutstanding: number; // millions
  marketCap: number;         // local bn
  marketCapUSD: number;      // mUSD
  netDebt: number;           // local bn
  adjustedNetDebt: number;   // local bn (incl. employee liab + minority)
  enterpriseValue: number;   // local bn
  priceToBook: number;
  currency: string;

  // Absolute size
  latestRevenue: number;     // local bn
  latestRevenueUSD: number;  // mUSD
  latestNPATMI: number;      // local bn
  latestYear: number;

  // Liquidity
  adtv180d: number;          // USD

  // Valuation multiples (historical)
  multiplesYears: number[];
  evSales: (number | null)[];
  evEbitda: (number | null)[];
  evEbit: (number | null)[];
  pe: (number | null)[];
  pb: (number | null)[];
  netDebtEquity: (number | null)[];

  // Forecast years and all ratios (As-is estimates)
  forecastYears: number[];
  f_evSales: (number | null)[];
  f_evEbitda: (number | null)[];
  f_evEbit: (number | null)[];
  f_pe: (number | null)[];
  f_pb: (number | null)[];
  f_netDebtEquity: (number | null)[];
  f_revenueGrowth: (number | null)[];
  f_netProfitGrowth: (number | null)[];
  f_grossMargin: (number | null)[];
  f_ebitMargin: (number | null)[];
  f_netMargin: (number | null)[];
  f_fcfMargin: (number | null)[];
  f_roe: (number | null)[];
  f_roa: (number | null)[];
  f_roce: (number | null)[];
  f_roic: (number | null)[];
  f_divYield: (number | null)[];
  f_fcfYield: (number | null)[];
  // Full-potential forecast
  fullPotYears: number[];
  fp_evSales: (number | null)[];
  fp_evEbitda: (number | null)[];
  fp_evEbit: (number | null)[];
  fp_pe: (number | null)[];
  fp_pb: (number | null)[];
  fp_netDebtEquity: (number | null)[];
  fp_revenueGrowth: (number | null)[];
  fp_netProfitGrowth: (number | null)[];
  fp_grossMargin: (number | null)[];
  fp_ebitMargin: (number | null)[];
  fp_netMargin: (number | null)[];
  fp_fcfMargin: (number | null)[];
  fp_roe: (number | null)[];
  fp_roa: (number | null)[];
  fp_roce: (number | null)[];
  fp_roic: (number | null)[];
  fp_divYield: (number | null)[];
  fp_fcfYield: (number | null)[];
  // Broker consensus forecast
  brokerYears: number[];
  bc_evSales: (number | null)[];
  bc_evEbitda: (number | null)[];
  bc_evEbit: (number | null)[];
  bc_pe: (number | null)[];
  bc_pb: (number | null)[];
  bc_netDebtEquity: (number | null)[];
  bc_revenueGrowth: (number | null)[];
  bc_netProfitGrowth: (number | null)[];
  bc_grossMargin: (number | null)[];
  bc_ebitMargin: (number | null)[];
  bc_netMargin: (number | null)[];
  bc_fcfMargin: (number | null)[];
  bc_roe: (number | null)[];
  bc_roa: (number | null)[];
  bc_roce: (number | null)[];
  bc_roic: (number | null)[];
  bc_divYield: (number | null)[];
  bc_fcfYield: (number | null)[];
  // Upside — Full potential (parallel to ownUpside which is As-is, P/E valuation method)
  ownUpsideFullPot: ParsedGlance["ownUpside"];

  // EV/EBIT upside method
  evEbitUpsideAsIs: {
    ebit2029E: number | null; evEbitMult: number | null; ev: number | null;
    adjNetDebt: number | null; minorityInt: number | null; marketCap: number | null;
    marketCapUSD: number | null; exitPrice: number | null; accDivYield: number | null;
    totalUpside: number | null; irr: number | null;
  };
  evEbitUpsideFullPot: ParsedGlance["evEbitUpsideAsIs"];

  // SOTP valuations
  sotpAI: {
    segments: { name: string; ebit: number | null; evEbitMult: number | null; stake: number | null; npat: number | null; pe: number | null; valuation: number | null }[];
    ev: number | null; netCash: number | null; equityValue: number | null;
    marketValue: number | null; marketValueUSD: number | null;
    accDivYield: number | null; totalUpside: number | null; irr: number | null;
  };
  sotpFP: ParsedGlance["sotpAI"];

  // Shareholders
  shareholders: { name: string; shares: number; pct: number }[];

  // Screening metrics (historical, cols 14-23)
  revenueGrowth: (number | null)[];
  netProfitGrowth: (number | null)[];
  grossMargin: (number | null)[];
  ebitMargin: (number | null)[];
  netMargin: (number | null)[];
  fcfMargin: (number | null)[];
  sgaGrossProfit: (number | null)[];
  depGrossProfit: (number | null)[];
  intExpOpIncome: (number | null)[];
  fcfExTaxEbit: (number | null)[];
  cfoEbitda: (number | null)[];
  capexNetEarnings: (number | null)[];
  stDebtAsset: (number | null)[];
  ltDebtNetEarnings: (number | null)[];
  totalLiabEquity: (number | null)[];
  roe: (number | null)[];
  roa: (number | null)[];
  roce: (number | null)[];
  roic: (number | null)[];
  ebitaNwc: (number | null)[];
  divYield: (number | null)[];
  fcfYield: (number | null)[];

  // Balance sheet
  balanceSheet: BalanceSheet;
  bsAsOf: string;            // e.g. "Q4 2025"
  bsCurrency: string;        // e.g. "bnVND", "bnIDR"

  // Division breakdown
  divisions: { name: string; revenue: number; pctOfTotal: number }[];
  divisionGP: { name: string; grossProfit: number; pctOfTotal: number }[];

  // EC own upside/exit (5-year P/E based)
  ownUpside: {
    netIncome2031E: number | null;
    fwdPE: number | null;
    marketCap: number | null;
    marketCapUSD: number | null;
    exitPrice: number | null;
    impliedPB: number | null;
    accDivYield: number | null;
    totalUpside: number | null;
    irr: number | null;
    historicalPE: number | null;
    peersPE: number | null;
  };

  // Worst case
  worstCase: {
    revenues: number | null;
    ebit: number | null;
    ebitMargin: number | null;
    npatmi: number | null;
    netMargin: number | null;
    fwdPE: number | null;
    marketCap: number | null;
    totalUpside: number | null;
  };
}

/** Parse the EC standardized Glance sheet */
export function parseECGlance(buffer: Buffer): ParsedGlance | null {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheetName = wb.SheetNames.find(n => /^glance$/i.test(n.trim())) || wb.SheetNames.find(n => /glance/i.test(n));
  if (!sheetName) return null;

  const ws = wb.Sheets[sheetName];
  const d: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

  const r = (row: number, col: number) => d[row]?.[col] ?? null;
  const rn = (row: number, col: number) => nn(r(row, col));
  const rnull = (row: number, col: number) => n(r(row, col));

  // ── Header: Share & market stats ──
  const ticker = String(r(1, 1) || r(0, 1) || "").trim();
  const priceLabel = String(r(8, 2) || "");
  const priceDate = priceLabel.replace(/.*(?:as of|at)\s*/i, "").replace(/\s*\(.*/, "").trim();

  // Detect currency from price label or BS header
  let currency = "VND";
  if (/IDR/i.test(priceLabel)) currency = "IDR";
  else if (/MYR/i.test(priceLabel)) currency = "MYR";
  else if (/PHP/i.test(priceLabel)) currency = "PHP";
  else if (/THB/i.test(priceLabel)) currency = "THB";
  else if (/SGD/i.test(priceLabel)) currency = "SGD";
  else if (/USD/i.test(priceLabel)) currency = "USD";
  // Also check BS currency label at R62/R63
  const bsCcyLabel = String(r(62, 5) || r(63, 5) || "");
  if (/IDR/i.test(bsCcyLabel)) currency = "IDR";
  else if (/MYR/i.test(bsCcyLabel)) currency = "MYR";

  const sharePrice = rn(8, 7);
  const sharesOutstanding = rn(9, 7);  // millions
  const marketCap = rn(10, 7);         // local bn
  const marketCapUSD = rn(11, 7);      // mUSD

  // Net debt — look for "Net debt" label, can be R13 or R17
  let netDebtRow = -1;
  for (let i = 12; i <= 18; i++) {
    const label = String(r(i, 2) || "").toLowerCase();
    if (label.includes("net debt") && !label.includes("adjusted")) { netDebtRow = i; break; }
  }
  const netDebt = netDebtRow >= 0 ? rn(netDebtRow, 7) : 0;

  // Adjusted net debt
  let adjNetDebtRow = -1;
  for (let i = 14; i <= 22; i++) {
    const label = String(r(i, 2) || "").toLowerCase();
    if (label.includes("adjusted net debt")) { adjNetDebtRow = i; break; }
  }
  const adjustedNetDebt = adjNetDebtRow >= 0 ? rn(adjNetDebtRow, 7) : netDebt;

  // EV
  let evRow = -1;
  for (let i = 16; i <= 24; i++) {
    const label = String(r(i, 2) || "").toLowerCase();
    if (label.includes("ev ") || label.includes("enterprise value")) { evRow = i; break; }
  }
  const enterpriseValue = evRow >= 0 ? rn(evRow, 7) : 0;

  // P/B
  let pbRow = -1;
  for (let i = 17; i <= 25; i++) {
    const label = String(r(i, 2) || "").toLowerCase();
    if (label.includes("price / book") || label.includes("price/book") || label.includes("p/b")) { pbRow = i; break; }
  }
  const priceToBook = pbRow >= 0 ? rn(pbRow, 7) : 0;

  // Absolute size
  let revRow = -1, npatmiRow = -1;
  for (let i = 28; i <= 40; i++) {
    const label = String(r(i, 2) || "").toLowerCase();
    if (label.includes("revenues") && label.includes("bn") && !label.includes("usd") && revRow < 0) revRow = i;
    if (label.includes("npatmi") && label.includes("bn") && !label.includes("usd") && npatmiRow < 0) npatmiRow = i;
  }
  // Try matching patterns like "2025 revenues (bnVND)"
  if (revRow < 0) {
    for (let i = 20; i <= 40; i++) {
      const label = String(r(i, 2) || "").toLowerCase();
      if (/\d{4}\s*revenues/.test(label) && !label.includes("usd")) { revRow = i; break; }
    }
  }
  if (npatmiRow < 0) {
    for (let i = 20; i <= 40; i++) {
      const label = String(r(i, 2) || "").toLowerCase();
      if (/\d{4}\s*npatmi/.test(label) && !label.includes("usd")) { npatmiRow = i; break; }
    }
  }
  const latestRevenue = revRow >= 0 ? rn(revRow, 7) : 0;
  const latestNPATMI = npatmiRow >= 0 ? rn(npatmiRow, 7) : 0;
  const latestYear = revRow >= 0 ? parseInt(String(r(revRow, 2) || "").match(/(\d{4})/)?.[1] || "0") : 0;

  // Revenue in USD
  let revUSDRow = -1;
  for (let i = revRow + 1; i <= revRow + 3 && revRow >= 0; i++) {
    const label = String(r(i, 2) || "").toLowerCase();
    if (label.includes("revenues") && label.includes("usd")) { revUSDRow = i; break; }
  }
  const latestRevenueUSD = revUSDRow >= 0 ? rn(revUSDRow, 7) : 0;

  // ADTV
  let adtvRow = -1;
  for (let i = 38; i <= 50; i++) {
    const label = String(r(i, 2) || "").toLowerCase();
    if (label.includes("adtv")) { adtvRow = i; break; }
  }
  const adtv180d = adtvRow >= 0 ? rn(adtvRow, 7) : 0;

  // ── Year column detection ──
  // Excel has four bands determined by R7 header:
  //   R7 = "Actuals"                            → multiplesCols
  //   R7 = "Endurance \"As-is\" estimates"      → forecastCols (As-is)
  //   R7 = "Endurance \"Full-potential\" ...    → fullPotCols
  //   R7 = "Broker consensus"                   → brokerCols
  const yearRow = 8;
  const headerRow = 7;
  const multiplesYears: number[] = [];
  const forecastYears: number[] = [];
  const fullPotYears: number[] = [];
  const brokerYears: number[] = [];
  const multiplesCols: number[] = [];
  const forecastCols: number[] = [];
  const fullPotCols: number[] = [];
  const brokerCols: number[] = [];

  // First, determine which band each column belongs to from R7 headers
  // Headers don't repeat — they span multiple cols, so we carry forward the last seen header
  const colBand: Record<number, "actual"|"asis"|"fullpot"|"broker"|"unknown"> = {};
  let currentBand: "actual"|"asis"|"fullpot"|"broker"|"unknown" = "unknown";
  for (let c = 13; c <= 45; c++) {
    const h = String(r(headerRow, c) || "").toLowerCase();
    if (h.includes("actual")) currentBand = "actual";
    else if (h.includes("as-is") || h.includes("as is")) currentBand = "asis";
    else if (h.includes("full") && h.includes("potential")) currentBand = "fullpot";
    else if (h.includes("full-potential")) currentBand = "fullpot";
    else if (h.includes("broker") || h.includes("consensus")) currentBand = "broker";
    colBand[c] = currentBand;
  }

  // Now scan year headers
  for (let c = 14; c <= 45; c++) {
    const cell = r(yearRow, c);
    if (cell == null) continue;
    const raw = String(cell);
    const match = raw.match(/(\d{4})/);
    if (!match) continue;
    const yr = parseInt(match[1]);
    if (yr < 2010 || yr > 2035) continue;
    const band = colBand[c];
    if (band === "actual") { multiplesYears.push(yr); multiplesCols.push(c); }
    else if (band === "asis") { forecastYears.push(yr); forecastCols.push(c); }
    else if (band === "fullpot") { fullPotYears.push(yr); fullPotCols.push(c); }
    else if (band === "broker") { brokerYears.push(yr); brokerCols.push(c); }
  }

  const readRow = (row: number) => multiplesCols.map((c) => rnull(row, c));
  const readForecastRow = (row: number) => forecastCols.map((c) => rnull(row, c));
  const readFullPotRow = (row: number) => fullPotCols.map((c) => rnull(row, c));
  const readBrokerRow = (row: number) => brokerCols.map((c) => rnull(row, c));

  const evSales = readRow(10);
  const evEbitda = readRow(11);
  const evEbit = readRow(12);
  const pe = readRow(13);
  const pb = readRow(14);
  const netDebtEquity = readRow(15);

  // Screening metrics
  const revenueGrowth = readRow(19);
  const netProfitGrowth = readRow(20);
  const grossMargin = readRow(23);
  const ebitMargin = readRow(24);
  const netMargin = readRow(25);
  const fcfMargin = readRow(26);
  const sgaGrossProfit = readRow(29);
  const depGrossProfit = readRow(30);
  const intExpOpIncome = readRow(31);
  const fcfExTaxEbit = readRow(34);
  const cfoEbitda = readRow(35);
  const capexNetEarnings = readRow(36);
  const stDebtAsset = readRow(39);
  const ltDebtNetEarnings = readRow(40);
  const totalLiabEquity = readRow(41);
  const roe = readRow(44);
  const roa = readRow(45);
  const roce = readRow(46);
  // ROIC might be at R47 or adjacent
  let roicRow = 47;
  for (let i = 47; i <= 49; i++) {
    const label = String(r(i, 11) || "").toLowerCase();
    if (label.includes("roic")) { roicRow = i; break; }
  }
  const roic = readRow(roicRow);
  // EBITA/NWC
  let ebitaNwcRow = 47;
  for (let i = 47; i <= 50; i++) {
    const label = String(r(i, 11) || "").toLowerCase();
    if (label.includes("ebita/nwc") || label.includes("ebita / nwc")) { ebitaNwcRow = i; break; }
  }
  const ebitaNwc = readRow(ebitaNwcRow);

  // Distributions
  let divYieldRow = -1, fcfYieldRow = -1;
  for (let i = 48; i <= 55; i++) {
    const label = String(r(i, 11) || "").toLowerCase();
    if (label.includes("dividend") && divYieldRow < 0) divYieldRow = i;
    if (label.includes("fcf yield") && fcfYieldRow < 0) fcfYieldRow = i;
  }
  const divYield = divYieldRow >= 0 ? readRow(divYieldRow) : multiplesYears.map(() => null);
  const fcfYield = fcfYieldRow >= 0 ? readRow(fcfYieldRow) : multiplesYears.map(() => null);

  // ── Forecast values (same rows, forecast columns) ──
  const f_evSales = readForecastRow(10);
  const f_evEbitda = readForecastRow(11);
  const f_evEbit = readForecastRow(12);
  const f_pe = readForecastRow(13);
  const f_pb = readForecastRow(14);
  const f_netDebtEquity = readForecastRow(15);
  const f_revenueGrowth = readForecastRow(19);
  const f_netProfitGrowth = readForecastRow(20);
  const f_grossMargin = readForecastRow(23);
  const f_ebitMargin = readForecastRow(24);
  const f_netMargin = readForecastRow(25);
  const f_fcfMargin = readForecastRow(26);
  const f_roe = readForecastRow(44);
  const f_roa = readForecastRow(45);
  const f_roce = readForecastRow(46);
  const f_roic = readForecastRow(roicRow);
  const f_divYield = divYieldRow >= 0 ? readForecastRow(divYieldRow) : forecastYears.map(() => null);
  const f_fcfYield = fcfYieldRow >= 0 ? readForecastRow(fcfYieldRow) : forecastYears.map(() => null);

  // Full-potential forecast rows (same rows, fullPotCols)
  const fp_evSales = readFullPotRow(10);
  const fp_evEbitda = readFullPotRow(11);
  const fp_evEbit = readFullPotRow(12);
  const fp_pe = readFullPotRow(13);
  const fp_pb = readFullPotRow(14);
  const fp_netDebtEquity = readFullPotRow(15);
  const fp_revenueGrowth = readFullPotRow(19);
  const fp_netProfitGrowth = readFullPotRow(20);
  const fp_grossMargin = readFullPotRow(23);
  const fp_ebitMargin = readFullPotRow(24);
  const fp_netMargin = readFullPotRow(25);
  const fp_fcfMargin = readFullPotRow(26);
  const fp_roe = readFullPotRow(44);
  const fp_roa = readFullPotRow(45);
  const fp_roce = readFullPotRow(46);
  const fp_roic = readFullPotRow(roicRow);
  const fp_divYield = divYieldRow >= 0 ? readFullPotRow(divYieldRow) : fullPotYears.map(() => null);
  const fp_fcfYield = fcfYieldRow >= 0 ? readFullPotRow(fcfYieldRow) : fullPotYears.map(() => null);

  // Broker consensus forecast rows
  const bc_evSales = readBrokerRow(10);
  const bc_evEbitda = readBrokerRow(11);
  const bc_evEbit = readBrokerRow(12);
  const bc_pe = readBrokerRow(13);
  const bc_pb = readBrokerRow(14);
  const bc_netDebtEquity = readBrokerRow(15);
  const bc_revenueGrowth = readBrokerRow(19);
  const bc_netProfitGrowth = readBrokerRow(20);
  const bc_grossMargin = readBrokerRow(23);
  const bc_ebitMargin = readBrokerRow(24);
  const bc_netMargin = readBrokerRow(25);
  const bc_fcfMargin = readBrokerRow(26);
  const bc_roe = readBrokerRow(44);
  const bc_roa = readBrokerRow(45);
  const bc_roce = readBrokerRow(46);
  const bc_roic = readBrokerRow(roicRow);
  const bc_divYield = divYieldRow >= 0 ? readBrokerRow(divYieldRow) : brokerYears.map(() => null);
  const bc_fcfYield = fcfYieldRow >= 0 ? readBrokerRow(fcfYieldRow) : brokerYears.map(() => null);

  // ── Balance sheet (R60+ area) ──
  let bsStartRow = -1;
  for (let i = 58; i <= 65; i++) {
    const label = String(r(i, 1) || "").toLowerCase();
    if (label.includes("simplified bs")) { bsStartRow = i; break; }
  }
  const bsAsOf = bsStartRow >= 0 ? String(r(bsStartRow, 1) || "").replace(/.*as of\s*/i, "").trim() : "";
  const bsOffset = bsStartRow >= 0 ? bsStartRow - 60 : 0; // normally R60, offset if shifted
  const bsCurrency = bsCcyLabel;

  // Full BS extraction — matches Excel rows 63-82 exactly
  const balanceSheet: BalanceSheet = {
    cash: rn(63 + bsOffset, 5),
    shortTermInvestment: rn(64 + bsOffset, 5),
    nwc: rn(65 + bsOffset, 5),
    receivables: rn(66 + bsOffset, 5),
    inventories: rn(67 + bsOffset, 5),
    payables: rn(68 + bsOffset, 5),
    otherCurrentAssets: rn(69 + bsOffset, 5),
    longTermReceivables: rn(70 + bsOffset, 5),
    fixedAssets: rn(71 + bsOffset, 5),
    investmentProperties: rn(72 + bsOffset, 5),
    cip: rn(73 + bsOffset, 5),
    longTermInvestments: rn(74 + bsOffset, 5),
    otherNonCurrentAssets: rn(75 + bsOffset, 5),
    totalAssets: rn(76 + bsOffset, 5),
    currentLiabilities: rn(78 + bsOffset, 5),
    nonCurrentLiabilities: rn(79 + bsOffset, 5),
    equity: rn(80 + bsOffset, 5),
    minorityInterests: rn(81 + bsOffset, 5),
    currentAssets: 0,           // derived
    longTermDebt: 0,            // derived (same as nonCurrentLiabilities)
    totalLiabilities: 0,        // derived
  };
  balanceSheet.currentAssets = balanceSheet.cash + balanceSheet.shortTermInvestment + balanceSheet.nwc + balanceSheet.otherCurrentAssets + balanceSheet.longTermReceivables;
  balanceSheet.longTermDebt = balanceSheet.nonCurrentLiabilities;
  balanceSheet.totalLiabilities = balanceSheet.currentLiabilities + balanceSheet.nonCurrentLiabilities;

  // ── Divisions (cols 11-13) ──
  // Find the "Revenues" header row and "Gross profit" header row, then the next 4 rows are divisions
  const divisions: { name: string; revenue: number; pctOfTotal: number }[] = [];
  const divisionGP: { name: string; grossProfit: number; pctOfTotal: number }[] = [];
  let revenueHeaderRow = -1;
  let gpHeaderRow = -1;
  for (let i = 60; i <= 85; i++) {
    const c12 = String(r(i, 12) || "").toLowerCase().trim();
    if (c12 === "revenues" && revenueHeaderRow < 0) revenueHeaderRow = i;
    if (c12 === "gross profit" && gpHeaderRow < 0) gpHeaderRow = i;
  }
  // Revenue divisions: rows after revenueHeaderRow until "Total"
  if (revenueHeaderRow >= 0) {
    for (let i = revenueHeaderRow + 1; i < revenueHeaderRow + 10; i++) {
      const label = String(r(i, 11) || "").trim();
      const rev = rnull(i, 12);
      const pct = rnull(i, 13);
      if (!label) break;
      if (label.toLowerCase() === "total") break;
      if (rev != null && pct != null && pct > 0 && pct <= 1) {
        divisions.push({ name: label, revenue: rev, pctOfTotal: pct });
      }
    }
  }
  // GP divisions: rows after gpHeaderRow until "Total"
  if (gpHeaderRow >= 0) {
    for (let i = gpHeaderRow + 1; i < gpHeaderRow + 10; i++) {
      const label = String(r(i, 11) || "").trim();
      const gp = rnull(i, 12);
      const pct = rnull(i, 13);
      if (!label) break;
      if (label.toLowerCase() === "total") break;
      if (gp != null && pct != null && pct > 0 && pct <= 1) {
        divisionGP.push({ name: label, grossProfit: gp, pctOfTotal: pct });
      }
    }
  }

  // ── Own upside/exit (cols 16-19, rows 64+bsOffset area) ──
  const ownUpside = {
    netIncome2031E: null as number | null,
    fwdPE: null as number | null,
    marketCap: null as number | null,
    marketCapUSD: null as number | null,
    exitPrice: null as number | null,
    impliedPB: null as number | null,
    accDivYield: null as number | null,
    totalUpside: null as number | null,
    irr: null as number | null,
    historicalPE: null as number | null,
    peersPE: null as number | null,
  };
  // Full-potential upside (parallel to ownUpside)
  const ownUpsideFullPot: ParsedGlance["ownUpside"] = { ...ownUpside };

  // Scan for upside labels in cols 16-17, values in col 20 (As-is) and col 21 (Full-pot)
  // IMPORTANT: Limit to rows 60-82 — row 83+ is the SOTP section where labels like
  // "IRR", "Total upside" reappear with different column values, which would overwrite.
  for (let i = 60; i <= 82; i++) {
    const label16 = String(r(i, 16) || "").toLowerCase();
    const label17 = String(r(i, 17) || "").toLowerCase();
    const label = label17 || label16;
    const valAsIs = rnull(i, 20) ?? rnull(i, 19) ?? rnull(i, 18);
    const valFullPot = rnull(i, 21) ?? valAsIs;
    if (!label) continue;

    const assign = (field: keyof ParsedGlance["ownUpside"]) => {
      (ownUpside as any)[field] = valAsIs;
      (ownUpsideFullPot as any)[field] = valFullPot;
    };

    if (label.includes("net income") && /\d{4}e/i.test(label)) assign("netIncome2031E");
    if (label.includes("12m fwd p/e") || label.includes("fwd pe")) assign("fwdPE");
    if (label.includes("market cap") && !label.includes("usd") && !label.includes("musd")) assign("marketCap");
    if (label.includes("market cap") && (label.includes("usd") || label.includes("musd"))) assign("marketCapUSD");
    if (label.includes("exit price")) assign("exitPrice");
    if (label.includes("implied p/b")) assign("impliedPB");
    if (label.includes("acc") && label.includes("div yield")) assign("accDivYield");
    if (label.includes("total upside") && !label.includes("downside")) assign("totalUpside");
    if (label === "irr" || (label.includes("irr") && !label.includes("downside"))) assign("irr");
    if (label.includes("historical p/e") || label.includes("historical pe")) assign("historicalPE");
    if (label.includes("peers p/e") || label.includes("peers pe")) assign("peersPE");
  }

  // ── EV/EBIT upside (cols 26-31) ──
  const evEbitUpsideAsIs: ParsedGlance["evEbitUpsideAsIs"] = {
    ebit2029E: null, evEbitMult: null, ev: null, adjNetDebt: null, minorityInt: null,
    marketCap: null, marketCapUSD: null, exitPrice: null, accDivYield: null,
    totalUpside: null, irr: null,
  };
  const evEbitUpsideFullPot: ParsedGlance["evEbitUpsideAsIs"] = { ...evEbitUpsideAsIs };
  // Limit to 60-82 (avoid overlap with SOTP section at row 83+)
  for (let i = 60; i <= 82; i++) {
    const label = String(r(i, 26) || "").toLowerCase().trim();
    if (!label) continue;
    const vA = rnull(i, 29);
    const vF = rnull(i, 31) ?? vA;
    const set = (k: keyof typeof evEbitUpsideAsIs) => {
      (evEbitUpsideAsIs as any)[k] = vA;
      (evEbitUpsideFullPot as any)[k] = vF;
    };
    if (label.includes("ebit") && /\d{4}e/i.test(label)) set("ebit2029E");
    else if (label === "ev/ebit") set("evEbitMult");
    else if (label === "ev") set("ev");
    else if (label.includes("adjusted net debt")) set("adjNetDebt");
    else if (label.includes("minority interest")) set("minorityInt");
    else if (label.includes("market cap") && (label.includes("usd") || label.includes("musd"))) set("marketCapUSD");
    else if (label.includes("market cap")) set("marketCap");
    else if (label.includes("exit price")) set("exitPrice");
    else if (label.includes("acc") && label.includes("div yield")) set("accDivYield");
    else if (label.includes("total upside")) set("totalUpside");
    else if (label === "irr") set("irr");
  }

  // ── SOTP valuations (AI: cols 16-22, FP: cols 25-32) ──
  const parseSOTP = (nameCol: number, ebitCol: number, evEbitMultCol: number, stakeCol: number, npatCol: number, peCol: number, valCol: number) => {
    const result: ParsedGlance["sotpAI"] = {
      segments: [], ev: null, netCash: null, equityValue: null,
      marketValue: null, marketValueUSD: null,
      accDivYield: null, totalUpside: null, irr: null,
    };
    for (let i = 83; i <= 105; i++) {
      const label = String(r(i, nameCol) || "").trim();
      if (!label) continue;
      const ll = label.toLowerCase();
      if (ll.includes("sotp valuation")) continue;
      if (ll === "ev") result.ev = rnull(i, valCol);
      else if (ll.includes("net cash") || ll.includes("net debt")) result.netCash = rnull(i, valCol);
      else if (ll.includes("equity value")) result.equityValue = rnull(i, valCol);
      else if (ll === "market value") result.marketValue = rnull(i, valCol);
      else if (ll.includes("market value") && (ll.includes("usd") || ll.includes("musd"))) result.marketValueUSD = rnull(i, valCol);
      else if (ll.includes("acc") && ll.includes("div yield")) result.accDivYield = rnull(i, valCol);
      else if (ll.includes("total upside")) result.totalUpside = rnull(i, valCol);
      else if (ll === "irr") result.irr = rnull(i, valCol);
      else if (label.length < 30) {
        // It's a segment name
        const ebit = rnull(i, ebitCol);
        const mult = rnull(i, evEbitMultCol);
        const stake = rnull(i, stakeCol);
        const npat = rnull(i, npatCol);
        const pe = rnull(i, peCol);
        const val = rnull(i, valCol);
        if (val != null || ebit != null || npat != null) {
          result.segments.push({ name: label, ebit, evEbitMult: mult, stake, npat, pe, valuation: val });
        }
      }
    }
    return result;
  };
  const sotpAI = parseSOTP(16, 18, 19, 17, 20, 21, 22);
  const sotpFP = parseSOTP(25, 27, 28, 26, 30, 31, 32);

  // ── Shareholders (cols 38-40, in the lower section R63+) ──
  const shareholders: { name: string; shares: number; pct: number }[] = [];
  // Find shareholder header row — typically R63 or R64 in the lower section
  let shHeaderRow = -1;
  for (let i = 60; i <= 75; i++) {
    const label = String(r(i, 38) || "").toLowerCase();
    if (label.includes("shareholding") || label === "shareholder structure") { shHeaderRow = i; break; }
  }
  if (shHeaderRow >= 0) {
    // Scan up to 15 rows after the header — don't break on empty, just skip
    for (let i = shHeaderRow + 1; i < shHeaderRow + 15; i++) {
      const name = String(r(i, 38) || "").trim();
      const shares = rnull(i, 39);
      const pctVal = rnull(i, 40);
      if (!name) continue;                                    // skip empty rows
      if (name.toLowerCase().includes("no. of")) continue;    // skip column header row
      if (name.toLowerCase() === "total") continue;           // skip Total row (display will sum)
      if (shares != null && pctVal != null) {
        shareholders.push({ name, shares, pct: pctVal });
      }
    }
  }

  // ── Worst case (cols 16-19, rows ~84+) ──
  const worstCase = {
    revenues: null as number | null, ebit: null as number | null, ebitMargin: null as number | null,
    npatmi: null as number | null, netMargin: null as number | null,
    fwdPE: null as number | null, marketCap: null as number | null, totalUpside: null as number | null,
  };
  let inWorstCase = false;
  for (let i = 80; i <= 110; i++) {
    const l11 = String(r(i, 11) || "").toLowerCase();
    const l16 = String(r(i, 16) || "").toLowerCase();
    const label = l11 || l16;
    if (label.includes("worst case") || label.includes("worst-case")) { inWorstCase = true; continue; }
    if (!inWorstCase) continue;
    const val = rnull(i, 14) ?? rnull(i, 19) ?? rnull(i, 13);
    if (label.includes("revenue") && !label.includes("growth")) worstCase.revenues = val;
    if (label === "ebit") worstCase.ebit = val;
    if (label.includes("ebit") && label.includes("margin") || label === "% margin" && worstCase.ebit != null && worstCase.ebitMargin == null) worstCase.ebitMargin = val;
    if (label.includes("npatmi") || label.includes("net profit")) worstCase.npatmi = val;
    if (label.includes("12m fwd") || label.includes("fwd p/e")) worstCase.fwdPE = val;
    if (label.includes("market cap") && !label.includes("usd")) worstCase.marketCap = val;
    if (label.includes("total upside") || label.includes("total return")) worstCase.totalUpside = val;
  }

  return {
    ticker, priceDate, sharePrice, sharesOutstanding, marketCap, marketCapUSD,
    netDebt, adjustedNetDebt, enterpriseValue, priceToBook, currency,
    latestRevenue, latestRevenueUSD, latestNPATMI, latestYear, adtv180d,
    multiplesYears, evSales, evEbitda, evEbit, pe, pb, netDebtEquity,
    forecastYears,
    f_evSales, f_evEbitda, f_evEbit, f_pe, f_pb, f_netDebtEquity,
    f_revenueGrowth, f_netProfitGrowth, f_grossMargin, f_ebitMargin, f_netMargin, f_fcfMargin,
    f_roe, f_roa, f_roce, f_roic, f_divYield, f_fcfYield,
    fullPotYears,
    fp_evSales, fp_evEbitda, fp_evEbit, fp_pe, fp_pb, fp_netDebtEquity,
    fp_revenueGrowth, fp_netProfitGrowth, fp_grossMargin, fp_ebitMargin, fp_netMargin, fp_fcfMargin,
    fp_roe, fp_roa, fp_roce, fp_roic, fp_divYield, fp_fcfYield,
    brokerYears,
    bc_evSales, bc_evEbitda, bc_evEbit, bc_pe, bc_pb, bc_netDebtEquity,
    bc_revenueGrowth, bc_netProfitGrowth, bc_grossMargin, bc_ebitMargin, bc_netMargin, bc_fcfMargin,
    bc_roe, bc_roa, bc_roce, bc_roic, bc_divYield, bc_fcfYield,
    ownUpsideFullPot,
    evEbitUpsideAsIs, evEbitUpsideFullPot,
    sotpAI, sotpFP,
    shareholders,
    revenueGrowth, netProfitGrowth, grossMargin, ebitMargin, netMargin, fcfMargin,
    sgaGrossProfit, depGrossProfit, intExpOpIncome, fcfExTaxEbit, cfoEbitda, capexNetEarnings,
    stDebtAsset, ltDebtNetEarnings, totalLiabEquity,
    roe, roa, roce, roic, ebitaNwc, divYield, fcfYield,
    balanceSheet, bsAsOf, bsCurrency,
    divisions, divisionGP,
    ownUpside, worstCase,
  };
}

/** Convert ParsedGlance → GlanceData (for display) */
export function parsedToGlanceData(p: ParsedGlance, freshPrice?: { price: number; date: string }): GlanceData {
  const price = freshPrice?.price ?? p.sharePrice;
  const sharesM = p.sharesOutstanding; // in millions
  const shares = sharesM * 1e6;
  const mktCapLocal = price * shares;

  // Build historicals — the Glance sheet has ratios per year but not absolute financials
  // We set the ratios and leave absolute values as 0 (display will use ratio-only mode)
  const historicals: HistoricalYear[] = p.multiplesYears.map((year, i) => ({
    year,
    revenue: p.latestYear === year ? p.latestRevenue * 1e9 : 0,
    ebitda: 0, ebit: 0,
    npatmi: p.latestYear === year ? p.latestNPATMI * 1e9 : 0,
    totalAssets: 0, totalEquity: 0, totalDebt: 0, cash: 0, fcf: 0,
    dividendPerShare: 0, eps: 0, bvps: 0,
    roe: p.roe[i] ?? 0,
    roic: p.roic[i] ?? 0,
    revenueGrowth: p.revenueGrowth[i] ?? 0,
    ebitMargin: p.ebitMargin[i] ?? 0,
    ebitdaMargin: 0,
    netMargin: p.netMargin[i] ?? 0,
  }));

  // Build multiples
  const multiples: MultipleYear[] = p.multiplesYears.map((year, i) => ({
    year,
    pe: p.pe[i], evEbitda: p.evEbitda[i], evEbit: p.evEbit[i],
    evRevenue: p.evSales[i], pb: p.pb[i],
    dividendYield: p.divYield[i],
  }));

  // Build EC own projection from the upside data
  let ownProjection: Projection | undefined;
  if (p.ownUpside.irr != null || p.ownUpside.totalUpside != null) {
    const fwdPE = p.ownUpside.fwdPE ?? 15;
    ownProjection = {
      scenario: "historical_avg",
      label: `EC Research Forecast (${fwdPE}x fwd P/E)`,
      years: [], // Glance sheet doesn't have year-by-year projections
      exitPE15: {
        targetPrice: p.ownUpside.exitPrice ?? 0,
        upside: p.ownUpside.totalUpside ?? 0,
        irr: p.ownUpside.irr ?? 0,
      },
      // Populate the second exit with additional context
      exitEVEBIT10: {
        targetPrice: p.ownUpside.marketCap ? (p.ownUpside.marketCap * 1e3) / sharesM : 0, // bn → per share
        upside: p.ownUpside.accDivYield ?? 0,
        irr: p.ownUpside.impliedPB ?? 0,
      },
    };
  }

  // Worst case as a projection
  const projections: Projection[] = [];
  if (p.worstCase.revenues != null || p.worstCase.npatmi != null || p.worstCase.totalUpside != null) {
    const wcTargetPerShare = p.worstCase.marketCap && sharesM > 0
      ? (p.worstCase.marketCap / sharesM) * 1000 // bn → VND per share
      : 0;
    projections.push({
      scenario: "ten_pct_growth",
      label: "Worst-case scenario",
      years: [],
      exitPE15: {
        targetPrice: wcTargetPerShare,
        upside: p.worstCase.totalUpside ?? 0,
        irr: 0,
      },
      exitEVEBIT10: { targetPrice: 0, upside: 0, irr: 0 },
    });
  }

  return {
    ticker: p.ticker,
    companyName: p.ticker,
    market: "",
    currency: p.currency,
    glanceDate: p.priceDate,
    sharePrice: price,
    sharePriceDate: freshPrice?.date ?? p.priceDate,
    sharesOutstanding: shares,
    marketCap: mktCapLocal,
    marketCapUSD: p.marketCapUSD * 1e6,
    netDebt: p.netDebt * 1e9,
    enterpriseValue: p.enterpriseValue * 1e9,
    priceToBook: p.priceToBook,
    fiftyTwoWeekHigh: null,
    fiftyTwoWeekLow: null,
    historicals,
    multiples,
    projections,
    shareholders: p.shareholders,
    balanceSheet: {
      cash: p.balanceSheet.cash * 1e9,
      shortTermInvestment: p.balanceSheet.shortTermInvestment * 1e9,
      nwc: p.balanceSheet.nwc * 1e9,
      receivables: p.balanceSheet.receivables * 1e9,
      inventories: p.balanceSheet.inventories * 1e9,
      payables: p.balanceSheet.payables * 1e9,
      otherCurrentAssets: p.balanceSheet.otherCurrentAssets * 1e9,
      longTermReceivables: p.balanceSheet.longTermReceivables * 1e9,
      fixedAssets: p.balanceSheet.fixedAssets * 1e9,
      investmentProperties: p.balanceSheet.investmentProperties * 1e9,
      cip: p.balanceSheet.cip * 1e9,
      longTermInvestments: p.balanceSheet.longTermInvestments * 1e9,
      otherNonCurrentAssets: p.balanceSheet.otherNonCurrentAssets * 1e9,
      totalAssets: p.balanceSheet.totalAssets * 1e9,
      currentLiabilities: p.balanceSheet.currentLiabilities * 1e9,
      nonCurrentLiabilities: p.balanceSheet.nonCurrentLiabilities * 1e9,
      minorityInterests: p.balanceSheet.minorityInterests * 1e9,
      currentAssets: p.balanceSheet.currentAssets * 1e9,
      longTermDebt: p.balanceSheet.longTermDebt * 1e9,
      totalLiabilities: p.balanceSheet.totalLiabilities * 1e9,
      equity: p.balanceSheet.equity * 1e9,
    },
    isBank: false,
    source: "existing",
    ownProjection,
    // ── Full screening table from Excel (actuals + forecast) ──
    screeningMetrics: {
      years: p.multiplesYears,
      forecastYears: p.forecastYears,
      evSales: p.evSales, evEbitda: p.evEbitda, evEbit: p.evEbit, pe: p.pe, pb: p.pb, netDebtEquity: p.netDebtEquity,
      f_evSales: p.f_evSales, f_evEbitda: p.f_evEbitda, f_evEbit: p.f_evEbit, f_pe: p.f_pe, f_pb: p.f_pb, f_netDebtEquity: p.f_netDebtEquity,
      revenueGrowth: p.revenueGrowth, netProfitGrowth: p.netProfitGrowth,
      f_revenueGrowth: p.f_revenueGrowth, f_netProfitGrowth: p.f_netProfitGrowth,
      grossMargin: p.grossMargin, ebitMargin: p.ebitMargin, netMargin: p.netMargin, fcfMargin: p.fcfMargin,
      f_grossMargin: p.f_grossMargin, f_ebitMargin: p.f_ebitMargin, f_netMargin: p.f_netMargin, f_fcfMargin: p.f_fcfMargin,
      sgaGrossProfit: p.sgaGrossProfit, depGrossProfit: p.depGrossProfit, intExpOpIncome: p.intExpOpIncome,
      fcfExTaxEbit: p.fcfExTaxEbit, cfoEbitda: p.cfoEbitda, capexNetEarnings: p.capexNetEarnings,
      stDebtAsset: p.stDebtAsset, ltDebtNetEarnings: p.ltDebtNetEarnings, totalLiabEquity: p.totalLiabEquity,
      roe: p.roe, roa: p.roa, roce: p.roce, roic: p.roic, ebitaNwc: p.ebitaNwc,
      f_roe: p.f_roe, f_roa: p.f_roa, f_roce: p.f_roce, f_roic: p.f_roic,
      divYield: p.divYield, fcfYield: p.fcfYield,
      f_divYield: p.f_divYield, f_fcfYield: p.f_fcfYield,
      // Full-potential
      fullPotYears: p.fullPotYears,
      fp_evSales: p.fp_evSales, fp_evEbitda: p.fp_evEbitda, fp_evEbit: p.fp_evEbit, fp_pe: p.fp_pe, fp_pb: p.fp_pb, fp_netDebtEquity: p.fp_netDebtEquity,
      fp_revenueGrowth: p.fp_revenueGrowth, fp_netProfitGrowth: p.fp_netProfitGrowth,
      fp_grossMargin: p.fp_grossMargin, fp_ebitMargin: p.fp_ebitMargin, fp_netMargin: p.fp_netMargin, fp_fcfMargin: p.fp_fcfMargin,
      fp_roe: p.fp_roe, fp_roa: p.fp_roa, fp_roce: p.fp_roce, fp_roic: p.fp_roic,
      fp_divYield: p.fp_divYield, fp_fcfYield: p.fp_fcfYield,
      // Broker consensus
      brokerYears: p.brokerYears,
      bc_evSales: p.bc_evSales, bc_evEbitda: p.bc_evEbitda, bc_evEbit: p.bc_evEbit, bc_pe: p.bc_pe, bc_pb: p.bc_pb, bc_netDebtEquity: p.bc_netDebtEquity,
      bc_revenueGrowth: p.bc_revenueGrowth, bc_netProfitGrowth: p.bc_netProfitGrowth,
      bc_grossMargin: p.bc_grossMargin, bc_ebitMargin: p.bc_ebitMargin, bc_netMargin: p.bc_netMargin, bc_fcfMargin: p.bc_fcfMargin,
      bc_roe: p.bc_roe, bc_roa: p.bc_roa, bc_roce: p.bc_roce, bc_roic: p.bc_roic,
      bc_divYield: p.bc_divYield, bc_fcfYield: p.bc_fcfYield,
    },
    // ── EC own upside — P/E valuation (As-is) ──
    excelUpside: {
      netIncomeTerminal: p.ownUpside.netIncome2031E,
      terminalYear: 2031,
      fwdPE: p.ownUpside.fwdPE,
      marketCap: p.ownUpside.marketCap,
      marketCapUSD: p.ownUpside.marketCapUSD,
      exitPrice: p.ownUpside.exitPrice,
      impliedPB: p.ownUpside.impliedPB,
      accDivYield: p.ownUpside.accDivYield,
      totalUpside: p.ownUpside.totalUpside,
      irr: p.ownUpside.irr,
      historicalPE: p.ownUpside.historicalPE,
      peersPE: p.ownUpside.peersPE,
    },
    // ── P/E valuation (Full-potential) ──
    excelUpsideFullPot: {
      netIncomeTerminal: p.ownUpsideFullPot.netIncome2031E,
      terminalYear: 2031,
      fwdPE: p.ownUpsideFullPot.fwdPE,
      marketCap: p.ownUpsideFullPot.marketCap,
      marketCapUSD: p.ownUpsideFullPot.marketCapUSD,
      exitPrice: p.ownUpsideFullPot.exitPrice,
      impliedPB: p.ownUpsideFullPot.impliedPB,
      accDivYield: p.ownUpsideFullPot.accDivYield,
      totalUpside: p.ownUpsideFullPot.totalUpside,
      irr: p.ownUpsideFullPot.irr,
      historicalPE: p.ownUpsideFullPot.historicalPE,
      peersPE: p.ownUpsideFullPot.peersPE,
    },
    // ── EV/EBIT valuation ──
    excelEVEBITUpside: p.evEbitUpsideAsIs,
    excelEVEBITUpsideFullPot: p.evEbitUpsideFullPot,
    // ── SOTP valuations ──
    excelSOTPai: p.sotpAI,
    excelSOTPfp: p.sotpFP,
    // ── Worst case ──
    excelWorstCase: {
      revenues: p.worstCase.revenues,
      growth: null,
      ebit: p.worstCase.ebit,
      ebitMargin: p.worstCase.ebitMargin,
      npatmi: p.worstCase.npatmi,
      netMargin: p.worstCase.netMargin,
      fwdPE: p.worstCase.fwdPE,
      marketCap: p.worstCase.marketCap,
      totalUpside: p.worstCase.totalUpside,
    },
    // ── Excel stats ──
    excelStats: {
      latestYear: p.latestYear,
      latestRevenueBn: p.latestRevenue,
      latestRevenueMUSD: p.latestRevenueUSD,
      latestNPATMIBn: p.latestNPATMI,
      adtv180dUSD: p.adtv180d,
      adjustedNetDebt: p.adjustedNetDebt,
      premium: 0,
    },
    divisions: p.divisions,
    divisionGP: p.divisionGP,
  };
}
