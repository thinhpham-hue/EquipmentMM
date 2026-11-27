import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { getSdSpeed } from '../utils/Helpers';
import { SD_CAPACITIES } from '../utils/constants';

export default function SdModal({ modalType, setModalType, sdCardList, setSdCardList, syncToDb, showToast }) {
  const [form, setForm] = useState({
    id: '',
    capacity: '128GB',
    isVideoCard: true,
    healthStatus: 'GOOD',
    note: ''
  });

  if (modalType !== 'SD') return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const formattedId = form.id.trim().toUpperCase();

    if (!formattedId) {
      showToast("Vui lòng nhập Mã CODE thẻ!", "error");
      return;
    }

    if (sdCardList.some((card) => card.id === formattedId)) {
      showToast(`Mã thẻ "${formattedId}" đã tồn tại!`, "error");
      return;
    }

    // Chức năng "Mượn thẻ tự động" xác định tốc độ (V30/V60...) qua mã thẻ, nên mã thẻ quay phải có tốc độ
    if (form.isVideoCard && !getSdSpeed({ id: formattedId })) {
      showToast('Mã thẻ quay phải chứa tốc độ, VD: MM-SD-128GB-V30-320', 'error');
      return;
    }

    const newCard = {
      id: formattedId,
      capacity: form.capacity,
      status: true, // true = Khả dụng
      healthStatus: form.healthStatus,
      currentProject: null,
      note: form.note.trim(),
      isVideoCard: form.isVideoCard
    };

    // 1. Cập nhật State React ngay lập tức
    setSdCardList((prev) => [...prev, newCard]);

    // 2. Đồng bộ lên Supabase (lỗi sẽ được báo và dữ liệu được tải lại). Giữ form mở nếu lỗi.
    const saved = await syncToDb([supabase.from('sd_cards').insert([newCard])], `Đã thêm thẻ nhớ ${formattedId} thành công!`);
    if (saved) {
      setModalType(null);
      setForm({ id: '', capacity: '128GB', isVideoCard: true, healthStatus: 'GOOD', note: '' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-white text-base flex items-center gap-2">
            <i className="fa-solid fa-sd-card text-indigo-400"></i>
            <span>Thêm Thẻ Nhớ Mới</span>
          </h3>
          <button onClick={() => setModalType(null)} className="text-slate-400 hover:text-white p-1">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Mã CODE Thẻ *</label>
            <input
              type="text"
              required
              value={form.id}
              onChange={(event) => setForm({ ...form, id: event.target.value.toUpperCase() })}
              placeholder="VD: MM-SD-128GB-V30-320"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono uppercase"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Loại Thẻ *</label>
              <select
                value={form.isVideoCard}
                onChange={(event) => setForm({ ...form, isVideoCard: event.target.value === 'true' })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 font-medium"
              >
                <option value="true">Thẻ Quay (Video)</option>
                <option value="false">Thẻ Âm Thanh (Audio)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Dung Lượng *</label>
              <select
                value={form.capacity}
                onChange={(event) => setForm({ ...form, capacity: event.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 font-medium"
              >
                {SD_CAPACITIES.map((capacity) => (
                  <option key={capacity.value} value={capacity.value}>
                    {capacity.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Tình Trạng *</label>
            <select
              value={form.healthStatus}
              onChange={(event) => setForm({ ...form, healthStatus: event.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 font-medium"
            >
              <option value="GOOD">Tốt (100%)</option>
              <option value="DAMAGED">Hư / Lỗi</option>
              <option value="MAINTENANCE">Bảo Hành</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Ghi Chú</label>
            <input
              type="text"
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              placeholder="Chi tiết ghi chú..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalType(null)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:bg-slate-800 transition-all"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20 transition-all"
            >
              Lưu Thẻ Nhớ
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}