"use client";

import { useState, useEffect, useCallback } from "react";
import { Case, CaseHistory } from "@/types";
import { STAGES, MARKETS, FUNDS, TEAM_MEMBERS } from "@/lib/stages";

interface CaseDetailModalProps {
  caseData: Case;
  onClose: () => void;
  onUpdated: () => void;
}

export default function CaseDetailModal({ caseData, onClose, onUpdated }: CaseDetailModalProps) {
  const [form, setForm] = useState({
    company_name: caseData.company_name,
    ticker: caseData.ticker,
    market: caseData.market,
    fund: caseData.fund,
    stage: caseData.stage,
    assigned_to: caseData.assigned_to,
    latest_est_irr: caseData.latest_est_irr?.toString() || "",
    market_cap_usd: caseData.market_cap_usd?.toString() || "",
    thesis_summary: caseData.thesis_summary,
    key_next_steps: caseData.key_next_steps,
    notes: caseData.notes,
  });
  const [history, setHistory] = useState<CaseHistory[]>([]);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"details" | "history">("details");

  const fetchHistory = useCallback(async () => {
    const res = await fetch(`/api/cases/${caseData.id}/history`);
    if (res.ok) setHistory(await res.json());
  }, [caseData.id]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSave() {
    setSaving(true);
    await fetch(`/api/cases/${caseData.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        latest_est_irr: form.latest_est_irr ? parseFloat(form.latest_est_irr) : null,
        market_cap_usd: form.market_cap_usd ? parseFloat(form.market_cap_usd) : null,
      }),
    });
    setSaving(false);
    onUpdated();
  }

  async function handleDelete() {
    if (!confirm(`Delete "${caseData.company_name}"? This cannot be undone.`)) return;
    await fetch(`/api/cases/${caseData.id}`, { method: "DELETE" });
    onUpdated();
  }

  const inputClass =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent";

  const stageLabel = (id: string) => STAGES.find((s) => s.id === id)?.label || id;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-gray-200 shrink-0">
          <h2 className="text-lg font-semibold text-gray-900">{caseData.company_name}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
        </div>

        <div className="flex border-b border-gray-200 shrink-0">
          <button
            className={`px-5 py-2.5 text-sm font-medium transition ${tab === "details" ? "text-gray-900 border-b-2 border-gray-900" : "text-gray-400 hover:text-gray-600"}`}
            onClick={() => setTab("details")}
          >
            Details
          </button>
          <button
            className={`px-5 py-2.5 text-sm font-medium transition ${tab === "history" ? "text-gray-900 border-b-2 border-gray-900" : "text-gray-400 hover:text-gray-600"}`}
            onClick={() => setTab("history")}
          >
            History ({history.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === "details" ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Company Name</label>
                <input value={form.company_name} onChange={(e) => set("company_name", e.target.value)} className={inputClass} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Ticker</label>
                  <input value={form.ticker} onChange={(e) => set("ticker", e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Market</label>
                  <select value={form.market} onChange={(e) => set("market", e.target.value)} className={inputClass}>
                    <option value="">Select...</option>
                    {MARKETS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Fund</label>
                  <select value={form.fund} onChange={(e) => set("fund", e.target.value)} className={inputClass}>
                    <option value="">Select...</option>
                    {FUNDS.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Stage</label>
                  <select value={form.stage} onChange={(e) => set("stage", e.target.value)} className={inputClass}>
                    {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Latest Est. IRR (%)</label>
                  <input type="number" step="0.1" value={form.latest_est_irr} onChange={(e) => set("latest_est_irr", e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Market Cap (USD M)</label>
                  <input type="number" step="1" value={form.market_cap_usd} onChange={(e) => set("market_cap_usd", e.target.value)} className={inputClass} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Assigned To</label>
                <select value={form.assigned_to} onChange={(e) => set("assigned_to", e.target.value)} className={inputClass}>
                  <option value="">Select...</option>
                  {TEAM_MEMBERS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Thesis Summary</label>
                <textarea value={form.thesis_summary} onChange={(e) => set("thesis_summary", e.target.value)} className={inputClass + " h-20 resize-none"} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Key Next Steps</label>
                <textarea value={form.key_next_steps} onChange={(e) => set("key_next_steps", e.target.value)} className={inputClass + " h-16 resize-none"} placeholder="What needs to happen next?" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Notes</label>
                <textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass + " h-32 resize-none"} placeholder="Free-form notes..." />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {history.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">No history yet</p>
              ) : (
                history.map((h) => (
                  <div key={h.id} className="flex gap-3 text-sm">
                    <div className="w-2 h-2 bg-gray-300 rounded-full mt-1.5 shrink-0" />
                    <div className="flex-1">
                      <div className="text-gray-700">
                        <span className="font-medium">{h.field_changed}</span>
                        {h.field_changed === "created" ? (
                          <span> — case created</span>
                        ) : h.field_changed === "stage" ? (
                          <span>
                            {" "}changed from <span className="font-medium">{stageLabel(h.old_value || "")}</span> to{" "}
                            <span className="font-medium">{stageLabel(h.new_value || "")}</span>
                          </span>
                        ) : (
                          <span>
                            {" "}changed from &quot;{h.old_value}&quot; to &quot;{h.new_value}&quot;
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5">
                        {h.changed_by && <span>{h.changed_by} &middot; </span>}
                        {new Date(h.changed_at).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between p-5 border-t border-gray-200 shrink-0">
          <button onClick={handleDelete} className="text-sm text-red-500 hover:text-red-700 transition">
            Delete Case
          </button>
          <div className="flex gap-3">
            <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 transition">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="px-4 py-2 text-sm bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 transition font-medium">
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
