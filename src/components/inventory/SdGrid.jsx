import React, { useRef, useState } from 'react';
import { getGroupPrefix, getTrailingNumber, isAvailable, canBorrow } from '../../utils/Helpers';
import { HEALTH_LABELS, healthTone } from '../../utils/constants';
import { startDrag, endDrag } from '../../utils/dragState';

// Lưới số thẻ nhớ theo từng lô (cùng tiền tố mã). Bấm từng số để chọn lẻ, Shift + bấm để chọn cả đoạn.
// Kéo 1 ô đang chọn = kéo mọi thẻ đang chọn; kéo 1 ô chưa chọn = kéo đúng thẻ đó.
// Nút bút ở đầu lô / chuột phải vào số: mở form cập nhật tình trạng thẻ (hư, bảo hành, thất lạc).
export default function SdGrid({ cards, hideBorrowed, selectedIds, setSelectedIds, onEditStatus, getProjectName }) {
  const [collapsed, setCollapsed] = useState(new Set());
  const anchorRef = useRef(null);

  const lots = [];
  const byPrefix = {};
  cards.forEach((card) => {
    const prefix = getGroupPrefix(card.id);
    if (!byPrefix[prefix]) {
      byPrefix[prefix] = { prefix, cards: [] };
      lots.push(byPrefix[prefix]);
    }
    byPrefix[prefix].cards.push(card);
  });
  lots.forEach((lot) => lot.cards.sort((left, right) => getTrailingNumber(left.id) - getTrailingNumber(right.id)));
  lots.sort((left, right) => left.prefix.localeCompare(right.prefix));

  if (lots.length === 0) {
    return (
      <div className="text-center py-10 text-slate-500 text-xs">
        <i className="fa-solid fa-sd-card text-2xl mb-2 block"></i>Không tìm thấy thẻ nhớ
      </div>
    );
  }

  const clickCell = (event, card, lot) => {
    const anchor = anchorRef.current && lot.cards.find((lotCard) => lotCard.id === anchorRef.current);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (event.shiftKey && anchor) {
        const [rangeStart, rangeEnd] = [getTrailingNumber(anchor.id), getTrailingNumber(card.id)].sort((left, right) => left - right);
        lot.cards
          .filter((lotCard) => canBorrow(lotCard) && getTrailingNumber(lotCard.id) >= rangeStart && getTrailingNumber(lotCard.id) <= rangeEnd)
          .forEach((lotCard) => next.add(lotCard.id));
      } else if (next.has(card.id)) next.delete(card.id);
      else next.add(card.id);
      return next;
    });
    anchorRef.current = card.id;
  };

  // Mở form tình trạng: luôn mang theo mọi thẻ đang chọn (kể cả ở lô khác) + thẻ vừa bấm (nếu có)
  const openStatus = (prefix, card) => {
    const ids = [...selectedIds];
    if (card && !selectedIds.has(card.id)) ids.push(card.id);
    onEditStatus(prefix, ids);
  };

  const dragCell = (event, card) => {
    const ids =
      selectedIds.has(card.id) && selectedIds.size > 1
        ? cards.filter((selectedCard) => selectedIds.has(selectedCard.id)).map((selectedCard) => selectedCard.id)
        : [card.id];
    startDrag(event, 'in', { type: 'SD_TO_PROJECT', cardIds: ids }, ids.length > 1 ? `${ids.length} thẻ nhớ → dự án` : null);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-3 text-[10.5px] text-slate-400 px-1">
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-2.5 rounded-sm border border-slate-600 bg-slate-950"></i>Trong kho</span>
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-2.5 rounded-sm bg-indigo-400"></i>Đang chọn</span>
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-2.5 rounded-sm border border-dashed border-slate-600"></i>Ở dự án</span>
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-2.5 rounded-sm border border-rose-500 bg-rose-500/20"></i>Hỏng / bảo hành / thất lạc</span>
      </div>

      {lots.map((lot) => {
        const firstCard = lot.cards[0];
        const isOpen = !collapsed.has(lot.prefix);
        const availableCount = lot.cards.filter(canBorrow).length;
        const selectedCount = lot.cards.filter((card) => selectedIds.has(card.id)).length;
        const shownCards = hideBorrowed ? lot.cards.filter((card) => isAvailable(card.status)) : lot.cards;
        const isVideo = firstCard.isVideoCard !== false;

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
                aria-expanded={isOpen}
                className="flex items-center gap-2 flex-1 min-w-0 text-left flex-wrap"
              >
                <i className={`fa-solid fa-chevron-down text-[9px] text-slate-500 transition-transform ${isOpen ? '' : '-rotate-90'}`}></i>
                <span className="font-mono font-bold text-[11.5px] text-slate-100">{lot.prefix}</span>
                {firstCard.capacity && (
                  <span className="px-1.5 py-px rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {firstCard.capacity}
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
              {selectedCount > 0 && (
                <span className="px-1.5 py-px rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300">chọn {selectedCount}</span>
              )}
              <span
                className={`px-1.5 rounded-full text-[10px] font-mono font-bold ${
                  availableCount === 0 ? 'bg-amber-400/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                còn {availableCount}/{lot.cards.length}
              </span>
              {onEditStatus && (
                <button
                  type="button"
                  onClick={() => openStatus(lot.prefix)}
                  title="Cập nhật tình trạng thẻ (hư, bảo hành, thất lạc)"
                  aria-label={`Cập nhật tình trạng thẻ lô ${lot.prefix}`}
                  className="w-6 h-6 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 text-[11px]"
                >
                  <i className="fa-solid fa-pen"></i>
                </button>
              )}
            </div>

            {isOpen && (
              <div className="grid gap-1 grid-cols-[repeat(auto-fill,minmax(38px,1fr))]">
                {shownCards.map((card) => {
                  const cardNumber = getTrailingNumber(card.id);
                  const tone = healthTone(card.healthStatus);
                  const isOut = !isAvailable(card.status);
                  const usable = canBorrow(card);
                  const isSelected = selectedIds.has(card.id);
                  const title = tone
                    ? `${card.id}: ${HEALTH_LABELS[card.healthStatus]}${card.note ? ` (${card.note})` : ''}`
                    : isOut
                      ? `${card.id}: đang ở ${getProjectName(card.currentProject)}`
                      : card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      aria-disabled={!usable}
                      draggable={usable}
                      onDragStart={(event) => dragCell(event, card)}
                      onDragEnd={endDrag}
                      onClick={(event) => {
                        if (usable) clickCell(event, card, lot);
                        else if (tone && onEditStatus) openStatus(lot.prefix, card); // thẻ hư/mất: bấm để cập nhật
                      }}
                      onContextMenu={(event) => {
                        if (!onEditStatus) return;
                        event.preventDefault();
                        openStatus(lot.prefix, card);
                      }}
                      title={title}
                      aria-pressed={isSelected}
                      className={`h-7 rounded-md border font-mono text-[11px] font-bold transition-colors ${
                        tone
                          ? `border-rose-500/50 bg-rose-500/15 text-rose-300 cursor-pointer ${card.healthStatus === 'LOST' ? 'line-through' : ''}`
                          : isOut
                            ? 'border-dashed border-slate-700 text-slate-600 cursor-not-allowed'
                            : isSelected
                              ? 'bg-indigo-400 border-indigo-400 text-slate-950 cursor-grab'
                              : 'border-slate-700 bg-slate-950 text-indigo-200 hover:border-indigo-400 cursor-grab'
                      }`}
                    >
                      {cardNumber}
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
