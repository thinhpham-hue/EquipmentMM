import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { isAvailable, parseSubDevices, hasDuplicateSubIds } from '../utils/Helpers';
import { HEALTH_STATUSES, FORM_INPUT_CLASS } from '../utils/constants';
import { EquipmentModalShell, EquipmentFormFields } from './equipment/EquipmentFormParts';
import EquipmentPhotos from '../components/EquipmentPhotos';

// Sửa thiết bị: có thêm ô chọn Tình trạng và nút Xóa. Mã CODE không được sửa.
// App mount lại component (key = id thiết bị) mỗi lần mở, nên form luôn lấy dữ liệu mới nhất của thiết bị.
export default function EditEquipmentModal({ item, onClose, setEquipmentList, syncToDb, showToast, getProjectName }) {
  const [form, setForm] = useState(() => ({
    ...item,
    note: item.note || '',
    healthStatus: item.healthStatus || 'GOOD',
    subDevices: parseSubDevices(item.subDevices)
  }));

  const handleSubmit = (event) => {
    event.preventDefault();
    if (hasDuplicateSubIds(form.subDevices)) {
      showToast('Mã thiết bị con bị trùng!', 'error');
      return;
    }

    const updatedItem = {
      ...form,
      name: form.name.trim(),
      // Trạng thái mượn/trả không do form này quyết định
      status: item.status,
      currentProject: item.currentProject
    };

    // Ảnh được lưu riêng ngay khi tải lên (EquipmentPhotos), nên giữ danh sách ảnh đang có
    setEquipmentList((prev) => prev.map((equipment) => (equipment.id === item.id ? { ...updatedItem, photos: equipment.photos } : equipment)));
    onClose();
    // Không gửi status/currentProject: tránh ghi đè lượt mượn của người khác vừa xảy ra.
    // Không gửi photos: tránh ghi đè ảnh vừa tải lên bằng danh sách cũ trong form.
    const { status: _status, currentProject: _currentProject, photos: _photos, ...dbPatch } = updatedItem;
    syncToDb([supabase.from('equipment').update(dbPatch).eq('id', item.id)], 'Lưu thiết bị thành công!');
  };

  const handleDelete = () => {
    if (!isAvailable(item.status)) {
      showToast(
        `Thiết bị đang được mượn ở dự án "${getProjectName(item.currentProject)}". Hãy trả về kho trước khi xóa.`,
        'error'
      );
      return;
    }
    if (!confirm(`Xóa vĩnh viễn thiết bị ${item.name} (${item.id})? Hành động này không thể hoàn tác.`)) return;

    setEquipmentList((prev) => prev.filter((equipment) => equipment.id !== item.id));
    onClose();
    syncToDb([supabase.from('equipment').delete().eq('id', item.id)], 'Đã xóa thiết bị!');
  };

  return (
    <EquipmentModalShell
      title="Chỉnh Sửa Thiết Bị"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel="Lưu Thay Đổi"
      footerLeft={
        <button
          type="button"
          onClick={handleDelete}
          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600/20 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/30"
        >
          Xóa Máy
        </button>
      }
    >
      <EquipmentPhotos item={item} setEquipmentList={setEquipmentList} showToast={showToast} />

      <EquipmentFormFields form={form} setForm={setForm} idReadOnly>
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Tình Trạng *</label>
          <select
            value={form.healthStatus}
            onChange={(event) => setForm((prev) => ({ ...prev, healthStatus: event.target.value }))}
            className={FORM_INPUT_CLASS}
          >
            {HEALTH_STATUSES.map((healthOption) => (
              <option key={healthOption.value} value={healthOption.value}>
                {healthOption.label}
              </option>
            ))}
          </select>
        </div>
      </EquipmentFormFields>
    </EquipmentModalShell>
  );
}
