"use client";

import { useState } from "react";
import { STAGES, MARKETS, FUNDS, TEAM_MEMBERS } from "@/lib/stages";

interface AddCaseFormProps {
  onClose: () => void;
  onCreated: () => void;
}

export default function AddCaseForm({ onClose, onCreated }: AddCaseFormProps) {
  const [form, setForm] = useState({
    company_name: "",
    ticker: "",
    market: "",
    fund: "",
    stage: "idea",
    assigned_to: "",
    latest_est_irr: "",
    market_cap_usd: "",
    thesis_summary: "",
    key_next_steps: "",
  });
  const [saving, setSaving] = useState(false);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.company_name.trim()) return;
    setSaving(true);
    await fetch("/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        latest_est_irr: form.latest_est_irr ? parseFloat(form.latest_est_irr) : null,
        market_cap_usd: form.market_cap_usd ? parseFloat(form.market_cap_usd) : null,
      }),
    });
    setSaving(false);
    onCreated();
  }

  const inputClass =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent";

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">New Investment Case</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Company Name *</label>
            <input value={form.company_name} onChange={(e) => set("company_name", e.target.value)} className={inputClass} required autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Ticker</label>
              <input value={form.ticker} onChange={(e) => set("ticker", e.target.value)} className={inputClass} placeholder="e.g. FPT" />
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
              <input type="number" step="0.1" value={form.latest_est_irr} onChange={(e) => set("latest_est_irr", e.target.value)} className={inputClass} placeholder="25.0" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Market Cap (USD M)</label>
              <input type="number" step="1" value={form.market_cap_usd} onChange={(e) => set("market_cap_usd", e.target.value)} className={inputClass} placeholder="1000" />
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
            <textarea value={form.thesis_summary} onChange={(e) => set("thesis_summary", e.target.value)} className={inputClass + " h-20 resize-none"} placeholder="What has the market gotten wrong about this stock?" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Key Next Steps</label>
            <textarea value={form.key_next_steps} onChange={(e) => set("key_next_steps", e.target.value)} className={inputClass + " h-16 resize-none"} placeholder="What needs to happen next to advance this case?" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 transition">Cancel</button>
            <button type="submit" disabled={saving || !form.company_name.trim()} className="px-4 py-2 text-sm bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 transition font-medium">
              {saving ? "Creating..." : "Create Case"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
