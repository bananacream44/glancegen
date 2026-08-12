/**
 * Cafef.vn shareholder data fetcher.
 *
 * Fetches major shareholder structure from cafef.vn's public JSON API.
 * Currently supported: Vietnam (HOSE/HNX).
 *
 * API endpoint: https://cafef.vn/du-lieu/Ajax/PageNew/CoCauSoHuu.ashx?Symbol={TICKER}
 *
 * Response shape:
 *   {
 *     Data: {
 *       CoDongSoHuu: Array<{ Name, AssetVolume, AssetRate, Code, UpdatedDate }>,
 *       NuocNgoai: number,   // % held by foreigners
 *       NhaNuoc: number,     // % held by state
 *       Khac: number,        // % held by other
 *     }
 *   }
 *
 * Vietnamese number format:
 *   - AssetVolume: "76.795.662" → 76795662  (period = thousands separator)
 *   - AssetRate:   "4,51"       → 4.51      (comma = decimal)
 */

import { Shareholder } from "./glance";

/** Parse a Vietnamese-formatted number string to a JS number. */
function vnNum(s: string): number {
  if (!s) return 0;
  // Remove thousands separators (.), then replace decimal comma with dot
  return parseFloat(s.replace(/\./g, "").replace(",", ".")) || 0;
}

/** Strip HTML tags from cafef Url field to get plain name. */
function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, "").trim();
}

export interface CafefOwnershipBreakdown {
  foreignPct: number; // NuocNgoai
  statePct: number;   // NhaNuoc
  otherPct: number;   // Khac
  asOfDate?: string;  // UpdatedDate from most recent holder
}

export interface CafefShareholderResult {
  shareholders: Shareholder[];
  breakdown: CafefOwnershipBreakdown | null;
  source: "cafef";
}

/**
 * Fetch shareholder structure from cafef.vn for a Vietnamese-listed stock.
 * Returns null if the market is not Vietnam or if the fetch fails.
 */
export async function getCafefShareholders(
  ticker: string,
  market: string
): Promise<CafefShareholderResult | null> {
  if (market !== "Vietnam") return null;

  const url = `https://cafef.vn/du-lieu/Ajax/PageNew/CoCauSoHuu.ashx?Symbol=${ticker.toUpperCase()}`;

  let json: any;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Referer: `https://cafef.vn/`,
      },
      // 10-second timeout
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      console.warn(`[cafef] HTTP ${res.status} for ${ticker}`);
      return null;
    }

    json = await res.json();
  } catch (e) {
    console.warn("[cafef] fetch error:", e);
    return null;
  }

  const data = json?.Data;
  if (!data) return null;

  const rawHolders: any[] = data.CoDongSoHuu || [];

  // Parse each holder
  const shareholders: Shareholder[] = rawHolders
    .map((h) => ({
      name: stripTags(h.Url || h.Name || ""),
      shares: Math.round(vnNum(h.AssetVolume)),
      pct: vnNum(h.AssetRate) / 100, // convert % to fraction (e.g. 4.51 → 0.0451)
    }))
    .filter((s) => s.pct > 0) // exclude zero-pct entries
    .sort((a, b) => b.pct - a.pct); // sort descending by ownership

  // NuocNgoai/NhaNuoc/Khac are plain JS numbers (e.g. 28.57 = 28.57%), NOT Vietnamese-formatted strings
  const breakdown: CafefOwnershipBreakdown = {
    foreignPct: parseFloat(String(data.NuocNgoai || 0)) / 100,
    statePct: parseFloat(String(data.NhaNuoc || 0)) / 100,
    otherPct: parseFloat(String(data.Khac || 0)) / 100,
    asOfDate: rawHolders[0]?.UpdatedDate,
  };

  return { shareholders, breakdown, source: "cafef" };
}
