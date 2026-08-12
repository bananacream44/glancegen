"use client";

import { Draggable } from "@hello-pangea/dnd";
import { Case } from "@/types";
import { FUNDS } from "@/lib/stages";

interface CaseCardProps {
  c: Case;
  index: number;
  onClick: (c: Case) => void;
}

export default function CaseCard({ c, index, onClick }: CaseCardProps) {
  const isVN = c.fund === FUNDS[0];
  const isSEA = c.fund === FUNDS[1];
  const fundShort = isVN ? "VN II" : isSEA ? "SEA III" : "";
  const fundBg = isVN ? "#D03232" : isSEA ? "#417AC4" : "#434444";

  return (
    <Draggable draggableId={c.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          onClick={() => onClick(c)}
          className={`bg-white rounded-md border border-gray-200 p-2 cursor-pointer transition-shadow hover:shadow-md ${
            snapshot.isDragging ? "shadow-lg" : "shadow-sm"
          }`}
          style={{
            ...provided.draggableProps.style,
            borderLeft: snapshot.isDragging ? '2px solid #417AC4' : undefined,
          }}
        >
          <div className="flex items-start justify-between gap-1 mb-1">
            <h3 className="text-xs leading-tight truncate" style={{ fontFamily: "'Arial', sans-serif", fontWeight: 600, color: '#000' }}>
              {c.company_name}
            </h3>
            {c.ticker && (
              <span className="text-[10px] px-1 py-0.5 rounded shrink-0" style={{ fontFamily: "monospace", color: '#434444', background: '#F7F7F7' }}>
                {c.ticker}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1 mb-1">
            {c.fund && fundShort && (
              <span className="text-[9px] font-medium px-1 py-0.5 rounded text-white" style={{ background: fundBg }}>
                {fundShort}
              </span>
            )}
            {c.market && (
              <span className="text-[9px] font-medium px-1 py-0.5 rounded" style={{ background: '#F7F7F7', color: '#434444' }}>
                {c.market}
              </span>
            )}
            {c.latest_est_irr != null && (
              <span className="text-[9px] font-medium px-1 py-0.5 rounded" style={{ background: '#EDF7EF', color: '#2C7C2E' }}>
                {c.latest_est_irr.toFixed(1)}% IRR
              </span>
            )}
          </div>
          {c.assigned_to && (
            <div className="flex items-center gap-1">
              <div className="w-4 h-4 rounded-full flex items-center justify-center" style={{ background: '#8D73BD' }}>
                <span className="text-[8px] font-medium text-white">
                  {c.assigned_to.charAt(0).toUpperCase()}
                </span>
              </div>
              <span className="text-[9px]" style={{ color: '#434444' }}>{c.assigned_to}</span>
            </div>
          )}
        </div>
      )}
    </Draggable>
  );
}
