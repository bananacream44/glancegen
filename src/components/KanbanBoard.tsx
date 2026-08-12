"use client";

import { useState, useEffect, useCallback } from "react";
import { DragDropContext, DropResult } from "@hello-pangea/dnd";
import { Case } from "@/types";
import { STAGES, TOP_ROW_STAGES, BOTTOM_ROW_STAGES } from "@/lib/stages";
import KanbanColumn from "./KanbanColumn";
import CaseDetailModal from "./CaseDetailModal";
import AddCaseForm from "./AddCaseForm";
import Header from "./Header";
import FilterBar from "./FilterBar";

export default function KanbanBoard() {
  const [cases, setCases] = useState<Case[]>([]);
  const [selectedCase, setSelectedCase] = useState<Case | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [fundFilter, setFundFilter] = useState("");
  const [marketFilter, setMarketFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");

  const fetchCases = useCallback(async () => {
    const res = await fetch("/api/cases");
    if (res.ok) setCases(await res.json());
  }, []);

  useEffect(() => {
    fetchCases();
  }, [fetchCases]);

  const assignees = [...new Set(cases.map((c) => c.assigned_to).filter(Boolean))].sort();

  const filtered = cases.filter((c) => {
    if (fundFilter && c.fund !== fundFilter) return false;
    if (marketFilter && c.market !== marketFilter) return false;
    if (assigneeFilter && c.assigned_to !== assigneeFilter) return false;
    return true;
  });

  function getCasesForStage(stageId: string): Case[] {
    return filtered
      .filter((c) => c.stage === stageId)
      .sort((a, b) => a.stage_order - b.stage_order);
  }

  async function handleDragEnd(result: DropResult) {
    const { draggableId, source, destination } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    const newStage = destination.droppableId;
    const newOrder = destination.index;

    // Optimistic update
    setCases((prev) => {
      const updated = prev.map((c) => {
        if (c.id === draggableId) {
          return { ...c, stage: newStage, stage_order: newOrder };
        }
        return c;
      });
      return updated;
    });

    await fetch("/api/cases/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caseId: draggableId, newStage, newOrder }),
    });

    fetchCases();
  }

  function handleCardClick(c: Case) {
    setSelectedCase(c);
  }

  function handleModalClose() {
    setSelectedCase(null);
    setShowAddForm(false);
  }

  function handleUpdated() {
    setSelectedCase(null);
    setShowAddForm(false);
    fetchCases();
  }

  return (
    <div className="flex flex-col h-screen">
      <Header onAddCase={() => setShowAddForm(true)} />
      <FilterBar
        fundFilter={fundFilter}
        marketFilter={marketFilter}
        assigneeFilter={assigneeFilter}
        assignees={assignees}
        onFundChange={setFundFilter}
        onMarketChange={setMarketFilter}
        onAssigneeChange={setAssigneeFilter}
      />
      <DragDropContext onDragEnd={handleDragEnd}>
        <div className="flex-1 flex flex-col min-h-0 p-3 gap-2">
          {/* Main pipeline stages — takes ~65% of space, scrolls internally */}
          <div className="flex gap-2 items-start" style={{ flex: '65 1 0%', minHeight: 0, overflow: 'auto' }}>
            {TOP_ROW_STAGES.map((stage) => (
              <KanbanColumn
                key={stage.id}
                stage={stage}
                cases={getCasesForStage(stage.id)}
                onCardClick={handleCardClick}
              />
            ))}
          </div>
          {/* Watchlist, Activated, Exit — always visible at bottom */}
          <div className="flex gap-2 items-start" style={{ flex: '35 1 0%', minHeight: 0, overflow: 'auto' }}>
            {BOTTOM_ROW_STAGES.map((stage) => (
              <KanbanColumn
                key={stage.id}
                stage={stage}
                cases={getCasesForStage(stage.id)}
                onCardClick={handleCardClick}
              />
            ))}
          </div>
        </div>
      </DragDropContext>

      {selectedCase && (
        <CaseDetailModal
          caseData={selectedCase}
          onClose={handleModalClose}
          onUpdated={handleUpdated}
        />
      )}
      {showAddForm && (
        <AddCaseForm onClose={handleModalClose} onCreated={handleUpdated} />
      )}
    </div>
  );
}
