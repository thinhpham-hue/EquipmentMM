import React, { useEffect, useState } from 'react';
import { photoUrl } from '../utils/photos';

// Xem ảnh lớn: mũi tên / phím ← → để chuyển ảnh, Esc hoặc bấm nền để đóng.
// describe(photo): chú thích riêng cho từng ảnh (VD các món nhận ra trong ảnh soạn đồ), thay cho subtitle.
export default function PhotoViewer({ photos, startIndex = 0, title, subtitle, describe, onClose }) {
  const [index, setIndex] = useState(startIndex);
  const count = photos.length;
  const photo = photos[Math.min(index, count - 1)];

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowRight') setIndex((currentIndex) => (currentIndex + 1) % count);
      else if (event.key === 'ArrowLeft') setIndex((currentIndex) => (currentIndex - 1 + count) % count);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [count, onClose]);

  if (!photo) return null;
  const navButtonClass =
    'absolute top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/80 border border-slate-700 text-white hover:bg-slate-800';

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-sm flex flex-col" onClick={onClose}>
      <div className="flex items-center justify-between gap-3 px-4 py-3" onClick={(event) => event.stopPropagation()}>
        <div className="min-w-0">
          <div className="font-bold text-white text-sm truncate">{title}</div>
          <div className="font-mono text-[11px] text-blue-400 truncate">
            {describe ? describe(photo) : subtitle} {count > 1 && <span className="text-slate-400 ml-1">· Ảnh {index + 1}/{count}</span>}
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <a
            href={photoUrl(photo.path)}
            target="_blank"
            rel="noreferrer"
            className="px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-800"
            title="Mở ảnh gốc ở tab mới"
          >
            <i className="fa-solid fa-up-right-from-square"></i>
          </a>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-2 text-slate-300 hover:text-white">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-0 flex items-center justify-center px-4 pb-4">
        <img
          src={photoUrl(photo.path)}
          alt={title}
          onClick={(event) => event.stopPropagation()}
          className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
        />
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Ảnh trước"
              onClick={(event) => {
                event.stopPropagation();
                setIndex((currentIndex) => (currentIndex - 1 + count) % count);
              }}
              className={`${navButtonClass} left-3`}
            >
              <i className="fa-solid fa-chevron-left"></i>
            </button>
            <button
              type="button"
              aria-label="Ảnh sau"
              onClick={(event) => {
                event.stopPropagation();
                setIndex((currentIndex) => (currentIndex + 1) % count);
              }}
              className={`${navButtonClass} right-3`}
            >
              <i className="fa-solid fa-chevron-right"></i>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
