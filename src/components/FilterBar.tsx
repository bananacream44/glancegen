"use client";

import { FUNDS, MARKETS, TEAM_MEMBERS } from "@/lib/stages";

interface FilterBarProps {
  fundFilter: string;
  marketFilter: string;
  assigneeFilter: string;
  assignees: string[];
  onFundChange: (v: string) => void;
  onMarketChange: (v: string) => void;
  onAssigneeChange: (v: string) => void;
}

export default function FilterBar({
  fundFilter, marketFilter, assigneeFilter, assignees,
  onFundChange, onMarketChange, onAssigneeChange,
}: FilterBarProps) {
  const selectClass =
    "text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-transparent";

  return (
    <div className="flex items-center gap-3 px-6 py-2 bg-white border-b border-gray-200 shrink-0">
      <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">Filters</span>
      <select value={fundFilter} onChange={(e) => onFundChange(e.target.value)} className={selectClass}>
        <option value="">All Funds</option>
        {FUNDS.map((f) => (
          <option key={f} value={f}>{f}</option>
        ))}
      </select>
      <select value={marketFilter} onChange={(e) => onMarketChange(e.target.value)} className={selectClass}>
        <option value="">All Markets</option>
        {MARKETS.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
      <select value={assigneeFilter} onChange={(e) => onAssigneeChange(e.target.value)} className={selectClass}>
        <option value="">All Assignees</option>
        {TEAM_MEMBERS.map((a) => (
          <option key={a} value={a}>{a}</option>
        ))}
      </select>
    </div>
  );
}
