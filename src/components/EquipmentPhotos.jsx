import React, { useRef, useState } from 'react';
import PhotoViewer from './PhotoViewer';
import {
  deleteEquipmentPhoto,
  parsePhotos,
  photoUrl,
  saveEquipmentPhotos,
  uploadEquipmentPhoto
} from '../utils/photos';

const MAX_PHOTOS = 8;

// Quản lý ảnh của 1 máy (trong form Sửa). Mỗi thao tác lưu ngay lên Supabase, không chờ nút "Lưu".
// Ảnh đầu tiên là ảnh chính, hiện trong danh sách kho.
export default function EquipmentPhotos({ item, setEquipmentList, showToast }) {
  const [photos, setPhotos] = useState(() => parsePhotos(item.photos));
  const [uploading, setUploading] = useState(0);
  const [viewIndex, setViewIndex] = useState(null);
  const latest = useRef(photos); // danh sách mới nhất khi tải nhiều ảnh liên tiếp
  const cameraInput = useRef(null);
  const fileInput = useRef(null);

  const persist = async (next, successMsg) => {
    const prev = latest.current;
    latest.current = next;
    setPhotos(next);
    const { error } = await saveEquipmentPhotos(item.id, next);
    if (error) {
      latest.current = prev;
      setPhotos(prev);
      showToast(`Không lưu được danh sách ảnh: ${error.message}`, 'error');
      return false;
    }
    setEquipmentList((list) => list.map((e) => (e.id === item.id ? { ...e, photos: next } : e)));
    if (successMsg) showToast(successMsg, 'success');
    return true;
  };

  const handleFiles = async (fileList) => {
    const files = [...(fileList || [])];
    if (!files.length) return;
    const room = MAX_PHOTOS - latest.current.length;
    if (room <= 0) {
      showToast(`Mỗi máy tối đa ${MAX_PHOTOS} ảnh. Xóa bớt ảnh cũ trước.`, 'error');
      return;
    }
    const batch = files.slice(0, room);
    if (files.length > room) showToast(`Chỉ thêm ${room} ảnh đầu (tối đa ${MAX_PHOTOS} ảnh/máy).`, 'error');

    setUploading((n) => n + batch.length);
    let added = 0;
    for (const file of batch) {
      try {
        const photo = await uploadEquipmentPhoto(item.id, file);
        if (await persist([...latest.current, photo])) added += 1;
        else await deleteEquipmentPhoto(photo).catch(() => {});
      } catch (err) {
        showToast(`Lỗi tải ảnh ${file.name}: ${err.message || err}`, 'error');
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (added) showToast(`Đã thêm ${added} ảnh cho ${item.id}`, 'success');
  };

  const removePhoto = async (photo) => {
    if (!confirm('Xóa ảnh này? Ảnh sẽ bị xóa hẳn khỏi kho lưu trữ.')) return;
    const ok = await persist(latest.current.filter((p) => p.path !== photo.path));
    if (!ok) return;
    deleteEquipmentPhoto(photo).catch((err) => console.error('Xóa file ảnh lỗi:', err));
    showToast('Đã xóa ảnh', 'success');
  };

  const makeCover = (photo) =>
    persist([photo, ...latest.current.filter((p) => p.path !== photo.path)], 'Đã đặt làm ảnh chính');

  const btn =
    'px-2.5 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="pb-3 border-b border-slate-800">
      <div className="flex items-center justify-between gap-2 mb-2">
        <label className="text-xs font-bold text-blue-400 uppercase">
          Ảnh thiết bị <span className="text-slate-500 font-normal normal-case">({photos.length}/{MAX_PHOTOS})</span>
        </label>
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={photos.length >= MAX_PHOTOS}
            onClick={() => cameraInput.current?.click()}
            className={`${btn} bg-blue-600 hover:bg-blue-500 text-white border-blue-500`}
          >
            <i className="fa-solid fa-camera mr-1"></i> Chụp ảnh
          </button>
          <button
            type="button"
            disabled={photos.length >= MAX_PHOTOS}
            onClick={() => fileInput.current?.click()}
            className={`${btn} bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700`}
          >
            <i className="fa-solid fa-image mr-1"></i> Chọn ảnh
          </button>
        </div>
        {/* capture: trên điện thoại mở thẳng camera sau */}
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {photos.length === 0 && !uploading ? (
        <p className="text-[11px] text-slate-500 bg-slate-950 border border-dashed border-slate-800 rounded-lg px-3 py-3 text-center">
          Chưa có ảnh. Ảnh được tự nén (~200 KB) trước khi tải lên.
        </p>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {photos.map((p, i) => (
            <div key={p.path} className="relative group aspect-square rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
              <button type="button" onClick={() => setViewIndex(i)} className="w-full h-full" aria-label={`Xem ảnh ${i + 1}`}>
                <img src={photoUrl(p.thumb || p.path)} alt="" loading="lazy" className="w-full h-full object-cover" />
              </button>
              {i === 0 && (
                <span className="absolute top-1 left-1 px-1.5 py-px rounded text-[9px] font-bold bg-blue-600 text-white">
                  Ảnh chính
                </span>
              )}
              <div className="absolute bottom-1 right-1 flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                {i > 0 && (
                  <button
                    type="button"
                    onClick={() => makeCover(p)}
                    title="Đặt làm ảnh chính"
                    aria-label="Đặt làm ảnh chính"
                    className="w-6 h-6 rounded bg-slate-900/90 text-amber-300 text-[10px] hover:bg-slate-800"
                  >
                    <i className="fa-solid fa-star"></i>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removePhoto(p)}
                  title="Xóa ảnh"
                  aria-label="Xóa ảnh"
                  className="w-6 h-6 rounded bg-slate-900/90 text-rose-400 text-[10px] hover:bg-slate-800"
                >
                  <i className="fa-solid fa-trash"></i>
                </button>
              </div>
            </div>
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <div
              key={`up-${i}`}
              className="aspect-square rounded-lg border border-dashed border-blue-500/40 bg-blue-500/5 flex items-center justify-center text-blue-300 text-[10px]"
            >
              <i className="fa-solid fa-spinner fa-spin mr-1"></i> Đang tải
            </div>
          ))}
        </div>
      )}

      {viewIndex !== null && (
        <PhotoViewer
          photos={photos}
          startIndex={viewIndex}
          title={item.name}
          subtitle={item.id}
          onClose={() => setViewIndex(null)}
        />
      )}
    </div>
  );
}
