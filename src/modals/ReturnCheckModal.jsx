import React, { useState } from 'react';
import { flattenProjectItems, getGroupPrefix, getTrailingNumber, numberRanges, rangeText, parseCardNumbers } from '../utils/Helpers';
import { HEALTH_LABELS } from '../utils/constants';

const PROBLEMS = ['DAMAGED', 'INCOMPLETE', 'MAINTENANCE'];

// Nhận trả: kiểm tra từng món đang mượn. Mặc định OK; món có vấn đề cần chọn loại lỗi + mô tả.
// Thẻ nhớ được gom theo lô, báo lỗi bằng số thẻ.
export default function ReturnCheckModal({ project, equipmentList, onClose, onConfirm, showToast }) {
  const [rows, setRows] = useState(() => {
    const borrowed = flattenProjectItems(project.items).filter((i) => i.status === 'BORROWED');
    const eqName = new Map(equipmentList.map((e) => [e.id, e.name]));
    const eqRows = borrowed
      .filter((i) => i.itemType !== 'SD_CARD')
      .map((i) => ({ key: i.id, kind: 'eq', ids: [i.id], label: eqName.get(i.id) || i.name, code: i.id, ok: true, reason: 'DAMAGED', note: '' }));
    const lots = {};
    borrowed.filter((i) => i.itemType === 'SD_CARD').forEach((c) => (lots[getGroupPrefix(c.id)] ||= []).push(c.id));
    const sdRows = Object.entries(lots).map(([prefix, ids]) => ({
      key: prefix,
      kind: 'sd',
      prefix,
      ids,
      label: `${ids.length} thẻ ${prefix}`,
      code: numberRanges(ids.map(getTrailingNumber)).map(rangeText).join(', '),
      ok: true,
      reason: 'DAMAGED',
      note: '',
      badNums: ''
    }));
    return [...eqRows, ...sdRows];
  });
  const [saving, setSaving] = useState(false);

  const update = (i, patch) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const problemCount = rows.filter((r) => !r.ok).length;
  const total = rows.reduce((n, r) => n + r.ids.length, 0);

  const submit = async () => {
    for (const r of rows) {
      if (r.ok) continue;
      if (r.kind === 'sd') {
        const nums = parseCardNumbers(r.badNums);
        const valid = r.ids.filter((id) => nums.has(getTrailingNumber(id)));
        if (!valid.length) return showToast(`Nhập số thẻ bị lỗi trong lô ${r.prefix} (VD: 12, 15-17)`, 'error');
        if (valid.length !== nums.size) return showToast(`Có số thẻ không thuộc dự án này trong lô ${r.prefix}`, 'error');
      }
      if (!r.note.trim()) return showToast(`Nhập mô tả vấn đề cho ${r.label}`, 'error');
    }
    setSaving(true);
    await onConfirm(rows);
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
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
            <button type="button" onClick={() => setRows((prev) => prev.map((r) => ({ ...r, ok: true })))} className="text-xs text-slate-300 hover:text-white">
              Tất cả OK
            </button>
          </div>

          {rows.map((r, i) => (
            <div key={r.key} className={`rounded-xl border p-2.5 space-y-2 ${r.ok ? 'border-slate-800 bg-slate-950/50' : 'border-rose-500/50 bg-rose-500/5'}`}>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[13px] text-slate-100 truncate">{r.label}</div>
                  <div className="font-mono text-[10.5px] text-blue-400 break-all">{r.code}</div>
                </div>
                <div className="inline-flex rounded-lg border border-slate-700 overflow-hidden text-[11.5px] font-bold" role="group">
                  <button
                    type="button"
                    onClick={() => update(i, { ok: true })}
                    aria-pressed={r.ok}
                    className={`px-2.5 py-1 ${r.ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-950 text-slate-400'}`}
                  >
                    ✓ OK
                  </button>
                  <button
                    type="button"
                    onClick={() => update(i, { ok: false })}
                    aria-pressed={!r.ok}
                    className={`px-2.5 py-1 ${!r.ok ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-950 text-slate-400'}`}
                  >
                    ⚠ Có vấn đề
                  </button>
                </div>
              </div>

              {!r.ok && (
                <div className="flex gap-2 flex-wrap">
                  <select
                    value={r.reason}
                    onChange={(e) => update(i, { reason: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                    aria-label="Loại vấn đề"
                  >
                    {PROBLEMS.map((h) => (
                      <option key={h} value={h}>
                        {HEALTH_LABELS[h]}
                      </option>
                    ))}
                  </select>
                  {r.kind === 'sd' && (
                    <input
                      value={r.badNums}
                      onChange={(e) => update(i, { badNums: e.target.value })}
                      placeholder="Số thẻ lỗi, VD: 12, 15-17"
                      className="w-44 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  )}
                  <input
                    value={r.note}
                    onChange={(e) => update(i, { note: e.target.value })}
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
