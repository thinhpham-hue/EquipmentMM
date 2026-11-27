import React, { useEffect, useMemo, useState } from 'react';
import { isAvailable, numberRanges, rangeText, getGroupPrefix, getTrailingNumber } from '../../utils/Helpers';
import { EQUIPMENT_CATEGORIES } from '../../utils/constants';
import { dragState } from '../../utils/dragState';
import EquipmentList from './EquipmentList';
import SdGrid from './SdGrid';

// Tóm tắt thẻ đang chọn: "128GB-V30: 25, 28, 35 ➔ 39 · 32GB-AUDIO: 5"
const summarizeCards = (cards) => {
  const byPrefix = {};
  cards.forEach((c) => (byPrefix[getGroupPrefix(c.id)] ||= []).push(getTrailingNumber(c.id)));
  return Object.entries(byPrefix)
    .map(([prefix, nums]) => `${prefix.replace(/^MM-SD-/, '')}: ${numberRanges(nums).map(rangeText).join(', ')}`)
    .join(' · ');
};

// Cột KHO: tab Thiết bị / Thẻ nhớ. Là vùng thả khi kéo món từ dự án về kho.
export default function InventoryPanel({
  className = '',
  equipmentList,
  sdCardList,
  selectedEquipmentIds,
  setSelectedEquipmentIds,
  selectedSdIds,
  setSelectedSdIds,
  activeProject,
  onBorrow,
  onDropFromProject,
  onEditEquipment,
  getProjectName
}) {
  const [tab, setTab] = useState('eq');
  const [eqSearch, setEqSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [sdSearch, setSdSearch] = useState('');
  const [hideOut, setHideOut] = useState(false);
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

  const filteredEquipment = useMemo(() => {
    const term = eqSearch.trim().toLowerCase();
    return equipmentList.filter(
      (i) =>
        (category === 'ALL' || i.category === category) &&
        (!term ||
          i.name?.toLowerCase().includes(term) ||
          i.id.toLowerCase().includes(term) ||
          // tìm được theo mã cũ đang dán trên nhãn
          i.legacyId?.toLowerCase().includes(term))
    );
  }, [equipmentList, eqSearch, category]);

  const filteredCards = useMemo(() => {
    const term = sdSearch.trim().toLowerCase();
    return term ? sdCardList.filter((c) => c.id.toLowerCase().includes(term) || c.note?.toLowerCase().includes(term)) : sdCardList;
  }, [sdCardList, sdSearch]);

  const outCount =
    tab === 'eq' ? equipmentList.filter((i) => !isAvailable(i.status)).length : sdCardList.filter((c) => !isAvailable(c.status)).length;

  const projectName = activeProject?.name || 'dự án';
  const selectedCards = sdCardList.filter((c) => selectedSdIds.has(c.id));

  const footer =
    tab === 'eq' ? (
      selectedEquipmentIds.size > 0 ? (
        <>
          <strong className="text-slate-100">Đã chọn {selectedEquipmentIds.size}</strong>
          <button type="button" onClick={() => setSelectedEquipmentIds(new Set())} className="text-slate-400 hover:text-white underline-offset-2 hover:underline">
            Bỏ chọn
          </button>
          <span className="flex-1"></span>
          <button
            type="button"
            disabled={!activeProject}
            onClick={() => onBorrow([...selectedEquipmentIds], [])}
            className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg font-bold disabled:opacity-40"
          >
            Thêm {selectedEquipmentIds.size} món vào {projectName} →
          </button>
        </>
      ) : (
        <span>
          Tick ô vuông (hoặc <kbd className="font-mono border border-slate-700 rounded px-1">Ctrl</kbd> + click) để chọn nhiều, rồi kéo sang dự án hoặc bấm nút.
        </span>
      )
    ) : selectedCards.length > 0 ? (
      <>
        <span className="min-w-0 flex-1">
          <strong className="text-slate-100">Đã chọn {selectedCards.length} thẻ</strong>
          <span className="block font-mono text-[10.5px] text-slate-400 truncate" title={summarizeCards(selectedCards)}>
            {summarizeCards(selectedCards)}
          </span>
        </span>
        <button type="button" onClick={() => setSelectedSdIds(new Set())} className="text-slate-400 hover:text-white hover:underline">
          Bỏ chọn
        </button>
        <button
          type="button"
          disabled={!activeProject}
          onClick={() => onBorrow([], selectedCards.map((c) => c.id))}
          className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-bold disabled:opacity-40"
        >
          Thêm {selectedCards.length} thẻ vào {projectName} →
        </button>
      </>
    ) : (
      <span>
        Bấm từng số để chọn lẻ, <kbd className="font-mono border border-slate-700 rounded px-1">Shift</kbd> + bấm để chọn cả đoạn, rồi kéo sang dự án hoặc bấm nút.
      </span>
    );

  return (
    <section
      aria-label="Kho"
      onDragOver={(e) => {
        if (dragState.kind !== 'out') return;
        e.preventDefault();
        setDropActive(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDropActive(false);
      }}
      onDrop={(e) => {
        setDropActive(false);
        if (dragState.kind !== 'out') return;
        onDropFromProject(e);
      }}
      className={`bg-slate-900 border rounded-2xl flex flex-col min-h-0 min-w-0 overflow-hidden transition-all ${
        dropActive ? 'border-emerald-500 ring-2 ring-emerald-500/40' : 'border-slate-800'
      } ${className}`}
    >
      <div className="p-3 border-b border-slate-800 space-y-2.5 flex-shrink-0">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">Kho</h2>
          <span className="text-[11px] text-slate-500">
            {outCount} {tab === 'eq' ? 'thiết bị' : 'thẻ'} đang ở dự án
          </span>
        </div>

        <div className="flex gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800" role="tablist">
          {[
            ['eq', `Thiết bị · ${equipmentList.length}`],
            ['sd', `Thẻ nhớ · ${sdCardList.length}`]
          ].map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                tab === key ? 'bg-slate-800 text-white shadow-inner' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {tab === 'eq' ? (
            <>
              <input
                value={eqSearch}
                onChange={(e) => setEqSearch(e.target.value)}
                placeholder="Tìm tên, mã thiết bị…"
                className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-blue-500"
              >
                <option value="ALL">Mọi danh mục</option>
                {EQUIPMENT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <input
              value={sdSearch}
              onChange={(e) => setSdSearch(e.target.value)}
              placeholder="Tìm mã thẻ, ghi chú…"
              className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
            />
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none w-fit">
          <input type="checkbox" checked={hideOut} onChange={(e) => setHideOut(e.target.checked)} className="accent-blue-600" />
          Ẩn món đang ở dự án khác
        </label>
      </div>

      <div className="flex-1 overflow-y-auto p-3 min-h-0">
        {tab === 'eq' ? (
          <EquipmentList
            items={filteredEquipment}
            equipmentList={equipmentList}
            hideOut={hideOut}
            selectedIds={selectedEquipmentIds}
            setSelectedIds={setSelectedEquipmentIds}
            onAdd={(ids) => onBorrow(ids, [])}
            onEdit={onEditEquipment}
            getProjectName={getProjectName}
            addTitle={activeProject ? `Thêm vào ${activeProject.name}` : 'Chọn dự án trước'}
          />
        ) : (
          <SdGrid
            cards={filteredCards}
            hideOut={hideOut}
            selectedIds={selectedSdIds}
            setSelectedIds={setSelectedSdIds}
            getProjectName={getProjectName}
          />
        )}
      </div>

      <div className="border-t border-slate-800 px-3 py-2 min-h-[46px] flex items-center gap-2 text-[11px] text-slate-500 flex-shrink-0">
        {dropActive ? <span className="text-emerald-400 font-bold">Thả vào đây để gỡ khỏi dự án, món trở lại kho</span> : footer}
      </div>
    </section>
  );
}
