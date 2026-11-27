import React, { useState } from 'react';
import { isAvailable, parseSubDevices, canBorrow } from '../../utils/Helpers';
import { HEALTH_LABELS, healthTone, categoryLabel } from '../../utils/constants';
import { startDrag, endDrag } from '../../utils/dragState';
import { parsePhotos, photoUrl } from '../../utils/photos';
import PhotoViewer from '../PhotoViewer';

const TONE_ROW = {
  bad: 'border-rose-500/60 bg-rose-500/10 shadow-[inset_3px_0_0_#f43f5e]',
  warn: 'border-amber-400/60 bg-amber-400/10 shadow-[inset_3px_0_0_#fbbf24]'
};
const TONE_CHIP = {
  bad: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  warn: 'bg-amber-400/20 text-amber-300 border-amber-400/30'
};

// Danh sách thiết bị trong cột Kho, gom theo danh mục.
// Chọn nhiều: tick ô vuông hoặc Ctrl + click. Thêm vào dự án: nút +, nút ở chân cột, hoặc kéo thả.
export default function EquipmentList({
  items,
  equipmentList,
  hideBorrowed,
  selectedIds,
  setSelectedIds,
  onAdd,
  onEdit,
  getProjectName,
  addTitle
}) {
  const [collapsed, setCollapsed] = useState(new Set());
  const [expandedSubDevices, setExpandedSubDevices] = useState(new Set());
  const [viewing, setViewing] = useState(null); // máy đang xem ảnh lớn

  const toggleIn = (setter, id) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleDragStart = (event, item) => {
    const ids =
      selectedIds.has(item.id) && selectedIds.size > 1
        ? equipmentList.filter((equipment) => selectedIds.has(equipment.id)).map((equipment) => equipment.id)
        : [item.id];
    startDrag(event, 'in', { type: 'EQUIPMENT_TO_PROJECT', itemIds: ids }, ids.length > 1 ? `${ids.length} thiết bị → dự án` : null);
  };

  // Danh sách đã sắp xếp theo danh mục nên các máy cùng danh mục nằm liền nhau
  const groups = [];
  items.forEach((item) => {
    const key = item.category || 'Khác';
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  });

  if (groups.length === 0) {
    return (
      <div className="text-center py-10 text-slate-500 text-xs">
        <i className="fa-solid fa-box-open text-2xl mb-2 block"></i>Không tìm thấy thiết bị
      </div>
    );
  }

  const renderRow = (item) => {
    const usable = canBorrow(item);
    const borrowed = !isAvailable(item.status);
    const tone = healthTone(item.healthStatus);
    const selected = selectedIds.has(item.id);
    const subDevices = parseSubDevices(item.subDevices);
    const photos = parsePhotos(item.photos);
    const isSubListOpen = expandedSubDevices.has(item.id);
    const reason = borrowed
      ? `Đang ở dự án ${getProjectName(item.currentProject)}`
      : tone
        ? `Không cho mượn: ${HEALTH_LABELS[item.healthStatus]}`
        : addTitle;

    return (
      <div
        key={item.id}
        draggable={usable}
        onDragStart={(event) => handleDragStart(event, item)}
        onDragEnd={endDrag}
        onClick={(event) => {
          if ((event.ctrlKey || event.metaKey) && usable) toggleIn(setSelectedIds, item.id);
        }}
        className={`rounded-xl border px-2.5 py-2 select-none transition-all ${
          tone ? TONE_ROW[tone] : 'border-slate-800 bg-slate-900 hover:border-slate-700'
        } ${borrowed && !tone ? 'opacity-55' : ''} ${selected ? 'ring-2 ring-blue-500 !bg-blue-950/40' : ''} ${
          usable ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={!usable}
            onClick={() => toggleIn(setSelectedIds, item.id)}
            aria-pressed={selected}
            aria-label={`Chọn ${item.name}`}
            className={`w-4 h-4 rounded-[5px] border flex-shrink-0 flex items-center justify-center text-[9px] text-white ${
              selected ? 'bg-blue-600 border-blue-600' : 'border-slate-600'
            } disabled:opacity-30 disabled:cursor-not-allowed`}
          >
            {selected && <i className="fa-solid fa-check"></i>}
          </button>

          {photos.length > 0 && (
            <button
              type="button"
              draggable={false}
              onClick={() => setViewing(item)}
              title={`Xem ${photos.length} ảnh`}
              aria-label={`Xem ảnh ${item.name}`}
              className="relative w-10 h-10 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 flex-shrink-0 hover:border-blue-500"
            >
              <img
                src={photoUrl(photos[0].thumb || photos[0].path)}
                alt=""
                loading="lazy"
                draggable={false}
                className="w-full h-full object-cover"
              />
              {photos.length > 1 && (
                <span className="absolute bottom-0 right-0 px-1 rounded-tl text-[9px] font-bold bg-slate-950/85 text-white">
                  {photos.length}
                </span>
              )}
            </button>
          )}

          <div className="min-w-0 flex-1">
            <div className="font-bold text-slate-100 text-[13px] truncate">{item.name}</div>
            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
              <span className="font-mono text-[10.5px] text-blue-400 font-semibold">{item.id}</span>
              {item.legacyId && (
                <span className="font-mono text-[10px] text-slate-500" title="Mã cũ trên nhãn">
                  cũ: {item.legacyId}
                </span>
              )}
              {tone && (
                <span className={`px-1.5 py-px rounded text-[10px] font-bold border ${TONE_CHIP[tone]}`}>
                  {HEALTH_LABELS[item.healthStatus]}
                </span>
              )}
              {borrowed && (
                <span className="px-1.5 py-px rounded text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                  Ở: {getProjectName(item.currentProject)}
                </span>
              )}
              {subDevices.length > 0 && (
                <button
                  type="button"
                  onClick={() => toggleIn(setExpandedSubDevices, item.id)}
                  className="px-1.5 py-px rounded text-[10px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30 hover:bg-blue-500/25"
                  title={isSubListOpen ? 'Thu gọn phụ kiện' : 'Xem phụ kiện kèm theo'}
                >
                  {subDevices.length} phụ kiện <i className={`fa-solid ${isSubListOpen ? 'fa-chevron-up' : 'fa-chevron-down'} text-[8px]`}></i>
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onEdit(item)}
            title="Sửa thiết bị"
            aria-label={`Sửa ${item.name}`}
            className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 hover:text-white text-[11px] flex-shrink-0"
          >
            <i className="fa-solid fa-pen"></i>
          </button>
          <button
            type="button"
            disabled={!usable}
            onClick={() => onAdd([item.id])}
            title={reason}
            aria-label={reason}
            className="w-7 h-7 rounded-lg bg-slate-950 border border-slate-700 text-blue-400 font-bold flex-shrink-0 hover:bg-blue-600 hover:text-white hover:border-blue-600 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-slate-950 disabled:hover:text-blue-400 disabled:hover:border-slate-700"
          >
            +
          </button>
        </div>

        {isSubListOpen && (
          <div className="mt-2 pt-2 border-t border-slate-800 space-y-1 pl-6">
            {subDevices.map((sub, subIndex) => (
              <div key={sub.id || subIndex} className="flex items-center justify-between text-xs bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                <span className="text-slate-200 truncate">{sub.name}</span>
                <span className="text-blue-400 font-mono text-[10.5px]">{sub.id}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {groups.map((group) => {
        const isOpen = !collapsed.has(group.key);
        const availableCount = group.items.filter(canBorrow).length;
        const shown = hideBorrowed ? group.items.filter((equipment) => isAvailable(equipment.status)) : group.items;
        return (
          <div key={group.key}>
            <button
              type="button"
              onClick={() => toggleIn(setCollapsed, group.key)}
              aria-expanded={isOpen}
              className="w-full flex items-center gap-2 px-1 py-1.5 text-left"
            >
              <i className={`fa-solid fa-chevron-down text-[9px] text-slate-500 transition-transform ${isOpen ? '' : '-rotate-90'}`}></i>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-200">{categoryLabel(group.key)}</span>
              <span
                className={`px-1.5 rounded-full text-[10px] font-mono font-bold ${
                  availableCount === 0 ? 'bg-amber-400/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'
                }`}
                title="Sẵn sàng cho mượn / tổng"
              >
                {availableCount}/{group.items.length}
              </span>
            </button>
            {isOpen && (
              <div className="space-y-1.5">
                {shown.length ? shown.map(renderRow) : <div className="text-[11px] text-slate-500 px-1">Tất cả đang ở dự án.</div>}
              </div>
            )}
          </div>
        );
      })}

      {viewing && (
        <PhotoViewer
          photos={parsePhotos(viewing.photos)}
          title={viewing.name}
          subtitle={viewing.id}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
