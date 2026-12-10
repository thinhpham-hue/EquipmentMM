import React, { useMemo, useRef, useState } from 'react';
import PhotoViewer from '../components/PhotoViewer';
import { addProjectPhotos, parsePhotos, photoUrl, removeProjectPhoto } from '../utils/photos';

const MAX_PROJECT_PHOTOS = 60;

const formatDateTime = (isoText) => {
  const date = new Date(isoText);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
};

// Ảnh soạn đồ của dự án: ảnh từ "Quét ảnh" được lưu tự động, và ảnh tải lên thủ công
// (khi thêm thiết bị bằng tay nhưng vẫn cần chụp lại đồ đã chuẩn bị).
export default function ProjectPhotosModal({ project, equipmentList, onClose, onPhotosChanged, showToast }) {
  const photos = parsePhotos(project.photos);
  const [uploadProgress, setUploadProgress] = useState(null); // { done, total }
  const [viewingIndex, setViewingIndex] = useState(null);
  const [confirmingPath, setConfirmingPath] = useState('');
  const [deletingPath, setDeletingPath] = useState('');
  const cameraInput = useRef(null);
  const fileInput = useRef(null);

  const equipmentNameById = useMemo(() => new Map(equipmentList.map((equipment) => [equipment.id, equipment.name])), [equipmentList]);
  const describeItems = (photo) => {
    const itemIds = photo.itemIds || [];
    if (!itemIds.length) return photo.source === 'scan' ? 'Không nhận ra món nào trong ảnh' : 'Ảnh tải lên thủ công';
    return itemIds.map((itemId) => equipmentNameById.get(itemId) || itemId).join(', ');
  };

  const upload = async (fileList) => {
    const files = [...(fileList || [])].filter((file) => file.type.startsWith('image/'));
    if (!files.length) return;
    const room = MAX_PROJECT_PHOTOS - photos.length;
    if (room <= 0) {
      showToast(`Dự án đã có tối đa ${MAX_PROJECT_PHOTOS} ảnh`, 'error');
      return;
    }
    const accepted = files.slice(0, room);
    setUploadProgress({ done: 0, total: accepted.length });
    try {
      const updated = await addProjectPhotos(
        project.id,
        accepted.map((file) => ({ file, source: 'upload' })),
        (done, total) => setUploadProgress({ done, total })
      );
      onPhotosChanged(project.id, updated);
      showToast(`Đã tải lên ${accepted.length} ảnh cho ${project.name}`, 'success');
      if (accepted.length < files.length) showToast(`Chỉ lưu được tối đa ${MAX_PROJECT_PHOTOS} ảnh mỗi dự án`, 'error');
    } catch (error) {
      console.error(error);
      showToast(`Không tải được ảnh: ${error.message || error}`, 'error');
    } finally {
      setUploadProgress(null);
    }
  };

  const deletePhoto = async (photo) => {
    setDeletingPath(photo.path);
    try {
      const updated = await removeProjectPhoto(project.id, photo);
      onPhotosChanged(project.id, updated);
      showToast('Đã xóa ảnh', 'success');
    } catch (error) {
      console.error(error);
      showToast(`Không xóa được ảnh: ${error.message || error}`, 'error');
    } finally {
      setDeletingPath('');
      setConfirmingPath('');
    }
  };

  const isUploading = Boolean(uploadProgress);
  const buttonClass = 'px-3 py-2 rounded-lg text-xs font-semibold border disabled:opacity-40 disabled:cursor-not-allowed';
  // Ảnh mới nhất lên đầu
  const ordered = photos.map((photo, index) => ({ photo, index })).reverse();

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-hidden shadow-2xl flex flex-col">
        <div className="p-4 border-b border-slate-800 flex items-center gap-2">
          <h3 className="font-bold text-white text-base flex-1 min-w-0 truncate">
            <i className="fa-solid fa-images text-blue-400 mr-2"></i>
            Ảnh soạn đồ · {project.name}
            <span className="text-slate-500 font-normal text-sm ml-2">({photos.length})</span>
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1" aria-label="Đóng">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => cameraInput.current?.click()}
              className={`${buttonClass} bg-blue-600 hover:bg-blue-500 text-white border-blue-500`}
            >
              <i className="fa-solid fa-camera mr-1"></i> Chụp ảnh
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInput.current?.click()}
              className={`${buttonClass} bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700`}
            >
              <i className="fa-solid fa-upload mr-1"></i> Tải ảnh lên
            </button>
            <span className="text-[11px] text-slate-500 flex-1 min-w-[200px]">
              {isUploading
                ? `Đang tải ${uploadProgress.done}/${uploadProgress.total} ảnh…`
                : 'Ảnh từ "Quét ảnh" được lưu tự động. Thêm đồ bằng tay thì chụp lại đồ đã soạn ở đây.'}
            </span>
            <input
              ref={cameraInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(event) => {
                upload(event.target.files);
                event.target.value = '';
              }}
            />
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                upload(event.target.files);
                event.target.value = '';
              }}
            />
          </div>

          {photos.length === 0 && !isUploading ? (
            <div className="text-center text-slate-500 text-xs py-12 border border-dashed border-slate-800 rounded-xl">
              <i className="fa-regular fa-image text-2xl mb-2 block"></i>
              Dự án chưa có ảnh soạn đồ nào.
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2.5">
              {ordered.map(({ photo, index }) => (
                <div key={photo.path} className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 flex flex-col">
                  <button
                    type="button"
                    onClick={() => setViewingIndex(index)}
                    className="relative aspect-[4/3] bg-slate-900"
                    title="Xem ảnh lớn"
                  >
                    <img src={photoUrl(photo.thumb || photo.path)} alt="" loading="lazy" className="w-full h-full object-cover" />
                    <span
                      className={`absolute top-1 left-1 px-1.5 py-px rounded text-[10px] font-bold ${
                        photo.source === 'scan' ? 'bg-blue-600/90 text-white' : 'bg-slate-800/90 text-slate-200'
                      }`}
                    >
                      {photo.source === 'scan' ? 'Quét' : 'Tải lên'}
                    </span>
                  </button>
                  <div className="px-2 py-1.5 flex items-start gap-1">
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] text-slate-400">{formatDateTime(photo.at)}</div>
                      <div className="text-[10.5px] text-slate-300 truncate" title={describeItems(photo)}>
                        {photo.itemIds?.length ? `${photo.itemIds.length} món` : photo.source === 'scan' ? 'Không nhận ra món' : '—'}
                      </div>
                    </div>
                    {confirmingPath === photo.path ? (
                      <button
                        type="button"
                        disabled={deletingPath === photo.path}
                        onClick={() => deletePhoto(photo)}
                        className="px-1.5 py-1 rounded text-[10.5px] font-bold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
                      >
                        {deletingPath === photo.path ? 'Đang xóa…' : 'Xóa?'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingPath(photo.path)}
                        className="p-1 text-slate-500 hover:text-rose-400"
                        title="Xóa ảnh"
                        aria-label="Xóa ảnh"
                      >
                        <i className="fa-solid fa-trash-can text-xs"></i>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {viewingIndex !== null && (
        <PhotoViewer
          photos={photos}
          startIndex={viewingIndex}
          title={`Ảnh soạn đồ · ${project.name}`}
          describe={describeItems}
          onClose={() => setViewingIndex(null)}
        />
      )}
    </div>
  );
}
