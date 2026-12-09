'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  DASHBOARD_HIDDEN_KEY,
  DASHBOARD_ORDER_KEY,
  parseDashboardHidden,
  parseDashboardOrder,
  type DashboardBlockId,
} from '@/lib/dashboard-blocks';

interface DashboardBlocksGridProps {
  blocks: Record<DashboardBlockId, React.ReactNode>;
  initialOrder: DashboardBlockId[];
  initialHidden: DashboardBlockId[];
}

export default function DashboardBlocksGrid({
  blocks,
  initialOrder,
  initialHidden,
}: DashboardBlocksGridProps) {
  const [order, setOrder] = useState<DashboardBlockId[]>(initialOrder);
  const [hidden, setHidden] = useState<DashboardBlockId[]>(initialHidden);
  const [draggedId, setDraggedId] = useState<DashboardBlockId | null>(null);
  const [dragOverId, setDragOverId] = useState<DashboardBlockId | null>(null);

  useEffect(() => {
    try {
      const storedOrder = localStorage.getItem(DASHBOARD_ORDER_KEY);
      if (storedOrder !== null) {
        setOrder(parseDashboardOrder(storedOrder));
      }
      const storedHidden = localStorage.getItem(DASHBOARD_HIDDEN_KEY);
      if (storedHidden !== null) {
        setHidden(parseDashboardHidden(storedHidden));
      }
    } catch {
      // Ignora erros de storage em ambientes restritos
    }
  }, []);

  const hiddenSet = new Set(hidden);
  const visibleOrder = order.filter((id) => !hiddenSet.has(id));

  const getSpanClass = (id: DashboardBlockId): string => {
    switch (id) {
      case 'summary_cards':
      case 'recent_transactions':
        return 'lg:col-span-6';
      case 'current_invoice':
        return hiddenSet.has('next_invoices') ? 'lg:col-span-6' : 'lg:col-span-3';
      case 'next_invoices':
        return hiddenSet.has('current_invoice') ? 'lg:col-span-6' : 'lg:col-span-3';
      case 'monthly_evolution':
        return hiddenSet.has('category_donut') ? 'lg:col-span-6' : 'lg:col-span-4';
      case 'category_donut':
        return hiddenSet.has('monthly_evolution') ? 'lg:col-span-6' : 'lg:col-span-2';
    }
  };

  const persistOrder = (nextOrder: DashboardBlockId[]) => {
    const serialized = nextOrder.join(',');
    try {
      localStorage.setItem(DASHBOARD_ORDER_KEY, serialized);
      document.cookie = `${DASHBOARD_ORDER_KEY}=${encodeURIComponent(serialized)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    } catch {
      // Ignora erros de storage
    }
  };

  const handleDragStart = (e: React.DragEvent, id: DashboardBlockId) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (e: React.DragEvent, targetId: DashboardBlockId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedId && draggedId !== targetId && dragOverId !== targetId) {
      setDragOverId(targetId);
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: DashboardBlockId) => {
    e.preventDefault();
    const sourceId = (draggedId || e.dataTransfer.getData('text/plain')) as DashboardBlockId | '';
    if (!sourceId || sourceId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    setOrder((prev) => {
      const fromIdx = prev.indexOf(sourceId);
      const toIdx = prev.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      persistOrder(next);
      return next;
    });

    setDraggedId(null);
    setDragOverId(null);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  if (visibleOrder.length === 0) {
    return (
      <div className="bg-surface-container-lowest border border-dashed border-outline-variant rounded-[22px] p-12 text-center space-y-sm shadow-card">
        <span className="material-symbols-outlined text-4xl text-on-surface-variant opacity-60">dashboard_customize</span>
        <h3 className="text-body-lg font-bold text-on-surface">Todos os blocos do Resumo estão ocultos</h3>
        <p className="text-label-md text-on-surface-variant max-w-md mx-auto">
          Você desativou todos os blocos nas preferências. Ative os blocos desejados para personalizar seu painel.
        </p>
        <div className="pt-sm">
          <Link
            href="/profile"
            className="inline-flex items-center gap-xs px-md py-sm bg-secondary text-on-secondary rounded-xl text-label-md font-bold hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-[18px]">settings</span>
            <span>Configurar blocos nos Parâmetros</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-6 gap-lg stagger">
      {visibleOrder.map((id) => {
        const isDragging = draggedId === id;
        const isOver = dragOverId === id && draggedId !== id;

        return (
          <div
            key={id}
            draggable
            onDragStart={(e) => handleDragStart(e, id)}
            onDragOver={(e) => handleDragOver(e, id)}
            onDragLeave={() => {
              if (dragOverId === id) setDragOverId(null);
            }}
            onDrop={(e) => handleDrop(e, id)}
            onDragEnd={handleDragEnd}
            className={`${getSpanClass(id)} relative group/block transition-all duration-200 rounded-[22px] ${
              isDragging ? 'opacity-45 scale-[0.99]' : ''
            } ${isOver ? 'ring-2 ring-secondary/70 ring-offset-2 ring-offset-background' : ''}`}
          >
            {/* Indicador discreto de arrastar (aparece no hover) */}
            <div
              className="hidden lg:flex items-center gap-0.5 absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 px-2 py-0.5 rounded-full bg-surface-container-lowest/95 border border-outline-variant/40 shadow-sm text-[10px] font-semibold text-on-surface-variant opacity-0 group-hover/block:opacity-100 transition-opacity cursor-grab active:cursor-grabbing select-none"
              title="Clique e arraste para reorganizar este bloco"
            >
              <span className="material-symbols-outlined text-[14px] text-secondary">drag_indicator</span>
              <span>Arrastar</span>
            </div>

            {blocks[id]}
          </div>
        );
      })}
    </div>
  );
}
