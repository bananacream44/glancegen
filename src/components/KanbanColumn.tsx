"use client";

import { Droppable } from "@hello-pangea/dnd";
import { Case, Stage } from "@/types";
import CaseCard from "./CaseCard";

interface KanbanColumnProps {
  stage: Stage;
  cases: Case[];
  onCardClick: (c: Case) => void;
}

export default function KanbanColumn({ stage, cases, onCardClick }: KanbanColumnProps) {
  return (
    <div className="flex flex-col flex-1 min-w-0">
      <div
        className="flex items-center gap-1.5 px-2 py-1.5 rounded-t-md"
        style={{ borderTop: `2px solid ${stage.color}`, background: stage.bgColor }}
      >
        <h2
          className="text-xs truncate"
          style={{ fontFamily: "'Georgia', 'Times New Roman', serif", fontWeight: 400, color: stage.color }}
        >
          {stage.label}
        </h2>
        <span
          className="text-[10px] rounded-full w-4 h-4 flex items-center justify-center shrink-0"
          style={{ color: '#434444', background: 'rgba(255,255,255,0.8)', fontFamily: "'Arial', sans-serif" }}
        >
          {cases.length}
        </span>
      </div>
      <Droppable droppableId={stage.id}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className="flex-1 p-1.5 space-y-1.5 rounded-b-md min-h-[80px] transition-colors"
            style={{ background: snapshot.isDraggingOver ? '#EEF4FB' : '#EFEFEF' }}
          >
            {cases.map((c, i) => (
              <CaseCard key={c.id} c={c} index={i} onClick={onCardClick} />
            ))}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
}
