import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { EMPTY_EQ_FORM } from '../utils/constants';
import { hasDuplicateSubIds } from '../utils/Helpers';
import { EquipmentModalShell, EquipmentFormFields } from './equipment/EquipmentFormParts';

// Thêm thiết bị mới: tình trạng luôn mặc định là GOOD (Tốt 100%), không cho chọn.
// App chỉ mount component này khi mở modal, nên mỗi lần mở là một form trống mới.
export default function AddEquipmentModal({ onClose, equipmentList, setEquipmentList, syncToDb, showToast }) {
  const [form, setForm] = useState({ ...EMPTY_EQ_FORM, subDevices: [] });

  const handleSubmit = (e) => {
    e.preventDefault();
    const id = form.id.trim();

    if (equipmentList.some((i) => i.id === id)) {
      showToast('Mã CODE trùng!', 'error');
      return;
    }
    if (hasDuplicateSubIds(form.subDevices)) {
      showToast('Mã thiết bị con bị trùng!', 'error');
      return;
    }

    const newItem = {
      ...form,
      id,
      name: form.name.trim(),
      healthStatus: 'GOOD',
      status: true,
      currentProject: null
    };

    setEquipmentList((prev) => [...prev, newItem]);
    onClose();
    // insert (không phải upsert) để không ghi đè máy khác nếu danh sách trên máy đang cũ
    syncToDb([supabase.from('equipment').insert([newItem])], `Đã thêm thiết bị ${newItem.name}!`);
  };

  return (
    <EquipmentModalShell title="Thêm Thiết Bị Mới" onClose={onClose} onSubmit={handleSubmit} submitLabel="Thêm Thiết Bị">
      <EquipmentFormFields form={form} setForm={setForm} />
      <p className="text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-lg">
        <i className="fa-solid fa-circle-check mr-1"></i> Thiết bị mới được ghi nhận ở tình trạng <strong>Tốt (100%)</strong>.
      </p>
    </EquipmentModalShell>
  );
}
