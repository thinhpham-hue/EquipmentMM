import React, { useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { BRANDS, EQUIPMENT_CATEGORIES, FORM_INPUT_CLASS as inputClass, SUB_ROLES, categoryCode, categoryModelHint } from '../utils/constants';
import { nextLocalNumber, padNumber, parseEquipmentId, toCodePart } from '../utils/Helpers';
import { EquipmentModalShell } from './equipment/EquipmentFormParts';

const MAX_QTY = 20;
const labelClass = 'block text-xs font-semibold text-slate-300 mb-1';

// 1 phần của mã trong khung xem trước: chưa nhập thì hiện chữ mờ (VD: HÃNG)
function CodePart({ value, placeholder }) {
  return value ? (
    <span className="text-white">{value}</span>
  ) : (
    <span className="text-slate-600">{placeholder}</span>
  );
}

// Thêm thiết bị mới: không nhập mã tay. Chọn Danh mục + Hãng + Model, app tạo mã
// MM-LOẠI-HÃNG-MODEL-SỐ. Số thứ tự do máy chủ cấp (hàm next_equipment_ids) nên 2 người
// thêm cùng lúc không bị trùng, và số của máy đã xóa không bị cấp lại.
// Tình trạng luôn là GOOD. App chỉ mount component này khi mở modal.
export default function AddEquipmentModal({ onClose, equipmentList, setEquipmentList, showToast }) {
  const [category, setCategory] = useState(EQUIPMENT_CATEGORIES[0].value);
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [qty, setQty] = useState(1);
  // null = chưa sửa tay -> dùng tên tự điền
  const [customName, setCustomName] = useState(null);
  const [subs, setSubs] = useState([]);
  const [saving, setSaving] = useState(false);

  const catCode = categoryCode(category);
  const brandCode = toCodePart(brand);
  const modelCode = toCodePart(model);
  const prefix = catCode && brandCode && modelCode ? `MM-${catCode}-${brandCode}-${modelCode}` : '';

  // Các máy đã có theo quy tắc mới: gợi ý hãng / model và lấy tên máy cùng model
  const parsed = useMemo(
    () => equipmentList.map((e) => ({ e, p: parseEquipmentId(e.id) })).filter((x) => x.p),
    [equipmentList]
  );

  const brandOptions = useMemo(() => {
    const map = new Map(BRANDS.map((b) => [b.code, b.label]));
    parsed.forEach(({ p }) => !map.has(p.brand) && map.set(p.brand, p.brand));
    return [...map].map(([code, label]) => ({ code, label }));
  }, [parsed]);

  const modelOptions = useMemo(() => {
    const map = new Map();
    parsed
      .filter(({ p }) => p.cat === catCode && p.brand === brandCode)
      .forEach(({ e, p }) => {
        const cur = map.get(p.model) || { model: p.model, name: e.name, count: 0 };
        cur.count += 1;
        map.set(p.model, cur);
      });
    return [...map.values()].sort((a, b) => a.model.localeCompare(b.model));
  }, [parsed, catCode, brandCode]);

  const existingModel = modelOptions.find((m) => m.model === modelCode);
  // Tên thiết bị = Hãng + Model (hãng có sẵn thì dùng tên đầy đủ, VD: LUMIX -> Panasonic Lumix)
  const brandLabel = brandOptions.find((b) => b.code === brandCode)?.label || brand.trim();
  // Tên gọi: model đã có thì lấy tên của máy cùng model (các máy giống nhau cùng tên),
  // model mới thì ghép Hãng + Model. Người dùng sửa tay được.
  const autoName = existingModel
    ? existingModel.name
    : [brandLabel, model.trim().replace(/\s+/g, ' ')].filter(Boolean).join(' ');
  const finalName = (customName ?? autoName).trim();

  const startNum = prefix ? nextLocalNumber(equipmentList, prefix) : 0;

  const subError = (() => {
    const codes = subs.map((s) => toCodePart(s.role));
    if (codes.some((c) => !c)) return 'Thiết bị con cần có ký hiệu (VD: TX1, RX)';
    if (new Set(codes).size !== codes.length) return 'Ký hiệu thiết bị con bị trùng';
    return '';
  })();

  const addSub = () => {
    const used = new Set(subs.map((s) => toCodePart(s.role)));
    const next = SUB_ROLES.find((r) => !used.has(r.code));
    setSubs((prev) => [...prev, { role: next?.code || '', name: next?.label || '' }]);
  };
  const updateSub = (i, field, value) =>
    setSubs((prev) => prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)));

  const buildItems = (ids) =>
    ids.map((id) => ({
      id,
      name: finalName,
      category,
      note: '',
      healthStatus: 'GOOD',
      status: true,
      currentProject: null,
      subDevices: subs.map((s) => ({
        id: `${id}-${toCodePart(s.role)}`,
        name: s.name.trim() || toCodePart(s.role),
        healthStatus: 'GOOD'
      }))
    }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prefix || !finalName || subError || saving) return;
    setSaving(true);
    try {
      // Thử lại 1 lần nếu mã bị trùng (VD: máy được thêm không qua hàm cấp số)
      for (let attempt = 0; attempt < 2; attempt++) {
        const { data: ids, error: rpcError } = await supabase.rpc('next_equipment_ids', {
          p_prefix: prefix,
          p_count: qty
        });
        if (rpcError) {
          const missing = /next_equipment_ids/.test(rpcError.message || '') || rpcError.code === 'PGRST202';
          showToast(
            missing
              ? 'Máy chủ chưa có hàm cấp mã. Hãy chạy file supabase/equipment_ids.sql trong Supabase.'
              : `Không cấp được mã: ${rpcError.message}`,
            'error'
          );
          return;
        }
        const items = buildItems(ids);
        const { error } = await supabase.from('equipment').insert(items);
        if (!error) {
          setEquipmentList((prev) => [...prev, ...items]);
          showToast(
            items.length === 1 ? `Đã thêm ${items[0].id}` : `Đã thêm ${items.length} máy: ${ids[0]} → ${ids[ids.length - 1]}`,
            'success'
          );
          onClose();
          return;
        }
        if (error.code !== '23505' || attempt === 1) {
          showToast(`Lỗi lưu thiết bị: ${error.message}`, 'error');
          return;
        }
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <EquipmentModalShell
      title="Thêm Thiết Bị Mới"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel={saving ? 'Đang lưu…' : qty > 1 ? `Thêm ${qty} máy` : 'Thêm Thiết Bị'}
      submitDisabled={!prefix || !finalName || Boolean(subError) || saving}
    >
      <div className="sticky top-0 z-10 -mx-1 rounded-lg border border-blue-500/30 bg-slate-900/95 backdrop-blur px-3 py-2.5 shadow-lg">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-[10.5px] font-semibold text-blue-300 uppercase tracking-wide">Mã sẽ tạo</span>
          {prefix && (
            <span className="text-[10.5px] text-slate-400">
              {existingModel ? `Model đang có ${existingModel.count} máy` : 'Model mới'}
            </span>
          )}
        </div>
        <div className="font-mono text-[13px] font-bold break-all leading-snug">
          <span className="text-slate-400">MM-</span>
          <CodePart value={catCode} placeholder="LOẠI" />
          <span className="text-slate-500">-</span>
          <CodePart value={brandCode} placeholder="HÃNG" />
          <span className="text-slate-500">-</span>
          <CodePart value={modelCode} placeholder="MODEL" />
          <span className="text-slate-500">-</span>
          <CodePart value={prefix ? padNumber(startNum) : ''} placeholder="SỐ" />
          {qty > 1 && prefix && (
            <span className="text-white"> → {padNumber(startNum + qty - 1)}</span>
          )}
        </div>
        {subs.length > 0 && !subError && prefix && (
          <div className="font-mono text-[10.5px] text-slate-400 mt-1 break-all">
            Thiết bị con: {subs.map((s) => `-${toCodePart(s.role)}`).join(', ')}
          </div>
        )}
        <div className="text-[11.5px] text-slate-300 mt-1.5">
          Tên thiết bị: <span className="font-semibold text-white">{finalName || '—'}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Danh mục *</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
            {EQUIPMENT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.value} ({c.code})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Hãng *</label>
          <input
            type="text"
            required
            list="mm-brand-options"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="VD: LUMIX, SONY, RODE"
            className={`${inputClass} uppercase`}
          />
          <datalist id="mm-brand-options">
            {brandOptions.map((b) => (
              <option key={b.code} value={b.code}>
                {b.label}
              </option>
            ))}
          </datalist>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_88px] gap-3">
        <div>
          <label className={labelClass}>Model *</label>
          <input
            type="text"
            required
            list="mm-model-options"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={categoryModelHint(category)}
            className={inputClass}
          />
          <datalist id="mm-model-options">
            {modelOptions.map((m) => (
              <option key={m.model} value={m.model}>
                {m.name} · đang có {m.count} máy
              </option>
            ))}
          </datalist>
          {model && modelCode !== model.trim().toUpperCase() && (
            <p className="text-[10.5px] text-slate-500 mt-1">
              Trong mã sẽ ghi là <span className="font-mono text-slate-300">{modelCode || '—'}</span> (chỉ giữ chữ và số)
            </p>
          )}
        </div>
        <div>
          <label className={labelClass}>Số lượng</label>
          <input
            type="number"
            min={1}
            max={MAX_QTY}
            value={qty}
            onChange={(e) => setQty(Math.min(MAX_QTY, Math.max(1, parseInt(e.target.value, 10) || 1)))}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-semibold text-slate-300">Tên gọi *</label>
          {customName !== null && (
            <button
              type="button"
              onClick={() => setCustomName(null)}
              className="text-[10.5px] text-blue-400 hover:text-blue-300"
            >
              Dùng tên tự điền
            </button>
          )}
        </div>
        <input
          type="text"
          required
          value={customName ?? autoName}
          onChange={(e) => setCustomName(e.target.value)}
          placeholder="Tự điền theo Hãng + Model, sửa nếu cần (VD: Sạc pin tiểu AA/AAA 4 khe)"
          className={inputClass}
        />
        <p className="text-[10.5px] text-slate-500 mt-1">
          {existingModel && customName === null ? 'Đang dùng tên của máy cùng model trong kho. ' : ''}
          Tên chỉ để dễ nhận biết, không ảnh hưởng đến mã.
        </p>
      </div>

      <div className="pt-2 border-t border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-bold text-blue-400 uppercase">Thiết bị con (bộ nhiều món)</label>
          <button
            type="button"
            onClick={addSub}
            className="px-2 py-1 rounded text-xs bg-slate-800 text-blue-400 hover:text-white border border-slate-700"
          >
            + Thiết bị con
          </button>
        </div>
        <div className="space-y-2">
          {subs.map((s, i) => (
            <div key={i} className="flex items-center gap-2 bg-slate-950 p-1.5 rounded border border-slate-800">
              <input
                type="text"
                value={s.role}
                onChange={(e) => updateSub(i, 'role', e.target.value.toUpperCase())}
                placeholder="TX1"
                aria-label="Ký hiệu thiết bị con"
                className="w-16 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-white font-mono uppercase"
              />
              <input
                type="text"
                value={s.name}
                onChange={(e) => updateSub(i, 'name', e.target.value)}
                placeholder="Tên (VD: Bộ phát 1)"
                aria-label="Tên thiết bị con"
                className="flex-1 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => setSubs((prev) => prev.filter((_, idx) => idx !== i))}
                aria-label="Xóa thiết bị con"
                className="text-rose-400 p-1 hover:text-rose-300"
              >
                <i className="fa-solid fa-xmark text-xs"></i>
              </button>
            </div>
          ))}
          {subError && <p className="text-[11px] text-rose-400">{subError}</p>}
        </div>
      </div>

    </EquipmentModalShell>
  );
}
