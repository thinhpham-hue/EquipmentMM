import React, { useRef, useState } from 'react';
import { getGroupPrefix, getTrailingNumber, isAvailable, canBorrow } from '../../utils/Helpers';
import { HEALTH_LABELS, healthTone } from '../../utils/constants';
import { startDrag, endDrag } from '../../utils/dragState';

// Lưới số thẻ nhớ theo từng lô (cùng tiền tố mã). Bấm từng số để chọn lẻ, Shift + bấm để chọn cả đoạn.
// Kéo 1 ô đang chọn = kéo mọi thẻ đang chọn; kéo 1 ô chưa chọn = kéo đúng thẻ đó.
export default function SdGrid({ cards, hideOut, selectedIds, setSelectedIds, getProjectName }) {
  const [collapsed, setCollapsed] = useState(new Set());
  const anchorRef = useRef(null);

  const lots = [];
  const byPrefix = {};
  cards.forEach((c) => {
    const prefix = getGroupPrefix(c.id);
    if (!byPrefix[prefix]) {
      byPrefix[prefix] = { prefix, cards: [] };
      lots.push(byPrefix[prefix]);
    }
    byPrefix[prefix].cards.push(c);
  });
  lots.forEach((l) => l.cards.sort((a, b) => getTrailingNumber(a.id) - getTrailingNumber(b.id)));
  lots.sort((a, b) => a.prefix.localeCompare(b.prefix));

  if (lots.length === 0) {
    return (
      <div className="text-center py-10 text-slate-500 text-xs">
        <i className="fa-solid fa-sd-card text-2xl mb-2 block"></i>Không tìm thấy thẻ nhớ
      </div>
    );
  }

  const clickCell = (e, card, lot) => {
    const anchor = anchorRef.current && lot.cards.find((c) => c.id === anchorRef.current);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (e.shiftKey && anchor) {
        const [lo, hi] = [getTrailingNumber(anchor.id), getTrailingNumber(card.id)].sort((a, b) => a - b);
        lot.cards
          .filter((c) => canBorrow(c) && getTrailingNumber(c.id) >= lo && getTrailingNumber(c.id) <= hi)
          .forEach((c) => next.add(c.id));
      } else if (next.has(card.id)) next.delete(card.id);
      else next.add(card.id);
      return next;
    });
    anchorRef.current = card.id;
  };

  const dragCell = (e, card) => {
    const ids =
      selectedIds.has(card.id) && selectedIds.size > 1
        ? cards.filter((c) => selectedIds.has(c.id)).map((c) => c.id)
        : [card.id];
    startDrag(e, 'in', { type: 'SD_TO_PROJECT', cardIds: ids }, ids.length > 1 ? `${ids.length} thẻ nhớ → dự án` : null);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-3 text-[10.5px] text-slate-400 px-1">
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-2.5 rounded-sm border border-slate-600 bg-slate-950"></i>Trong kho</span>
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-2.5 rounded-sm bg-indigo-400"></i>Đang chọn</span>
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-2.5 rounded-sm border border-dashed border-slate-600"></i>Ở dự án</span>
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-2.5 rounded-sm border border-rose-500 bg-rose-500/20"></i>Hỏng / bảo hành</span>
      </div>

      {lots.map((lot) => {
        const first = lot.cards[0];
        const open = !collapsed.has(lot.prefix);
        const avail = lot.cards.filter(canBorrow).length;
        const selN = lot.cards.filter((c) => selectedIds.has(c.id)).length;
        const shown = hideOut ? lot.cards.filter((c) => isAvailable(c.status)) : lot.cards;
        const isVideo = first.isVideoCard !== false;

        return (
          <div key={lot.prefix} className="rounded-xl border border-slate-800 bg-slate-900 p-2.5 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() =>
                  setCollapsed((prev) => {
                    const next = new Set(prev);
                    if (next.has(lot.prefix)) next.delete(lot.prefix);
                    else next.add(lot.prefix);
                    return next;
                  })
                }
                aria-expanded={open}
                className="flex items-center gap-2 flex-1 min-w-0 text-left flex-wrap"
              >
                <i className={`fa-solid fa-chevron-down text-[9px] text-slate-500 transition-transform ${open ? '' : '-rotate-90'}`}></i>
                <span className="font-mono font-bold text-[11.5px] text-slate-100">{lot.prefix}</span>
                {first.capacity && (
                  <span className="px-1.5 py-px rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {first.capacity}
                  </span>
                )}
                <span
                  className={`px-1.5 py-px rounded text-[10px] font-bold border ${
                    isVideo ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  {isVideo ? 'Thẻ quay' : 'Âm thanh'}
                </span>
              </button>
              {selN > 0 && (
                <span className="px-1.5 py-px rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300">chọn {selN}</span>
              )}
              <span
                className={`px-1.5 rounded-full text-[10px] font-mono font-bold ${
                  avail === 0 ? 'bg-amber-400/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                còn {avail}/{lot.cards.length}
              </span>
            </div>

            {open && (
              <div className="grid gap-1 grid-cols-[repeat(auto-fill,minmax(38px,1fr))]">
                {shown.map((c) => {
                  const num = getTrailingNumber(c.id);
                  const tone = healthTone(c.healthStatus);
                  const out = !isAvailable(c.status);
                  const usable = canBorrow(c);
                  const on = selectedIds.has(c.id);
                  const title = tone
                    ? `${c.id}: ${HEALTH_LABELS[c.healthStatus]}${c.note ? ` (${c.note})` : ''}`
                    : out
                      ? `${c.id}: đang ở ${getProjectName(c.currentProject)}`
                      : c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={!usable}
                      draggable={usable}
                      onDragStart={(e) => dragCell(e, c)}
                      onDragEnd={endDrag}
                      onClick={(e) => clickCell(e, c, lot)}
                      title={title}
                      aria-pressed={on}
                      className={`h-7 rounded-md border font-mono text-[11px] font-bold transition-colors ${
                        tone
                          ? 'border-rose-500/50 bg-rose-500/15 text-rose-300 cursor-not-allowed'
                          : out
                            ? 'border-dashed border-slate-700 text-slate-600 cursor-not-allowed'
                            : on
                              ? 'bg-indigo-400 border-indigo-400 text-slate-950 cursor-grab'
                              : 'border-slate-700 bg-slate-950 text-indigo-200 hover:border-indigo-400 cursor-grab'
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
