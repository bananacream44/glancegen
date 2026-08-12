/**
 * IR Report Collection
 *
 * Attempts to find company annual reports & quarterly filings by:
 * 1. Searching for the company IR page URL via web search (DuckDuckGo)
 * 2. Identifying PDF links to annual/quarterly reports
 * 3. Downloading PDFs and uploading them to the Drive "company material" folder
 *
 * This is best-effort — not all IR sites can be scraped reliably.
 * On failure, returns an empty list and the UI shows a link to search manually.
 */

import { drive_v3 } from "googleapis";

export interface IRReportRef {
  title: string;
  url: string;
  type: "annual" | "quarterly" | "other";
  year?: number;
  downloaded?: boolean;
  driveFileId?: string;
}

/** Search DuckDuckGo HTML for IR-related links */
async function searchDDG(query: string): Promise<string[]> {
  try {
    // Use a real browser UA to avoid being blocked
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const urls: string[] = [];
    // DDG uses /l/?uddg= prefix for result links
    const regex = /<a[^>]+class="result__a"[^>]+href="([^"]+)"/g;
    let match;
    while ((match = regex.exec(html)) !== null && urls.length < 20) {
      try {
        let url = match[1];
        // Extract real URL from DDG redirect
        const ddgMatch = url.match(/[?&]uddg=([^&]+)/);
        if (ddgMatch) url = decodeURIComponent(ddgMatch[1]);
        if (url.startsWith("http")) urls.push(url);
      } catch (_) { /* skip */ }
    }
    return urls;
  } catch (e) {
    console.warn("DDG search failed:", e);
    return [];
  }
}

/** Construct likely IR URLs based on common patterns */
function guessIRUrls(companyName: string, ticker: string, market: string): string[] {
  const cleanName = companyName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20);
  const tickerLower = ticker.toLowerCase();
  const urls: string[] = [];
  // Common patterns
  urls.push(`https://www.${cleanName}.com/investor-relations`);
  urls.push(`https://www.${cleanName}.com/investors`);
  urls.push(`https://www.${cleanName}.com/en/investor-relations`);
  urls.push(`https://ir.${cleanName}.com`);
  urls.push(`https://investor.${cleanName}.com`);
  urls.push(`https://${cleanName}.com/ir`);
  // Market-specific exchanges
  if (market === "Vietnam" || market === "VN") {
    urls.push(`https://finance.vietstock.vn/${ticker}`);
    urls.push(`https://www.hsx.vn/Modules/Listed/Web/StockDetail?stockCode=${ticker}`);
  } else if (market === "Indonesia" || market === "ID") {
    urls.push(`https://www.idx.co.id/en/listed-companies/company-profiles/?code=${ticker}`);
  } else if (market === "Malaysia" || market === "MY") {
    urls.push(`https://www.bursamalaysia.com/market_information/announcements/company_announcement?stock_code=${ticker}`);
  } else if (market === "Philippines" || market === "PH") {
    urls.push(`https://edge.pse.com.ph/companyPage/companyInfo.do?cmpy_id=${ticker}`);
  } else if (market === "Thailand" || market === "TH") {
    urls.push(`https://www.set.or.th/en/market/product/stock/quote/${ticker}`);
  } else if (market === "Singapore" || market === "SG") {
    urls.push(`https://www.sgx.com/securities/equities/${ticker}`);
  }
  return urls;
}

/** Find the company IR site URL */
export async function findIRSite(ticker: string, companyName: string, market: string): Promise<string | null> {
  const query = `${companyName} ${ticker} investor relations ${market} annual report`;
  const urls = await searchDDG(query);
  const priorities = [/investor/i, /\bir\./i, /\.com\/investor/i, /\.com\/ir/i];
  for (const p of priorities) {
    const m = urls.find(u => p.test(u));
    if (m) return m;
  }
  // Fallback: try direct URL patterns
  const guesses = guessIRUrls(companyName, ticker, market);
  for (const url of guesses) {
    try {
      const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(5000), redirect: "follow" });
      if (res.ok) return url;
    } catch { /* skip */ }
  }
  return urls[0] || null;
}

/** Search for PDF links to annual/quarterly reports */
export async function findIRReportPdfs(ticker: string, companyName: string): Promise<IRReportRef[]> {
  const query = `${companyName} ${ticker} annual report filetype:pdf`;
  const urls = await searchDDG(query);
  const pdfs: IRReportRef[] = [];
  for (const url of urls) {
    if (!url.toLowerCase().endsWith(".pdf")) continue;
    const lower = url.toLowerCase();
    const yrMatch = url.match(/20(2[0-9]|1[89])/);
    const year = yrMatch ? parseInt(yrMatch[0]) : undefined;
    const type: "annual" | "quarterly" | "other" = /annual|ar-|ar_|10[-_]?k/i.test(lower)
      ? "annual"
      : /quarter|q[1-4]|interim/i.test(lower)
      ? "quarterly"
      : "other";
    const title = url.split("/").pop()?.replace(/\.pdf$/i, "").slice(0, 80) || "Report";
    pdfs.push({ title, url, type, year });
    if (pdfs.length >= 10) break;
  }
  return pdfs;
}

/** Download a PDF and upload to Drive */
export async function downloadAndUploadPDF(
  drive: drive_v3.Drive,
  folderId: string,
  ref: IRReportRef
): Promise<string | null> {
  try {
    const res = await fetch(ref.url, {
      headers: { "User-Agent": "Mozilla/5.0 EC-Pipeline/1.0" },
      signal: AbortSignal.timeout(30000), // 30s per file
    });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 10_000 || buffer.length > 50_000_000) return null; // sanity limits

    const fileName = ref.title + (ref.title.toLowerCase().endsWith(".pdf") ? "" : ".pdf");
    const { Readable } = require("stream");
    const uploaded = await drive.files.create({
      requestBody: {
        name: fileName,
        parents: [folderId],
        mimeType: "application/pdf",
      },
      media: {
        mimeType: "application/pdf",
        body: Readable.from(buffer),
      },
      fields: "id",
    });
    return uploaded.data.id || null;
  } catch (e) {
    console.warn(`Failed to download/upload ${ref.url}:`, e);
    return null;
  }
}

/** Create a summary markdown file in the company material folder with all IR links */
export async function writeIRSummary(
  drive: drive_v3.Drive,
  folderId: string,
  ticker: string,
  companyName: string,
  irSite: string | null,
  reports: IRReportRef[],
  market?: string
): Promise<string | null> {
  const lines: string[] = [];
  lines.push(`# ${companyName} (${ticker}) — IR Research Links`);
  lines.push("");
  lines.push(`Generated: ${new Date().toISOString().split("T")[0]}`);
  lines.push("");
  if (irSite) {
    lines.push(`## 🎯 Likely IR site`);
    lines.push(`${irSite}`);
    lines.push("");
  }

  lines.push("## 🔍 Quick search links (click to find annual reports)");
  lines.push("");
  const companyQ = encodeURIComponent(`${companyName} ${ticker} annual report`);
  const pdfQ = encodeURIComponent(`${companyName} ${ticker} annual report filetype:pdf`);
  lines.push(`- [Google: annual reports](https://www.google.com/search?q=${companyQ})`);
  lines.push(`- [Google: PDF filings](https://www.google.com/search?q=${pdfQ})`);
  lines.push(`- [DuckDuckGo: annual reports](https://duckduckgo.com/?q=${companyQ})`);
  if (market === "Vietnam" || market === "VN") {
    lines.push(`- [Vietstock filings](https://finance.vietstock.vn/${ticker}/tai-lieu.htm)`);
    lines.push(`- [HSX announcements](https://www.hsx.vn/Modules/Listed/Web/StockDetail?stockCode=${ticker})`);
  } else if (market === "Indonesia" || market === "ID") {
    lines.push(`- [IDX company profile](https://www.idx.co.id/en/listed-companies/company-profiles/?code=${ticker})`);
    lines.push(`- [IDX filings](https://www.idx.co.id/en/listed-companies/corporate-actions/?code=${ticker})`);
  } else if (market === "Malaysia" || market === "MY") {
    lines.push(`- [Bursa Malaysia](https://www.bursamalaysia.com/market_information/announcements/company_announcement?stock_code=${ticker})`);
  } else if (market === "Philippines" || market === "PH") {
    lines.push(`- [PSE Edge](https://edge.pse.com.ph/companyPage/companyInfo.do?cmpy_id=${ticker})`);
  } else if (market === "Thailand" || market === "TH") {
    lines.push(`- [SET](https://www.set.or.th/en/market/product/stock/quote/${ticker})`);
  } else if (market === "Singapore" || market === "SG") {
    lines.push(`- [SGX](https://www.sgx.com/securities/equities/${ticker})`);
  }
  lines.push("");

  if (reports.length > 0) {
    lines.push("## 📄 Reports auto-discovered");
    lines.push("");
    for (const r of reports) {
      const status = r.downloaded ? "✅ Downloaded" : "⚠️ Link only (download failed — open link to save manually)";
      lines.push(`- [${r.title}](${r.url}) — ${r.type}${r.year ? ` ${r.year}` : ""} — ${status}`);
    }
  } else {
    lines.push("## ⚠️ No PDF reports auto-discovered");
    lines.push("");
    lines.push("Auto-discovery from search engines is unreliable. Please use the search links above to find:");
    lines.push("- Latest 5 years of annual reports");
    lines.push("- Last 4 quarterly reports");
    lines.push("- Most recent investor presentation");
    lines.push("");
    lines.push("Save PDFs directly into this folder.");
  }
  const content = lines.join("\n");
  const buffer = Buffer.from(content, "utf-8");
  const { Readable } = require("stream");
  try {
    const uploaded = await drive.files.create({
      requestBody: {
        name: `${ticker}_IR_research_links.md`,
        parents: [folderId],
        mimeType: "text/markdown",
      },
      media: {
        mimeType: "text/markdown",
        body: Readable.from(buffer),
      },
      fields: "id",
    });
    return uploaded.data.id || null;
  } catch (e) {
    console.warn("Failed to write IR summary:", e);
    return null;
  }
}
