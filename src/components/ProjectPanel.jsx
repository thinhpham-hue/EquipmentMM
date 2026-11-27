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

// Gom thẻ nhớ theo lô (tiền tố mã) và chia thành các dải số liên tiếp
const groupSdByLot = (cards) => {
  const lots = {};
  cards.forEach((c) => (lots[getGroupPrefix(c.id)] ||= []).push(c));
  return Object.entries(lots)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([prefix, list]) => {
      const byNum = new Map(list.map((c) => [getTrailingNumber(c.id), c.id]));
      const ranges = numberRanges([...byNum.keys()]).map((r) => ({
        label: rangeText(r),
        ids: [...byNum.entries()].filter(([n]) => n >= r[0] && n <= r[1]).map(([, id]) => id)
      }));
      const cards = [...byNum.entries()].sort((a, b) => a[0] - b[0]).map(([num, id]) => ({ num, id }));
      return { prefix, ids: list.map((c) => c.id), ranges, cards };
    });
};

// Cột DỰ ÁN: chọn dự án, xem món đang mượn (gom theo danh mục / lô thẻ), nhận trả.
export default function ProjectPanel({
  className = '',
  projectList,
  yearsList,
  activeProject,
  equipmentList,
  onPick,
  onAddYear,
  onDropFromInventory,
  onUnassign,
  setModalType
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dropActive, setDropActive] = useState(false);

  // Kéo xong (thả ở đâu hoặc hủy) -> tắt viền sáng của vùng thả
  useEffect(() => {
    const off = () => setDropActive(false);
    document.addEventListener('dragend', off);
    document.addEventListener('drop', off);
    return () => {
      document.removeEventListener('dragend', off);
      document.removeEventListener('drop', off);
    };
  }, []);
  const [openLots, setOpenLots] = useState(new Set());
  const [sdSel, setSdSel] = useState(new Set());
  const anchorRef = useRef(null);
  const menuRef = useRef(null);

  // Đổi dự án -> bỏ chọn thẻ
  useEffect(() => {
    setSdSel(new Set());
    anchorRef.current = null;
  }, [activeProject?.id]);

  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const items = flattenProjectItems(activeProject?.items);
  const borrowed = items.filter((i) => i.status === 'BORROWED');
  const returned = items.filter((i) => i.status === 'RETURNED');
  const borrowedEq = borrowed.filter((i) => i.itemType !== 'SD_CARD');
  const borrowedSd = borrowed.filter((i) => i.itemType === 'SD_CARD');

  const eqInfo = new Map(equipmentList.map((e) => [e.id, e]));
  const eqGroups = {};
  borrowedEq.forEach((i) => {
    const cat = eqInfo.get(i.id)?.category || 'Khác';
    (eqGroups[cat] ||= []).push(i);
  });
  const eqGroupKeys = Object.keys(eqGroups).sort((a, b) => getCategoryOrder(a) - getCategoryOrder(b));
  const sdLots = groupSdByLot(borrowedSd);
  // Chỉ giữ lựa chọn của những thẻ vẫn còn đang mượn
  const borrowedSdIds = new Set(borrowedSd.map((c) => c.id));
  const selected = new Set([...sdSel].filter((id) => borrowedSdIds.has(id)));

  const toggleLot = (prefix) =>
    setOpenLots((prev) => {
      const next = new Set(prev);
      if (next.has(prefix)) next.delete(prefix);
      else next.add(prefix);
      return next;
    });

  const clickCard = (e, card, lot) => {
    const anchor = anchorRef.current && lot.cards.find((c) => c.id === anchorRef.current);
    const next = new Set(selected);
    if (e.shiftKey && anchor) {
      const [lo, hi] = [anchor.num, card.num].sort((a, b) => a - b);
      lot.cards.filter((c) => c.num >= lo && c.num <= hi).forEach((c) => next.add(c.id));
    } else if (next.has(card.id)) next.delete(card.id);
    else next.add(card.id);
    setSdSel(next);
    anchorRef.current = card.id;
  };

  // Kéo 1 ô đang chọn = kéo mọi thẻ đang chọn về kho; ô chưa chọn = chỉ thẻ đó
  const dragCard = (e, card) => {
    const ids =
      selected.has(card.id) && selected.size > 1 ? borrowedSd.filter((c) => selected.has(c.id)).map((c) => c.id) : [card.id];
    dragBack(e, ids);
  };

  const dragBack = (e, ids) => {
    e.stopPropagation();
    startDrag(e, 'out', { type: 'PROJECT_TO_POOL', itemIds: ids }, ids.length > 1 ? `${ids.length} món → về kho` : null);
  };

  const removeBtn = (ids, label) => (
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

  const toolBtn = 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 border border-slate-700 text-slate-200 hover:text-white';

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
            onPick={onPick}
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
              {borrowedEq.length > 0 && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-800 text-slate-300">{borrowedEq.length} thiết bị</span>
              )}
              {borrowedSd.length > 0 && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-500/20 text-indigo-300">{borrowedSd.length} thẻ nhớ</span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setModalType('PROJECT_EDIT')} className={toolBtn}>
                Sửa
              </button>
              <button type="button" onClick={() => setModalType('PRINT')} className={toolBtn}>
                In phiếu
              </button>
              <button
                type="button"
                disabled={!borrowed.length}
                onClick={() => setModalType('RETURN_CHECK')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-emerald-950 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Nhận trả…
              </button>
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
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
          onDragOver={(e) => {
            if (dragState.kind !== 'in') return;
            e.preventDefault();
            setDropActive(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setDropActive(false);
          }}
          onDrop={(e) => {
            setDropActive(false);
            if (dragState.kind !== 'in') return;
            onDropFromInventory(e);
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
              {eqGroupKeys.map((cat) => (
                <div key={cat} className="space-y-1.5">
                  <div className="flex items-center gap-2 px-1 pt-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{categoryLabel(cat)}</span>
                    <span className="px-1.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300">{eqGroups[cat].length}</span>
                  </div>
                  {eqGroups[cat].map((i) => (
                    <div
                      key={i.id}
                      draggable
                      onDragStart={(e) => dragBack(e, [i.id])}
                      onDragEnd={endDrag}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl border border-slate-800 bg-slate-950/60 cursor-grab active:cursor-grabbing"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[13px] text-slate-100 truncate">{eqInfo.get(i.id)?.name || i.name}</div>
                        <div className="font-mono text-[10.5px] text-blue-400">
                          {i.id}
                          {(eqInfo.get(i.id)?.legacyId || i.legacyId) && (
                            <span className="text-slate-500 ml-1.5">cũ: {eqInfo.get(i.id)?.legacyId || i.legacyId}</span>
                          )}
                        </div>
                      </div>
                      {removeBtn([i.id], i.name)}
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
                    const open = openLots.has(lot.prefix);
                    const lotSel = lot.cards.filter((c) => selected.has(c.id));
                    return (
                      <div
                        key={lot.prefix}
                        draggable
                        onDragStart={(e) => dragBack(e, lot.ids)}
                        onDragEnd={endDrag}
                        className="px-2.5 py-2 rounded-xl border border-slate-800 bg-slate-950/60 cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => toggleLot(lot.prefix)}
                              aria-expanded={open}
                              title={open ? 'Thu gọn' : 'Xem từng số thẻ'}
                              className="flex items-center gap-1.5 text-left flex-wrap"
                            >
                              <i className={`fa-solid fa-chevron-down text-[9px] text-slate-500 transition-transform ${open ? '' : '-rotate-90'}`}></i>
                              <span className="font-mono font-bold text-[11.5px] text-slate-100">{lot.prefix}</span>
                              <span className="px-1.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300">{lot.ids.length} thẻ</span>
                              {lotSel.length > 0 && (
                                <span className="px-1.5 rounded text-[10px] font-bold bg-indigo-400 text-slate-950">chọn {lotSel.length}</span>
                              )}
                            </button>
                            {!open && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {lot.ranges.map((r) => (
                                  <span
                                    key={r.ids[0]}
                                    draggable
                                    onDragStart={(e) => dragBack(e, r.ids)}
                                    onDragEnd={endDrag}
                                    title={`Kéo về cột Kho để gỡ ${r.ids.length} thẻ này`}
                                    className="px-2 py-0.5 rounded-md border border-indigo-500/35 bg-indigo-500/15 text-indigo-200 font-mono text-[10.5px] font-bold cursor-grab"
                                  >
                                    {r.label}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          {removeBtn(lot.ids, `cả lô ${lot.prefix}`)}
                        </div>

                        {open && (
                          <div className="mt-2 space-y-2">
                            <div className="grid gap-1 grid-cols-[repeat(auto-fill,minmax(38px,1fr))]">
                              {lot.cards.map((c) => {
                                const on = selected.has(c.id);
                                return (
                                  <button
                                    key={c.id}
                                    type="button"
                                    draggable
                                    onDragStart={(e) => dragCard(e, c)}
                                    onDragEnd={endDrag}
                                    onClick={(e) => clickCard(e, c, lot)}
                                    aria-pressed={on}
                                    title={c.id}
                                    className={`h-7 rounded-md border font-mono text-[11px] font-bold cursor-grab transition-colors ${
                                      on
                                        ? 'bg-indigo-400 border-indigo-400 text-slate-950'
                                        : 'border-slate-700 bg-slate-900 text-indigo-200 hover:border-indigo-400'
                                    }`}
                                  >
                                    {c.num}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                              {lotSel.length > 0 ? (
                                <>
                                  <strong className="text-slate-200">Đã chọn {lotSel.length} thẻ</strong>
                                  <button
                                    type="button"
                                    onClick={() => setSdSel(new Set())}
                                    className="text-slate-400 hover:text-white hover:underline"
                                  >
                                    Bỏ chọn
                                  </button>
                                  <span className="flex-1"></span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUnassign(lotSel.map((c) => c.id));
                                      setSdSel(new Set());
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15 font-bold"
                                  >
                                    Gỡ {lotSel.length} thẻ khỏi dự án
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
                  .filter((i) => i.itemType !== 'SD_CARD')
                  .map((i, idx) => {
                    const tone = healthTone(i.returnHealth);
                    return (
                      <div
                        key={`${i.id}-${idx}`}
                        className={`px-2.5 py-1.5 rounded-lg border ${tone ? RETURN_TONE_ROW[tone] : 'border-slate-800/70'}`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`text-xs truncate flex-1 ${tone ? 'text-slate-100' : 'text-slate-400'}`}>
                            {eqInfo.get(i.id)?.name || i.name}
                          </span>
                          <span className="font-mono text-[10.5px] text-slate-500">{i.id}</span>
                          {returnChip(i)}
                        </div>
                        {i.returnNote && <div className="text-[11px] text-slate-400 mt-0.5">{i.returnNote}</div>}
                      </div>
                    );
                  })}
                {groupSdByLot(returned.filter((i) => i.itemType === 'SD_CARD')).map((lot) => {
                  const bad = returned.filter(
                    (i) => i.itemType === 'SD_CARD' && i.returnHealth && getGroupPrefix(i.id) === lot.prefix
                  );
                  return (
                    <div
                      key={lot.prefix}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs ${bad.length ? RETURN_TONE_ROW.bad : 'border-slate-800/70'}`}
                    >
                      <div>
                        <span className="font-mono text-slate-300">{lot.prefix}</span>
                        <span className="text-slate-500">
                          {' '}
                          · {lot.ids.length} thẻ: {lot.ranges.map((r) => r.label).join(', ')}
                        </span>
                      </div>
                      {bad.map((c) => (
                        <div key={c.id} className="flex items-start gap-2 mt-1">
                          <span className={`px-1.5 py-px rounded text-[10px] font-bold border whitespace-nowrap ${RETURN_TONE_CHIP[healthTone(c.returnHealth)]}`}>
                            Thẻ {getTrailingNumber(c.id)} · {HEALTH_LABELS[c.returnHealth] || c.returnHealth}
                          </span>
                          {c.returnNote && <span className="text-[11px] text-slate-400">{c.returnNote}</span>}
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
