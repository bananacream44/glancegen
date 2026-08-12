"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { signOut } from "next-auth/react";
import GlanceDisplay from "@/components/GlanceDisplay";
import type { GlanceData } from "@/lib/glance";

const MARKETS = [
  "Vietnam",
  "Indonesia",
  "Philippines",
  "Malaysia",
  "Thailand",
  "Singapore",
  "Overseas Listed",
];

type Status = "idle" | "searching" | "loading" | "creating" | "done" | "error";

export default function GlancePage() {
  const { data: session, status: authStatus } = useSession();
  const router = useRouter();

  const [ticker, setTicker] = useState("");
  const [market, setMarket] = useState("Vietnam");
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState(0);
  const [progressMsg, setProgressMsg] = useState("");
  const [glance, setGlance] = useState<Partial<GlanceData> | null>(null);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const [warning, setWarning] = useState("");

  if (authStatus === "loading") return null;
  if (!session) {
    router.push("/login");
    return null;
  }

  async function handleSearch() {
    if (!ticker.trim()) return;
    setError("");
    setWarning("");
    setGlance(null);
    setFileName("");                 // clear stale filename from previous query
    setStatus("searching");
    setProgress(5);
    setProgressMsg("Searching Drive for existing case...");

    try {
      // Step 1: Search Drive
      const searchRes = await fetch("/api/glance/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker: ticker.trim(), market }),
      });
      const searchData = await searchRes.json();

      if (searchData.error) {
        // If Drive access fails, skip to creating from scratch
        if (searchRes.status === 403) {
          setWarning("Drive access unavailable — creating glance from Yahoo Finance data only.");
          await createNewGlance();
          return;
        }
        throw new Error(searchData.error);
      }

      if (searchData.found && searchData.glanceFile) {
        // Found an existing glance — fetch and display
        setStatus("loading");
        setProgress(40);
        setProgressMsg("Reading glance from Drive...");

        const fetchRes = await fetch("/api/glance/fetch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileId: searchData.glanceFile.fileId,
            mimeType: searchData.glanceFile.mimeType,
            ticker: ticker.trim(),
            market,
            fileName: searchData.glanceFile.fileName,
            modifiedTime: searchData.glanceFile.modifiedTime,
          }),
        });
        const fetchData = await fetchRes.json();

        if (fetchData.error) throw new Error(fetchData.error);

        setGlance(fetchData.glance);
        setFileName(fetchData.fileName || searchData.glanceFile.fileName);
        setStatus("done");
        setProgress(100);
        setProgressMsg(fetchData.message || "Glance loaded with updated share price.");
        if (fetchData.dataSource === "yahoo") {
          setWarning(fetchData.message || "Using Yahoo Finance data (glance older than 6 months or parse failed).");
        }
      } else {
        // No existing glance — create new one
        await createNewGlance();
      }
    } catch (e: any) {
      setError(e.message || "Something went wrong");
      setStatus("error");
    }
  }

  async function createNewGlance() {
    setStatus("creating");
    setProgress(10);
    setProgressMsg("Building new glance from scratch...");

    try {
      const res = await fetch("/api/glance/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker: ticker.trim(), market }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Creation failed");
      }

      // Read SSE stream
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) throw new Error("No response stream");

      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === "progress") {
              setProgress(data.pct);
              setProgressMsg(data.msg);
            } else if (data.type === "warning") {
              setWarning(data.msg);
            } else if (data.type === "complete") {
              setGlance(data.glance);
              if (data.fileName) setFileName(data.fileName);
              setStatus("done");
              setProgress(100);
              setProgressMsg("New glance created!");
            } else if (data.type === "error") {
              throw new Error(data.msg);
            }
          } catch (parseErr) {
            // Skip malformed SSE lines
          }
        }
      }
    } catch (e: any) {
      setError(e.message || "Failed to create glance");
      setStatus("error");
    }
  }

  const isLoading = status === "searching" || status === "loading" || status === "creating";

  return (
    <div className="min-h-screen" style={{ background: "#F7F7F7" }}>
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <Image src="/e-mark.svg" alt="Endurance Capital" width={32} height={32} />
          <div>
            <h1
              className="text-lg tracking-tight"
              style={{ fontFamily: "'Georgia', 'Times New Roman', serif", fontWeight: 400, color: "#000" }}
            >
              Endurance Capital — quick glance
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="/board"
            className="text-sm px-4 py-2 rounded-lg hover:opacity-90 transition font-medium border"
            style={{ color: "#417AC4", borderColor: "#417AC4" }}
          >
            Pipeline Board
          </a>
          {session?.user && (
            <div className="flex items-center gap-2">
              <span className="text-sm" style={{ color: "#434444" }}>
                {session.user.name || session.user.email}
              </span>
              <button
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="text-sm hover:opacity-70 transition"
                style={{ color: "#8D73BD" }}
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Search bar */}
      <div className="max-w-5xl mx-auto px-6 pt-8 pb-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="block text-xs font-medium mb-1" style={{ color: "#434444", fontFamily: "Arial, sans-serif" }}>
                Ticker
              </label>
              <input
                type="text"
                value={ticker}
                onChange={(e) => setTicker(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && !isLoading && handleSearch()}
                placeholder="e.g. ACB, FPT, ERAA"
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                style={{ fontFamily: "Arial, sans-serif" }}
                disabled={isLoading}
              />
            </div>
            <div className="w-48">
              <label className="block text-xs font-medium mb-1" style={{ color: "#434444", fontFamily: "Arial, sans-serif" }}>
                Market
              </label>
              <select
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-blue-400 bg-white"
                style={{ fontFamily: "Arial, sans-serif" }}
                disabled={isLoading}
              >
                {MARKETS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={handleSearch}
              disabled={isLoading || !ticker.trim()}
              className="px-6 py-2.5 text-white text-sm rounded-lg hover:opacity-90 transition font-medium disabled:opacity-50"
              style={{ background: "#359244" }}
            >
              {isLoading ? "Loading..." : "Go"}
            </button>
          </div>

          {/* Progress bar */}
          {isLoading && (
            <div className="mt-4">
              <div className="flex justify-between text-xs mb-1" style={{ color: "#434444", fontFamily: "Arial, sans-serif" }}>
                <span>{progressMsg}</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${progress}%`, background: "#359244" }}
                />
              </div>
            </div>
          )}

          {/* Warning */}
          {warning && (
            <div className="mt-3 px-4 py-2 rounded-lg text-sm" style={{ background: "#FBF6EA", color: "#C9A84C", fontFamily: "Arial, sans-serif" }}>
              {warning}
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="mt-3 px-4 py-2 rounded-lg text-sm" style={{ background: "#FDF0F0", color: "#D03232", fontFamily: "Arial, sans-serif" }}>
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Glance display */}
      {glance && status === "done" && (
        <div className="max-w-7xl mx-auto px-6 pb-12">
          {/* Meta info bar */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <span
                className="text-xs px-3 py-1 rounded-full"
                style={{
                  background: glance.source === "existing" ? "#EEF4FB" : "#EDF7EF",
                  color: glance.source === "existing" ? "#417AC4" : "#359244",
                  fontFamily: "Arial, sans-serif",
                }}
              >
                {glance.source === "existing" ? "From Drive" : "Newly created"}
              </span>
              {glance.glanceDate && (
                <span className="text-xs" style={{ color: "#434444", fontFamily: "Arial, sans-serif" }}>
                  Data as of: {glance.glanceDate}
                  {isStale(glance.glanceDate) && (
                    <span className="ml-2 text-amber-600">(older than 6 months — consider updating)</span>
                  )}
                </span>
              )}
              {fileName && (
                <span className="text-xs" style={{ color: "#999", fontFamily: "Arial, sans-serif" }}>
                  File: {fileName}
                </span>
              )}
            </div>
            {glance.driveFileId && (
              <a
                href={`https://docs.google.com/spreadsheets/d/${glance.driveFileId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs px-3 py-1 rounded-lg border hover:opacity-80 transition"
                style={{ color: "#417AC4", borderColor: "#417AC4", fontFamily: "Arial, sans-serif" }}
              >
                Open in Drive
              </a>
            )}
          </div>

          <GlanceDisplay data={glance as GlanceData} />
        </div>
      )}

      {/* Empty state */}
      {status === "idle" && (
        <div className="max-w-5xl mx-auto px-6 pt-12 text-center">
          <p className="text-sm" style={{ color: "#999", fontFamily: "Arial, sans-serif" }}>
            Enter a ticker to view or create a quick glance. Searches EC case files on Drive first, then builds from Yahoo Finance if no existing file is found.
          </p>
        </div>
      )}
    </div>
  );
}

function isStale(dateStr: string): boolean {
  const d = new Date(dateStr);
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  return d < sixMonthsAgo;
}
