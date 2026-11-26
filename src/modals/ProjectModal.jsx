import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { todayLocal } from '../utils/Helpers';

const INPUT = 'w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500';

const normalizeName = (s) => (s || '').trim().replace(/\s+/g, ' ').toLowerCase();

// Tạo mới (project = null) hoặc sửa dự án (project = dự án đang chọn).
// App chỉ mount component khi mở modal (key theo dự án), nên mỗi lần mở là form mới.
export default function ProjectModal({
  project,
  activeYear,
  yearsList,
  projectList,
  onClose,
  setProjectList,
  syncToDb,
  showToast,
  setActiveYear,
  setActiveProjectId
}) {
  const isEdit = Boolean(project);
  const [form, setForm] = useState(() =>
    isEdit
      ? {
          year: project.year.toString(),
          name: project.name || '',
          borrower: project.borrower || '',
          handoverDate: project.handoverDate || todayLocal()
        }
      : { year: activeYear.toString(), name: '', borrower: '', handoverDate: todayLocal() }
  );
  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const duplicate = projectList.find(
    (p) =>
      p.id !== project?.id &&
      p.year.toString() === form.year &&
      normalizeName(p.name) === normalizeName(form.name)
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    if (duplicate) {
      showToast(`Năm ${form.year} đã có dự án tên "${duplicate.name}"!`, 'error');
      return;
    }

    const fields = {
      name: form.name.trim().replace(/\s+/g, ' '),
      year: form.year,
      borrower: form.borrower.trim(),
      handoverDate: form.handoverDate
    };

    if (isEdit) {
      setProjectList((prev) => prev.map((p) => (p.id === project.id ? { ...p, ...fields } : p)));
      setActiveYear(fields.year);
      setActiveProjectId(project.id);
      onClose();
      // Chỉ cập nhật thông tin, không đụng tới danh sách món đang mượn
      syncToDb([supabase.from('projects').update(fields).eq('id', project.id)], `Đã lưu dự án ${fields.name}!`);
      return;
    }

    const newProj = { id: 'PROJ-' + Date.now(), ...fields, items: [] };
    setProjectList((prev) => [...prev, newProj]);
    setActiveYear(fields.year);
    setActiveProjectId(newProj.id);
    onClose();
    syncToDb([supabase.from('projects').insert([newProj])], `Đã tạo dự án ${newProj.name}!`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-white text-base">{isEdit ? 'Sửa Dự Án' : 'Tạo Dự Án Mới'}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Năm Dự Án *</label>
              <select value={form.year} onChange={set('year')} className={`${INPUT} font-bold`}>
                {yearsList.map((y) => (
                  <option key={y} value={y}>
                    Năm {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Ngày Bàn Giao *</label>
              <input type="date" required value={form.handoverDate} onChange={set('handoverDate')} className={INPUT} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Tên Dự Án *</label>
            <input
              type="text"
              required
              placeholder="Dự án 4 - TVC Commercial..."
              value={form.name}
              onChange={set('name')}
              className={`${INPUT} ${duplicate ? 'border-rose-500 focus:border-rose-500' : ''}`}
            />
            {duplicate && (
              <p className="mt-1 text-[11px] text-rose-400">
                <i className="fa-solid fa-triangle-exclamation mr-1"></i>
                Năm {form.year} đã có dự án tên này. Hãy đặt tên khác (VD: thêm ngày hoặc địa điểm).
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Người Phụ Trách *</label>
            <input
              type="text"
              required
              placeholder="Chris / Sven / Ha..."
              value={form.borrower}
              onChange={set('borrower')}
              className={INPUT}
            />
          </div>

          <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs text-slate-400 hover:bg-slate-800">
              Hủy
            </button>
            <button
              type="submit"
              disabled={Boolean(duplicate)}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isEdit ? 'Lưu Thay Đổi' : 'Tạo Dự Án'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
