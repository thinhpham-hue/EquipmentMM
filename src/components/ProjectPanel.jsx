import React, { useEffect, useRef, useState } from 'react';
import { flattenProjectItems, getGroupPrefix, getTrailingNumber, numberRanges, rangeText } from '../utils/Helpers';
import { categoryLabel, getCategoryOrder, HEALTH_LABELS, healthTone } from '../utils/constants';

const RETURN_TONE_ROW = {
  bad: 'border-rose-500/40 bg-rose-500/5',
  warn: 'border-amber-400/40 bg-amber-400/5'
};
const RETURN_TONE_CHIP = {
  bad: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  warn: 'bg-amber-400/20 text-amber-300 border-amber-400/30'
};

// Nhãn tình trạng lúc trả của 1 món trong mục "Đã trả về kho". Món trả về tốt thì không hiện nhãn.
const returnChip = (item) => {
  const tone = healthTone(item.returnHealth);
  if (!tone) return null;
  return (
    <span className={`px-1.5 py-px rounded text-[10px] font-bold border whitespace-nowrap ${RETURN_TONE_CHIP[tone]}`}>
      {HEALTH_LABELS[item.returnHealth] || item.returnHealth}
    </span>
  );
};
import { dragState, startDrag, endDrag } from '../utils/dragState';
import ProjectPicker from './project/ProjectPicker';
import { parsePhotos } from '../utils/photos';

// Gom thẻ nhớ theo lô (tiền tố mã) và chia thành các dải số liên tiếp
const groupSdByLot = (cards) => {
  const lots = {};
  cards.forEach((card) => (lots[getGroupPrefix(card.id)] ||= []).push(card));
  return Object.entries(lots)
    .sort(([leftPrefix], [rightPrefix]) => leftPrefix.localeCompare(rightPrefix))
    .map(([prefix, list]) => {
      const idByNumber = new Map(list.map((card) => [getTrailingNumber(card.id), card.id]));
      const ranges = numberRanges([...idByNumber.keys()]).map((range) => ({
        label: rangeText(range),
        ids: [...idByNumber.entries()].filter(([cardNumber]) => cardNumber >= range[0] && cardNumber <= range[1]).map(([, id]) => id)
      }));
      const sortedCards = [...idByNumber.entries()].sort((left, right) => left[0] - right[0]).map(([cardNumber, id]) => ({ number: cardNumber, id }));
      return { prefix, ids: list.map((card) => card.id), ranges, cards: sortedCards };
    });
};

// Cột DỰ ÁN: chọn dự án, xem món đang mượn (gom theo danh mục / lô thẻ), nhận trả.
export default function ProjectPanel({
  className = '',
  projectList,
  yearsList,
  activeProject,
  equipmentList,
  onSelectProject,
  onAddYear,
  onDropFromInventory,
  onUnassign,
  setModalType
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dropActive, setDropActive] = useState(false);

  // Kéo xong (thả ở đâu hoặc hủy) -> tắt viền sáng của vùng thả
  useEffect(() => {
    const clearDropHighlight = () => setDropActive(false);
    document.addEventListener('dragend', clearDropHighlight);
    document.addEventListener('drop', clearDropHighlight);
    return () => {
      document.removeEventListener('dragend', clearDropHighlight);
      document.removeEventListener('drop', clearDropHighlight);
    };
  }, []);
  const [openLots, setOpenLots] = useState(new Set());
  const [selectedSdIds, setSelectedSdIds] = useState(new Set());
  const anchorRef = useRef(null);
  const menuRef = useRef(null);

  // Đổi dự án -> bỏ chọn thẻ
  useEffect(() => {
    setSelectedSdIds(new Set());
    anchorRef.current = null;
  }, [activeProject?.id]);

  useEffect(() => {
    const close = (event) => menuRef.current && !menuRef.current.contains(event.target) && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const items = flattenProjectItems(activeProject?.items);
  const borrowed = items.filter((item) => item.status === 'BORROWED');
  const returned = items.filter((item) => item.status === 'RETURNED');
  const borrowedEquipment = borrowed.filter((item) => item.itemType !== 'SD_CARD');
  const borrowedSd = borrowed.filter((item) => item.itemType === 'SD_CARD');

  const equipmentById = new Map(equipmentList.map((equipment) => [equipment.id, equipment]));
  const equipmentGroups = {};
  borrowedEquipment.forEach((item) => {
    const category = equipmentById.get(item.id)?.category || 'Khác';
    (equipmentGroups[category] ||= []).push(item);
  });
  const equipmentGroupKeys = Object.keys(equipmentGroups).sort((left, right) => getCategoryOrder(left) - getCategoryOrder(right));
  const sdLots = groupSdByLot(borrowedSd);
  // Chỉ giữ lựa chọn của những thẻ vẫn còn đang mượn
  const borrowedSdIds = new Set(borrowedSd.map((card) => card.id));
  const selected = new Set([...selectedSdIds].filter((id) => borrowedSdIds.has(id)));

  const toggleLot = (prefix) =>
    setOpenLots((prev) => {
      const next = new Set(prev);
      if (next.has(prefix)) next.delete(prefix);
      else next.add(prefix);
      return next;
    });

  const clickCard = (event, card, lot) => {
    const anchor = anchorRef.current && lot.cards.find((lotCard) => lotCard.id === anchorRef.current);
    const next = new Set(selected);
    if (event.shiftKey && anchor) {
      const [rangeStart, rangeEnd] = [anchor.number, card.number].sort((left, right) => left - right);
      lot.cards.filter((lotCard) => lotCard.number >= rangeStart && lotCard.number <= rangeEnd).forEach((lotCard) => next.add(lotCard.id));
    } else if (next.has(card.id)) next.delete(card.id);
    else next.add(card.id);
    setSelectedSdIds(next);
    anchorRef.current = card.id;
  };

  // Kéo 1 ô đang chọn = kéo mọi thẻ đang chọn về kho; ô chưa chọn = chỉ thẻ đó
  const dragCard = (event, card) => {
    const ids =
      selected.has(card.id) && selected.size > 1 ? borrowedSd.filter((sdCard) => selected.has(sdCard.id)).map((sdCard) => sdCard.id) : [card.id];
    dragBack(event, ids);
  };

  const dragBack = (event, ids) => {
    event.stopPropagation();
    startDrag(event, 'out', { type: 'PROJECT_TO_POOL', itemIds: ids }, ids.length > 1 ? `${ids.length} món → về kho` : null);
  };

  const removeButton = (ids, label) => (
    <button
      type="button"
      onClick={() => onUnassign(ids)}
      title={`Thêm nhầm? Gỡ ${label} khỏi dự án, món về kho ngay`}
      aria-label={`Gỡ ${label} khỏi dự án`}
      className="w-7 h-7 rounded-lg bg-slate-950 border border-slate-700 text-slate-500 hover:text-rose-400 hover:border-rose-500/60 text-xs flex-shrink-0"
    >
      <i className="fa-solid fa-xmark"></i>
    </button>
  );

  const toolButtonClass = 'px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap bg-slate-800 border border-slate-700 text-slate-200 hover:text-white';

  return (
    <section
      aria-label="Dự án"
      className={`bg-slate-900 border border-slate-800 rounded-2xl flex flex-col min-h-0 min-w-0 overflow-hidden ${className}`}
    >
      <div className="p-3 border-b border-slate-800 space-y-2.5 flex-shrink-0">
        <div className="flex items-stretch gap-2">
          <ProjectPicker
            projectList={projectList}
            yearsList={yearsList}
            activeProject={activeProject}
            onSelectProject={onSelectProject}
            onAddYear={onAddYear}
          />
          <button
            type="button"
            onClick={() => setModalType('PROJECT')}
            className="bg-blue-600 hover:bg-blue-500 text-white px-3 rounded-xl text-xs font-bold whitespace-nowrap"
          >
            + Dự án mới
          </button>
        </div>

        {activeProject && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex gap-1.5 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                  borrowed.length ? 'bg-amber-400/15 text-amber-300' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {borrowed.length ? `Đang mượn ${borrowed.length} món` : 'Không có món nào đang mượn'}
              </span>
              {borrowedEquipment.length > 0 && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-800 text-slate-300">{borrowedEquipment.length} thiết bị</span>
              )}
              {borrowedSd.length > 0 && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-500/20 text-indigo-300">{borrowedSd.length} thẻ nhớ</span>
              )}
            </div>
            <div className="flex items-center flex-wrap justify-end gap-1.5">
              <button type="button" onClick={() => setModalType('PROJECT_EDIT')} className={toolButtonClass}>
                Sửa
              </button>
              <button
                type="button"
                onClick={() => setModalType('SCAN_LABELS')}
                title="Chụp ảnh đồ đã soạn, app đọc mã trên nhãn và thêm vào show"
                className={toolButtonClass}
              >
                <i className="fa-solid fa-camera mr-1"></i>Quét ảnh
              </button>
              <button
                type="button"
                onClick={() => setModalType('PROJECT_PHOTOS')}
                title="Ảnh soạn đồ của dự án: xem, chụp, tải lên"
                className={toolButtonClass}
              >
                <i className="fa-solid fa-images mr-1"></i>Ảnh
                {parsePhotos(activeProject.photos).length > 0 && (
                  <span className="ml-1 text-blue-300">{parsePhotos(activeProject.photos).length}</span>
                )}
              </button>
              <button type="button" onClick={() => setModalType('PRINT')} className={toolButtonClass}>
                In phiếu
              </button>
              <button
                type="button"
                disabled={!borrowed.length}
                onClick={() => setModalType('RETURN_CHECK')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap bg-emerald-500 hover:bg-emerald-400 text-emerald-950 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Nhận trả…
              </button>
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((wasOpen) => !wasOpen)}
                  title="Thao tác khác"
                  aria-label="Thao tác khác"
                  className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-xs"
                >
                  <i className="fa-solid fa-ellipsis-vertical"></i>
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-1.5 w-40 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl py-1 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setModalType('CONFIRM_DELETE');
                      }}
                      className="w-full text-left px-3 py-2 text-rose-400 hover:bg-rose-950/40 flex items-center gap-2 font-semibold"
                    >
                      <i className="fa-solid fa-trash-can w-4"></i>
                      Xóa dự án
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 min-h-0">
        <div
          onDragOver={(event) => {
            if (dragState.kind !== 'in') return;
            event.preventDefault();
            setDropActive(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDropActive(false);
          }}
          onDrop={(event) => {
            setDropActive(false);
            if (dragState.kind !== 'in') return;
            onDropFromInventory(event);
          }}
          className={`min-h-full rounded-xl border-2 border-dashed p-1 transition-all ${
            dropActive ? 'border-blue-500 bg-blue-500/5' : 'border-transparent'
          }`}
        >
          {!activeProject ? (
            <div className="text-center text-slate-500 text-xs py-16 border border-dashed border-slate-800 rounded-xl">
              <b className="block text-slate-300 text-sm mb-1">Chưa chọn dự án</b>
              Mở danh sách dự án ở trên để chọn, hoặc tạo dự án mới.
            </div>
          ) : borrowed.length === 0 ? (
            <div className="text-center text-slate-500 text-xs py-16 border border-dashed border-slate-800 rounded-xl">
              <b className="block text-slate-300 text-sm mb-1">Dự án chưa mượn món nào</b>
              Kéo thiết bị hoặc thẻ nhớ từ cột Kho sang đây, hoặc bấm nút + trên từng món.
            </div>
          ) : (
            <div className="space-y-1.5">
              {equipmentGroupKeys.map((category) => (
                <div key={category} className="space-y-1.5">
                  <div className="flex items-center gap-2 px-1 pt-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{categoryLabel(category)}</span>
                    <span className="px-1.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300">{equipmentGroups[category].length}</span>
                  </div>
                  {equipmentGroups[category].map((item) => (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={(event) => dragBack(event, [item.id])}
                      onDragEnd={endDrag}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl border border-slate-800 bg-slate-950/60 cursor-grab active:cursor-grabbing"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[13px] text-slate-100 truncate">{equipmentById.get(item.id)?.name || item.name}</div>
                        <div className="font-mono text-[10.5px] text-blue-400">
                          {item.id}
                          {(equipmentById.get(item.id)?.legacyId || item.legacyId) && (
                            <span className="text-slate-500 ml-1.5">cũ: {equipmentById.get(item.id)?.legacyId || item.legacyId}</span>
                          )}
                        </div>
                      </div>
                      {removeButton([item.id], item.name)}
                    </div>
                  ))}
                </div>
              ))}

              {sdLots.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 px-1 pt-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Thẻ nhớ</span>
                    <span className="px-1.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300">{borrowedSd.length}</span>
                  </div>
                  {sdLots.map((lot) => {
                    const isOpen = openLots.has(lot.prefix);
                    const lotSelection = lot.cards.filter((card) => selected.has(card.id));
                    return (
                      <div
                        key={lot.prefix}
                        draggable
                        onDragStart={(event) => dragBack(event, lot.ids)}
                        onDragEnd={endDrag}
                        className="px-2.5 py-2 rounded-xl border border-slate-800 bg-slate-950/60 cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => toggleLot(lot.prefix)}
                              aria-expanded={isOpen}
                              title={isOpen ? 'Thu gọn' : 'Xem từng số thẻ'}
                              className="flex items-center gap-1.5 text-left flex-wrap"
                            >
                              <i className={`fa-solid fa-chevron-down text-[9px] text-slate-500 transition-transform ${isOpen ? '' : '-rotate-90'}`}></i>
                              <span className="font-mono font-bold text-[11.5px] text-slate-100">{lot.prefix}</span>
                              <span className="px-1.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300">{lot.ids.length} thẻ</span>
                              {lotSelection.length > 0 && (
                                <span className="px-1.5 rounded text-[10px] font-bold bg-indigo-400 text-slate-950">chọn {lotSelection.length}</span>
                              )}
                            </button>
                            {!isOpen && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {lot.ranges.map((range) => (
                                  <span
                                    key={range.ids[0]}
                                    draggable
                                    onDragStart={(event) => dragBack(event, range.ids)}
                                    onDragEnd={endDrag}
                                    title={`Kéo về cột Kho để gỡ ${range.ids.length} thẻ này`}
                                    className="px-2 py-0.5 rounded-md border border-indigo-500/35 bg-indigo-500/15 text-indigo-200 font-mono text-[10.5px] font-bold cursor-grab"
                                  >
                                    {range.label}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          {removeButton(lot.ids, `cả lô ${lot.prefix}`)}
                        </div>

                        {isOpen && (
                          <div className="mt-2 space-y-2">
                            <div className="grid gap-1 grid-cols-[repeat(auto-fill,minmax(38px,1fr))]">
                              {lot.cards.map((card) => {
                                const isSelected = selected.has(card.id);
                                return (
                                  <button
                                    key={card.id}
                                    type="button"
                                    draggable
                                    onDragStart={(event) => dragCard(event, card)}
                                    onDragEnd={endDrag}
                                    onClick={(event) => clickCard(event, card, lot)}
                                    aria-pressed={isSelected}
                                    title={card.id}
                                    className={`h-7 rounded-md border font-mono text-[11px] font-bold cursor-grab transition-colors ${
                                      isSelected
                                        ? 'bg-indigo-400 border-indigo-400 text-slate-950'
                                        : 'border-slate-700 bg-slate-900 text-indigo-200 hover:border-indigo-400'
                                    }`}
                                  >
                                    {card.number}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                              {lotSelection.length > 0 ? (
                                <>
                                  <strong className="text-slate-200">Đã chọn {lotSelection.length} thẻ</strong>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedSdIds(new Set())}
                                    className="text-slate-400 hover:text-white hover:underline"
                                  >
                                    Bỏ chọn
                                  </button>
                                  <span className="flex-1"></span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUnassign(lotSelection.map((card) => card.id));
                                      setSelectedSdIds(new Set());
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15 font-bold"
                                  >
                                    Gỡ {lotSelection.length} thẻ khỏi dự án
                                  </button>
                                </>
                              ) : (
                                <span>
                                  Bấm số để chọn, <kbd className="font-mono border border-slate-700 rounded px-1">Shift</kbd> + bấm
                                  để chọn cả đoạn, rồi kéo về cột Kho hoặc bấm Gỡ.
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeProject && returned.length > 0 && (
            <details className="mt-3 group">
              <summary className="cursor-pointer text-xs font-semibold text-slate-400 px-1 py-1.5 list-none flex items-center gap-1.5">
                <i className="fa-solid fa-chevron-right text-[9px] group-open:rotate-90 transition-transform"></i>
                Đã trả về kho ({returned.length})
              </summary>
              <div className="space-y-1 mt-1">
                {returned
                  .filter((item) => item.itemType !== 'SD_CARD')
                  .map((item, index) => {
                    const tone = healthTone(item.returnHealth);
                    return (
                      <div
                        key={`${item.id}-${index}`}
                        className={`px-2.5 py-1.5 rounded-lg border ${tone ? RETURN_TONE_ROW[tone] : 'border-slate-800/70'}`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`text-xs truncate flex-1 ${tone ? 'text-slate-100' : 'text-slate-400'}`}>
                            {equipmentById.get(item.id)?.name || item.name}
                          </span>
                          <span className="font-mono text-[10.5px] text-slate-500">{item.id}</span>
                          {returnChip(item)}
                        </div>
                        {item.returnNote && <div className="text-[11px] text-slate-400 mt-0.5">{item.returnNote}</div>}
                      </div>
                    );
                  })}
                {groupSdByLot(returned.filter((item) => item.itemType === 'SD_CARD')).map((lot) => {
                  const damagedCards = returned.filter(
                    (item) => item.itemType === 'SD_CARD' && item.returnHealth && getGroupPrefix(item.id) === lot.prefix
                  );
                  return (
                    <div
                      key={lot.prefix}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs ${damagedCards.length ? RETURN_TONE_ROW.bad : 'border-slate-800/70'}`}
                    >
                      <div>
                        <span className="font-mono text-slate-300">{lot.prefix}</span>
                        <span className="text-slate-500">
                          {' '}
                          · {lot.ids.length} thẻ: {lot.ranges.map((range) => range.label).join(', ')}
                        </span>
                      </div>
                      {damagedCards.map((card) => (
                        <div key={card.id} className="flex items-start gap-2 mt-1">
                          <span className={`px-1.5 py-px rounded text-[10px] font-bold border whitespace-nowrap ${RETURN_TONE_CHIP[healthTone(card.returnHealth)]}`}>
                            Thẻ {getTrailingNumber(card.id)} · {HEALTH_LABELS[card.returnHealth] || card.returnHealth}
                          </span>
                          {card.returnNote && <span className="text-[11px] text-slate-400">{card.returnNote}</span>}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </details>
          )}
        </div>
      </div>

      <div className="border-t border-slate-800 px-3 py-2 min-h-[46px] flex items-center text-[11px] text-slate-500 flex-shrink-0">
        {dropActive ? (
          <span className="text-blue-400 font-bold">Thả vào đây để thêm vào {activeProject?.name}</span>
        ) : (
          <span>Kéo món từ cột Kho thả vào đây. Thêm nhầm: kéo món (hoặc một dải thẻ) ngược về cột Kho, hoặc bấm ✕.</span>
        )}
      </div>
    </section>
  );
}
