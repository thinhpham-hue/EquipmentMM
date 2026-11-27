import React from 'react';
import { EQUIPMENT_CATEGORIES, FORM_INPUT_CLASS as inputClass } from '../../utils/constants';

// Khung modal dùng chung cho Thêm / Sửa thiết bị
export function EquipmentModalShell({ title, onClose, onSubmit, children, footerLeft, submitLabel, submitDisabled = false }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-white text-base">{title}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-5 space-y-3 overflow-y-auto flex-1">
          {children}

          <div className="pt-3 border-t border-slate-800 flex justify-between items-center">
            {footerLeft}
            <div className="flex gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitDisabled}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {submitLabel}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// Các ô nhập chung: Mã CODE, Danh mục, Tên model, (vùng mở rộng), Ghi chú, Thiết bị con
// `children` được chèn ngay sau Tên Model (VD: ô chọn Tình trạng ở form Sửa)
export function EquipmentFormFields({ form, setForm, idReadOnly = false, children }) {
  const setField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const updateSub = (index, field, value) =>
    setForm((prev) => {
      const updated = [...prev.subDevices];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, subDevices: updated };
    });

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Mã CODE ID *</label>
          <input
            type="text"
            required
            readOnly={idReadOnly}
            value={form.id}
            onChange={(event) => setField('id', event.target.value.toUpperCase())}
            placeholder="MM-CAM-S5-1"
            className={`${inputClass} uppercase read-only:opacity-70`}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Danh Mục *</label>
          <select value={form.category} onChange={(event) => setField('category', event.target.value)} className={inputClass}>
            {EQUIPMENT_CATEGORIES.map((category) => (
              <option key={category.value} value={category.value}>
                {category.value}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">Tên Model *</label>
        <input
          type="text"
          required
          value={form.name}
          onChange={(event) => setField('name', event.target.value)}
          placeholder="Lumix S5..."
          className={inputClass}
        />
      </div>

      {children}

      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">Ghi Chú</label>
        <input
          type="text"
          value={form.note || ''}
          onChange={(event) => setField('note', event.target.value)}
          placeholder="Chi tiết ghi chú..."
          className={inputClass}
        />
      </div>

      <div className="pt-2 border-t border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-bold text-blue-400 uppercase">Thiết Bị Con (Sub-Devices)</label>
          <button
            type="button"
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                subDevices: [...(prev.subDevices || []), { id: '', name: '', healthStatus: 'GOOD' }]
              }))
            }
            className="px-2 py-1 rounded text-xs bg-slate-800 text-blue-400 hover:text-white border border-slate-700"
          >
            + Sub
          </button>
        </div>

        <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
          {(form.subDevices || []).map((sub, index) => (
            <div key={index} className="flex items-center gap-2 bg-slate-950 p-1.5 rounded border border-slate-800">
              <input
                type="text"
                placeholder="Mã Sub ID"
                required
                value={sub.id || ''}
                onChange={(event) => updateSub(index, 'id', event.target.value.toUpperCase())}
                className="w-1/3 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-white uppercase"
              />
              <input
                type="text"
                placeholder="Tên Sub"
                required
                value={sub.name || ''}
                onChange={(event) => updateSub(index, 'name', event.target.value)}
                className="flex-1 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-white"
              />
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({ ...prev, subDevices: prev.subDevices.filter((_, subIndex) => subIndex !== index) }))
                }
                className="text-rose-400 p-1 hover:text-rose-300"
              >
                <i className="fa-solid fa-xmark text-xs"></i>
              </button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
