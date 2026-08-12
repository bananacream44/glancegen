import * as XLSX from "xlsx";

// ── Types ──────────────────────────────────────────────────────────────────

export interface HistoricalYear {
  year: number;
  revenue: number;
  ebitda: number;
  ebit: number;
  npatmi: number;
  totalAssets: number;
  totalEquity: number;
  totalDebt: number;
  cash: number;
  fcf: number;
  dividendPerShare: number;
  eps: number;
  bvps: number;
  roe: number;
  roic: number;
  revenueGrowth: number;
  ebitMargin: number;
  ebitdaMargin: number;
  netMargin: number;
  // Supplemented by investing.com (absent when only Yahoo data is available)
  grossProfit?: number;
  cogs?: number;
  sga?: number;
  interestExpense?: number;
  da?: number;     // Depreciation & amortisation
  capex?: number;
  // Per-year NWC from investing.com balance sheet (used for EBITA/NWC ratio)
  nwc?: number;
}

export interface MultipleYear {
  year: number;
  pe: number | null;
  evEbitda: number | null;
  evEbit: number | null;
  evRevenue: number | null;
  pb: number | null;
  dividendYield: number | null;
}

export interface ProjectionYear {
  year: number;
  revenue: number;
  ebit: number;
  npatmi: number;
  eps: number;
}

export interface ExitCalc {
  targetPrice: number;
  upside: number;
  irr: number;
}

export interface Projection {
  scenario: "historical_avg" | "ten_pct_growth";
  label: string;
  years: ProjectionYear[];
  exitPE15: ExitCalc;
  exitEVEBIT10: ExitCalc;
}

export interface Shareholder {
  name: string;
  shares: number;
  pct: number;
}

export interface OwnershipBreakdown {
  foreignPct: number;  // fraction (e.g. 0.2857 = 28.57%)
  statePct: number;
  otherPct: number;
  asOfDate?: string;
  source?: string;
}

export interface BalanceSheet {
  cash: number;
  shortTermInvestment: number;
  nwc: number;                 // Net working capital (intentionally mixes assets & liabilities)
  receivables: number;
  inventories: number;
  payables: number;            // Negative value (liability)
  otherCurrentAssets: number;
  longTermReceivables: number;
  fixedAssets: number;
  investmentProperties: number;
  cip: number;                 // Construction in progress
  longTermInvestments: number;
  otherNonCurrentAssets: number;
  totalAssets: number;
  currentLiabilities: number;
  longTermDebt: number;
  nonCurrentLiabilities: number;
  minorityInterests: number;
  currentAssets: number;
  totalLiabilities: number;
  equity: number;
}

export interface GlanceData {
  ticker: string;
  companyName: string;
  market: string;
  currency: string;
  glanceDate: string;
  sharePrice: number;
  sharePriceDate: string;
  sharesOutstanding: number;
  marketCap: number;
  marketCapUSD: number;
  netDebt: number;
  enterpriseValue: number;
  priceToBook: number;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  historicals: HistoricalYear[];
  multiples: MultipleYear[];
  projections: Projection[];
  shareholders: Shareholder[];
  ownershipBreakdown?: OwnershipBreakdown;
  balanceSheet: BalanceSheet;
  isBank: boolean;
  source: "existing" | "new";
  driveFileId?: string;
  driveFolderId?: string;
  /** Our own research-based projection from the Excel file (shown as primary for existing cases) */
  ownProjection?: Projection;
  /** Full screening/ratio table from the EC Excel glance (when source === "existing") */
  screeningMetrics?: ScreeningMetrics;
  /** Full upside/exit details from the EC Excel glance (P/E valuation, As-is) */
  excelUpside?: ExcelUpside;
  /** P/E valuation upside, Full-potential variant */
  excelUpsideFullPot?: ExcelUpside;
  /** EV/EBIT valuation upside, As-is */
  excelEVEBITUpside?: ExcelEVEBITUpside;
  /** EV/EBIT valuation upside, Full-potential */
  excelEVEBITUpsideFullPot?: ExcelEVEBITUpside;
  /** SOTP valuation — method AI */
  excelSOTPai?: ExcelSOTP;
  /** SOTP valuation — method FP */
  excelSOTPfp?: ExcelSOTP;
  /** Worst-case scenario details */
  excelWorstCase?: ExcelWorstCase;
  /** Absolute metrics from Excel */
  excelStats?: ExcelStats;
  /** Division breakdown */
  divisions?: { name: string; revenue: number; pctOfTotal: number }[];
  divisionGP?: { name: string; grossProfit: number; pctOfTotal: number }[];
}

export interface ScreeningMetrics {
  years: number[];
  forecastYears: number[];
  fullPotYears: number[];
  // Forecast values (As-is estimates)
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
  // Valuation
  evSales: (number | null)[];
  evEbitda: (number | null)[];
  evEbit: (number | null)[];
  pe: (number | null)[];
  pb: (number | null)[];
  netDebtEquity: (number | null)[];
  // Growth
  revenueGrowth: (number | null)[];
  netProfitGrowth: (number | null)[];
  // Margins
  grossMargin: (number | null)[];
  ebitMargin: (number | null)[];
  netMargin: (number | null)[];
  fcfMargin: (number | null)[];
  // P&L Ratios
  sgaGrossProfit: (number | null)[];
  depGrossProfit: (number | null)[];
  intExpOpIncome: (number | null)[];
  // Cash conversion
  fcfExTaxEbit: (number | null)[];
  cfoEbitda: (number | null)[];
  capexNetEarnings: (number | null)[];
  // Leverage
  stDebtAsset: (number | null)[];
  ltDebtNetEarnings: (number | null)[];
  totalLiabEquity: (number | null)[];
  // Returns
  roe: (number | null)[];
  roa: (number | null)[];
  roce: (number | null)[];
  roic: (number | null)[];
  ebitaNwc: (number | null)[];
  // Distributions
  divYield: (number | null)[];
  fcfYield: (number | null)[];
}

export interface ExcelUpside {
  netIncomeTerminal: number | null;
  terminalYear: number | null;
  fwdPE: number | null;
  marketCap: number | null;         // local bn
  marketCapUSD: number | null;      // mUSD
  exitPrice: number | null;
  impliedPB: number | null;
  accDivYield: number | null;
  totalUpside: number | null;
  irr: number | null;
  historicalPE: number | null;
  peersPE: number | null;
}

export interface ExcelEVEBITUpside {
  ebit2029E: number | null;
  evEbitMult: number | null;
  ev: number | null;
  adjNetDebt: number | null;
  minorityInt: number | null;
  marketCap: number | null;
  marketCapUSD: number | null;
  exitPrice: number | null;
  accDivYield: number | null;
  totalUpside: number | null;
  irr: number | null;
}

export interface ExcelSOTPSegment {
  name: string;
  ebit: number | null;
  evEbitMult: number | null;
  stake: number | null;
  npat: number | null;
  pe: number | null;
  valuation: number | null;
}

export interface ExcelSOTP {
  segments: ExcelSOTPSegment[];
  ev: number | null;
  netCash: number | null;
  equityValue: number | null;
  marketValue: number | null;
  marketValueUSD: number | null;
  accDivYield: number | null;
  totalUpside: number | null;
  irr: number | null;
}

export interface ExcelWorstCase {
  revenues: number | null;
  growth: number | null;
  ebit: number | null;
  ebitMargin: number | null;
  npatmi: number | null;
  netMargin: number | null;
  fwdPE: number | null;
  marketCap: number | null;
  totalUpside: number | null;
}

export interface ExcelStats {
  latestYear: number;
  latestRevenueBn: number;
  latestRevenueMUSD: number;
  latestNPATMIBn: number;
  adtv180dUSD: number;
  adjustedNetDebt: number;   // local bn
  premium: number;
}

// ── Excel Parser ───────────────────────────────────────────────────────────

/** Parse a glance Excel file into GlanceData (best-effort heuristic extraction) */
export function parseGlanceFromExcel(buffer: Buffer, ticker: string): Partial<GlanceData> {
  const workbook = XLSX.read(buffer, { type: "buffer" });

  // Find the glance sheet
  const sheetName =
    workbook.SheetNames.find((n) => /glance/i.test(n)) ||
    workbook.SheetNames.find((n) => /overview/i.test(n)) ||
    workbook.SheetNames[0];

  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return { ticker };

  // Convert to JSON for easier traversal
  const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });

  const result: Partial<GlanceData> = { ticker, source: "existing" };

  // Extract what we can by scanning for known labels
  for (let r = 0; r < Math.min(data.length, 80); r++) {
    const row = data[r] || [];
    for (let c = 0; c < Math.min(row.length, 30); c++) {
      const cell = String(row[c] || "").toLowerCase().trim();
      const nextCell = row[c + 1];

      if (cell.includes("share price") && typeof nextCell === "number") {
        result.sharePrice = nextCell;
      }
      if (cell.includes("shares outstanding") && typeof nextCell === "number") {
        result.sharesOutstanding = nextCell;
      }
      if ((cell.includes("market cap") || cell.includes("market value")) && typeof nextCell === "number") {
        result.marketCap = nextCell;
      }
      if (cell.includes("net debt") && typeof nextCell === "number") {
        result.netDebt = nextCell;
      }
      if (cell.includes("enterprise value") && typeof nextCell === "number") {
        result.enterpriseValue = nextCell;
      }
      if (cell.includes("p/b") && typeof nextCell === "number") {
        result.priceToBook = nextCell;
      }
    }
  }

  // Try to extract historical table — look for a row with years (2020-2026)
  const historicals: HistoricalYear[] = [];
  let yearRow = -1;
  let yearCols: { col: number; year: number }[] = [];

  for (let r = 0; r < Math.min(data.length, 80); r++) {
    const row = data[r] || [];
    const years: { col: number; year: number }[] = [];
    for (let c = 0; c < row.length; c++) {
      const v = row[c];
      if (typeof v === "number" && v >= 2018 && v <= 2030) {
        years.push({ col: c, year: v });
      }
    }
    if (years.length >= 3) {
      yearRow = r;
      yearCols = years;
      break;
    }
  }

  if (yearRow >= 0 && yearCols.length > 0) {
    // Look for revenue, EBIT, NPATMI etc. rows below the year row
    const labelMap: Record<string, keyof HistoricalYear> = {
      revenue: "revenue",
      "net revenue": "revenue",
      "total revenue": "revenue",
      sales: "revenue",
      ebitda: "ebitda",
      ebit: "ebit",
      "operating profit": "ebit",
      "operating income": "ebit",
      npatmi: "npatmi",
      "net profit": "npatmi",
      "net income": "npatmi",
      "total assets": "totalAssets",
      "total equity": "totalEquity",
      equity: "totalEquity",
      "total debt": "totalDebt",
      cash: "cash",
      fcf: "fcf",
      "free cash flow": "fcf",
      eps: "eps",
      bvps: "bvps",
      roe: "roe",
      roic: "roic",
    };

    // Initialize year buckets
    const yearData: Record<number, Partial<HistoricalYear>> = {};
    for (const yc of yearCols) {
      yearData[yc.year] = { year: yc.year };
    }

    for (let r = yearRow + 1; r < Math.min(data.length, yearRow + 40); r++) {
      const row = data[r] || [];
      const label = String(row[0] || row[1] || "").toLowerCase().trim();
      const matchedKey = Object.entries(labelMap).find(([pattern]) => label.includes(pattern));
      if (matchedKey) {
        for (const yc of yearCols) {
          const val = row[yc.col];
          if (typeof val === "number") {
            (yearData[yc.year] as any)[matchedKey[1]] = val;
          }
        }
      }
    }

    for (const yc of yearCols) {
      const yd = yearData[yc.year];
      historicals.push({
        year: yc.year,
        revenue: yd.revenue || 0,
        ebitda: yd.ebitda || 0,
        ebit: yd.ebit || 0,
        npatmi: yd.npatmi || 0,
        totalAssets: yd.totalAssets || 0,
        totalEquity: yd.totalEquity || 0,
        totalDebt: yd.totalDebt || 0,
        cash: yd.cash || 0,
        fcf: yd.fcf || 0,
        dividendPerShare: 0,
        eps: yd.eps || 0,
        bvps: yd.bvps || 0,
        roe: yd.roe || 0,
        roic: yd.roic || 0,
        revenueGrowth: 0,
        ebitMargin: yd.revenue ? (yd.ebit || 0) / yd.revenue : 0,
        ebitdaMargin: yd.revenue ? (yd.ebitda || 0) / yd.revenue : 0,
        netMargin: yd.revenue ? (yd.npatmi || 0) / yd.revenue : 0,
      });
    }

    // Calculate growth rates
    for (let i = 1; i < historicals.length; i++) {
      const prev = historicals[i - 1];
      const curr = historicals[i];
      if (prev.revenue > 0) {
        curr.revenueGrowth = (curr.revenue - prev.revenue) / prev.revenue;
      }
    }

    result.historicals = historicals;
  }

  return result;
}

// ── Excel Writer ───────────────────────────────────────────────────────────

/** Build a formatted Excel glance workbook from GlanceData */
export function buildGlanceExcel(data: GlanceData): Buffer {
  const wb = XLSX.utils.book_new();

  // Build the glance sheet data
  const rows: any[][] = [];

  // Helper to format numbers
  const fmt = (n: number | null | undefined) => (n != null ? n : "");
  const pct = (n: number | null | undefined) => (n != null ? n : "");

  // ── Header section ──
  rows.push([`${data.companyName} (${data.ticker}) — At a Glance`]);
  rows.push([`Market: ${data.market}`, "", `Currency: ${data.currency}`, "", `Data as of: ${data.glanceDate}`]);
  rows.push([]);

  // ── Share & Market Valuation ──
  rows.push(["Share & Market Valuation"]);
  rows.push(["Share price", data.sharePrice, "", `as of ${data.sharePriceDate}`]);
  rows.push(["Shares outstanding (m)", data.sharesOutstanding ? data.sharesOutstanding / 1e6 : ""]);
  rows.push(["Market cap (local, bn)", data.marketCap ? data.marketCap / 1e9 : ""]);
  rows.push(["Market cap (USD m)", fmt(data.marketCapUSD ? data.marketCapUSD / 1e6 : null)]);
  rows.push(["Net debt (local, bn)", data.netDebt ? data.netDebt / 1e9 : ""]);
  rows.push(["Enterprise value (local, bn)", data.enterpriseValue ? data.enterpriseValue / 1e9 : ""]);
  rows.push(["P/B", fmt(data.priceToBook)]);
  if (data.fiftyTwoWeekHigh) rows.push(["52-week high", data.fiftyTwoWeekHigh]);
  if (data.fiftyTwoWeekLow) rows.push(["52-week low", data.fiftyTwoWeekLow]);
  rows.push([]);

  // ── Historical Financials ──
  if (data.historicals.length > 0) {
    const years = data.historicals.map((h) => h.year);
    rows.push(["Historical Financials", ...years]);
    rows.push(["Revenue", ...data.historicals.map((h) => h.revenue)]);
    rows.push(["EBITDA", ...data.historicals.map((h) => h.ebitda)]);
    rows.push(["EBIT", ...data.historicals.map((h) => h.ebit)]);
    rows.push(["NPATMI", ...data.historicals.map((h) => h.npatmi)]);
    rows.push([]);
    rows.push(["Total Assets", ...data.historicals.map((h) => h.totalAssets)]);
    rows.push(["Total Equity", ...data.historicals.map((h) => h.totalEquity)]);
    rows.push(["Total Debt", ...data.historicals.map((h) => h.totalDebt)]);
    rows.push(["Cash", ...data.historicals.map((h) => h.cash)]);
    rows.push(["FCF", ...data.historicals.map((h) => h.fcf)]);
    rows.push([]);
    rows.push(["EPS", ...data.historicals.map((h) => h.eps)]);
    rows.push(["BVPS", ...data.historicals.map((h) => h.bvps)]);
    rows.push(["DPS", ...data.historicals.map((h) => h.dividendPerShare)]);
    rows.push([]);
    rows.push(["Revenue growth", ...data.historicals.map((h) => h.revenueGrowth)]);
    rows.push(["EBIT margin", ...data.historicals.map((h) => h.ebitMargin)]);
    rows.push(["EBITDA margin", ...data.historicals.map((h) => h.ebitdaMargin)]);
    rows.push(["Net margin", ...data.historicals.map((h) => h.netMargin)]);
    rows.push(["ROE", ...data.historicals.map((h) => h.roe)]);
    rows.push(["ROIC", ...data.historicals.map((h) => h.roic)]);
    rows.push([]);
  }

  // ── Valuation Multiples ──
  if (data.multiples.length > 0) {
    const years = data.multiples.map((m) => m.year);
    rows.push(["Valuation Multiples", ...years]);
    rows.push(["P/E", ...data.multiples.map((m) => fmt(m.pe))]);
    rows.push(["EV/EBITDA", ...data.multiples.map((m) => fmt(m.evEbitda))]);
    rows.push(["EV/EBIT", ...data.multiples.map((m) => fmt(m.evEbit))]);
    rows.push(["EV/Revenue", ...data.multiples.map((m) => fmt(m.evRevenue))]);
    rows.push(["P/B", ...data.multiples.map((m) => fmt(m.pb))]);
    rows.push(["Dividend yield", ...data.multiples.map((m) => fmt(m.dividendYield))]);
    rows.push([]);
  }

  // ── Projections ──
  for (const proj of data.projections) {
    rows.push([`Projections — ${proj.label}`]);
    const years = proj.years.map((y) => y.year);
    rows.push(["", ...years]);
    rows.push(["Revenue", ...proj.years.map((y) => y.revenue)]);
    rows.push(["EBIT", ...proj.years.map((y) => y.ebit)]);
    rows.push(["NPATMI", ...proj.years.map((y) => y.npatmi)]);
    rows.push(["EPS", ...proj.years.map((y) => y.eps)]);
    rows.push([]);
    rows.push(["Exit upside (15x P/E)", `Target: ${proj.exitPE15.targetPrice.toFixed(0)}`, `Upside: ${(proj.exitPE15.upside * 100).toFixed(0)}%`, `IRR: ${(proj.exitPE15.irr * 100).toFixed(1)}%`]);
    rows.push(["Exit upside (10x EV/EBIT)", `Target: ${proj.exitEVEBIT10.targetPrice.toFixed(0)}`, `Upside: ${(proj.exitEVEBIT10.upside * 100).toFixed(0)}%`, `IRR: ${(proj.exitEVEBIT10.irr * 100).toFixed(1)}%`]);
    rows.push([]);
  }

  // ── Simplified Balance Sheet ──
  if (data.balanceSheet) {
    rows.push(["Simplified Balance Sheet"]);
    rows.push(["Cash", data.balanceSheet.cash]);
    rows.push(["Receivables", data.balanceSheet.receivables]);
    rows.push(["Inventories", data.balanceSheet.inventories]);
    rows.push(["Current assets", data.balanceSheet.currentAssets]);
    rows.push(["Fixed assets", data.balanceSheet.fixedAssets]);
    rows.push(["Total assets", data.balanceSheet.totalAssets]);
    rows.push([]);
    rows.push(["Current liabilities", data.balanceSheet.currentLiabilities]);
    rows.push(["Long-term debt", data.balanceSheet.longTermDebt]);
    rows.push(["Total liabilities", data.balanceSheet.totalLiabilities]);
    rows.push(["Equity", data.balanceSheet.equity]);
    rows.push([]);
  }

  // ── Shareholder Structure ──
  if (data.shareholders.length > 0) {
    rows.push(["Shareholder Structure"]);
    rows.push(["Name", "Shares", "%"]);
    for (const sh of data.shareholders) {
      rows.push([sh.name, sh.shares, sh.pct]);
    }
    rows.push([]);
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Set column widths
  ws["!cols"] = [
    { wch: 24 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Glance");
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}
