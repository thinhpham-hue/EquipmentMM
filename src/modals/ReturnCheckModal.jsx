import React, { useState } from 'react';
import { flattenProjectItems, getGroupPrefix, getTrailingNumber, numberRanges, rangeText, parseCardNumbers } from '../utils/Helpers';
import { HEALTH_LABELS } from '../utils/constants';

const PROBLEMS = ['DAMAGED', 'INCOMPLETE', 'MAINTENANCE', 'LOST'];

// Nhận trả: kiểm tra từng món đang mượn. Mặc định OK; món có vấn đề cần chọn loại lỗi + mô tả.
// Thẻ nhớ được gom theo lô, báo lỗi bằng số thẻ.
export default function ReturnCheckModal({ project, equipmentList, onClose, onConfirm, showToast }) {
  const [rows, setRows] = useState(() => {
    const borrowed = flattenProjectItems(project.items).filter((item) => item.status === 'BORROWED');
    const equipmentNameById = new Map(equipmentList.map((equipment) => [equipment.id, equipment.name]));
    const equipmentRows = borrowed
      .filter((item) => item.itemType !== 'SD_CARD')
      .map((item) => ({ key: item.id, kind: 'equipment', ids: [item.id], label: equipmentNameById.get(item.id) || item.name, code: item.id, isGood: true, reason: 'DAMAGED', note: '' }));
    const lots = {};
    borrowed.filter((item) => item.itemType === 'SD_CARD').forEach((card) => (lots[getGroupPrefix(card.id)] ||= []).push(card.id));
    const sdCardRows = Object.entries(lots).map(([prefix, ids]) => ({
      key: prefix,
      kind: 'sdCard',
      prefix,
      ids,
      label: `${ids.length} thẻ ${prefix}`,
      code: numberRanges(ids.map(getTrailingNumber)).map(rangeText).join(', '),
      isGood: true,
      reason: 'DAMAGED',
      note: '',
      badCardNumbers: ''
    }));
    return [...equipmentRows, ...sdCardRows];
  });
  const [saving, setSaving] = useState(false);

  const update = (rowIndex, patch) => setRows((prev) => prev.map((row, index) => (index === rowIndex ? { ...row, ...patch } : row)));
  const problemCount = rows.filter((row) => !row.isGood).length;
  const total = rows.reduce((count, row) => count + row.ids.length, 0);

  const submit = async () => {
    for (const row of rows) {
      if (row.isGood) continue;
      if (row.kind === 'sdCard') {
        const cardNumbers = parseCardNumbers(row.badCardNumbers);
        const validIds = row.ids.filter((id) => cardNumbers.has(getTrailingNumber(id)));
        if (!validIds.length) return showToast(`Nhập số thẻ bị lỗi trong lô ${row.prefix} (VD: 12, 15-17)`, 'error');
        if (validIds.length !== cardNumbers.size) return showToast(`Có số thẻ không thuộc dự án này trong lô ${row.prefix}`, 'error');
      }
      if (!row.note.trim()) return showToast(`Nhập mô tả vấn đề cho ${row.label}`, 'error');
    }
    setSaving(true);
    await onConfirm(rows);
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-slate-800 flex items-center gap-3">
          <h3 className="font-bold text-white text-base flex-1">Nhận trả · {project.name}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1" aria-label="Đóng">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-400">Kiểm tra từng món. Mặc định là OK, chỉ cần đổi những món có vấn đề.</p>
            <button type="button" onClick={() => setRows((prev) => prev.map((row) => ({ ...row, isGood: true })))} className="text-xs text-slate-300 hover:text-white">
              Tất cả OK
            </button>
          </div>

          {rows.map((row, index) => (
            <div key={row.key} className={`rounded-xl border p-2.5 space-y-2 ${row.isGood ? 'border-slate-800 bg-slate-950/50' : 'border-rose-500/50 bg-rose-500/5'}`}>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[13px] text-slate-100 truncate">{row.label}</div>
                  <div className="font-mono text-[10.5px] text-blue-400 break-all">{row.code}</div>
                </div>
                <div className="inline-flex rounded-lg border border-slate-700 overflow-hidden text-[11.5px] font-bold" role="group">
                  <button
                    type="button"
                    onClick={() => update(index, { isGood: true })}
                    aria-pressed={row.isGood}
                    className={`px-2.5 py-1 ${row.isGood ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-950 text-slate-400'}`}
                  >
                    ✓ OK
                  </button>
                  <button
                    type="button"
                    onClick={() => update(index, { isGood: false })}
                    aria-pressed={!row.isGood}
                    className={`px-2.5 py-1 ${!row.isGood ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-950 text-slate-400'}`}
                  >
                    ⚠ Có vấn đề
                  </button>
                </div>
              </div>

              {!row.isGood && (
                <div className="flex gap-2 flex-wrap">
                  <select
                    value={row.reason}
                    onChange={(event) => update(index, { reason: event.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                    aria-label="Loại vấn đề"
                  >
                    {PROBLEMS.map((health) => (
                      <option key={health} value={health}>
                        {HEALTH_LABELS[health]}
                      </option>
                    ))}
                  </select>
                  {row.kind === 'sdCard' && (
                    <input
                      value={row.badCardNumbers}
                      onChange={(event) => update(index, { badCardNumbers: event.target.value })}
                      placeholder="Số thẻ lỗi, VD: 12, 15-17"
                      className="w-44 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  )}
                  <input
                    value={row.note}
                    onChange={(event) => update(index, { note: event.target.value })}
                    placeholder="Mô tả ngắn (bắt buộc)"
                    className="flex-1 min-w-[160px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="p-4 border-t border-slate-800 flex items-center gap-2 flex-wrap">
          <span className="text-[11px] text-slate-400 mr-auto">
            {problemCount ? `${problemCount} dòng có vấn đề sẽ chuyển sang trang Hư hỏng` : 'Tất cả món về kho ở trạng thái tốt'}
          </span>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs text-slate-400 hover:bg-slate-800">
            Hủy
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={submit}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-emerald-950 disabled:opacity-50"
          >
            {saving ? 'Đang lưu…' : `Xác nhận nhận ${total} món`}
          </button>
        </div>
      </div>
    </div>
  );
}
