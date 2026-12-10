import { supabase } from '../lib/supabaseClient';

// Ảnh thiết bị lưu ở Supabase Storage (bucket công khai). Cột equipment.photos giữ danh sách
// [{ path, thumb, at }]. Ảnh đầu tiên là ảnh chính. Tạo bucket bằng supabase/equipment_photos.sql.
export const PHOTO_BUCKET = 'equipment-photos';

const FULL_SIDE = 1600; // cạnh dài ảnh lớn: đủ đọc nhãn, ~150-250 KB
const THUMB_SIDE = 320; // ảnh nhỏ cho danh sách kho, ~10-20 KB

export const parsePhotos = (photos) => {
  if (Array.isArray(photos)) return photos.filter((photo) => photo && photo.path);
  if (typeof photos === 'string') {
    try {
      return parsePhotos(JSON.parse(photos));
    } catch {
      return [];
    }
  }
  return [];
};

export const photoUrl = (path) => (path ? supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl : '');

// Đọc ảnh, xoay theo EXIF (ảnh chụp điện thoại), thu nhỏ rồi xuất WebP (trình duyệt không hỗ trợ thì JPEG)
export async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* thử cách dưới */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(source, maxSide, quality) {
  const width = source.width;
  const height = source.height;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Không nén được ảnh'));
        if (blob.type === 'image/webp') return resolve(blob);
        // Trình duyệt không xuất được WebP -> JPEG
        canvas.toBlob((jpegBlob) => (jpegBlob ? resolve(jpegBlob) : reject(new Error('Không nén được ảnh'))), 'image/jpeg', quality);
      },
      'image/webp',
      quality
    )
  );
}

const extensionOf = (blob) => (blob.type === 'image/webp' ? 'webp' : 'jpg');

// Nén + tải lên 1 ảnh (bản lớn và bản nhỏ) vào thư mục folder. Trả về { path, thumb, at }.
async function uploadPhoto(folder, file) {
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} không phải file ảnh`);
  const bitmap = await loadBitmap(file);
  const [full, thumb] = await Promise.all([toBlob(bitmap, FULL_SIDE, 0.82), toBlob(bitmap, THUMB_SIDE, 0.75)]);
  bitmap.close?.();

  const base = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const fullPath = `${base}.${extensionOf(full)}`;
  const thumbPath = `${base}-thumb.${extensionOf(thumb)}`;
  const bucket = supabase.storage.from(PHOTO_BUCKET);

  const fullUpload = await bucket.upload(fullPath, full, { contentType: full.type, cacheControl: '31536000' });
  if (fullUpload.error) throw fullUpload.error;
  const thumbUpload = await bucket.upload(thumbPath, thumb, { contentType: thumb.type, cacheControl: '31536000' });
  if (thumbUpload.error) {
    await bucket.remove([fullPath]);
    throw thumbUpload.error;
  }
  return { path: fullPath, thumb: thumbPath, at: new Date().toISOString() };
}

export const uploadEquipmentPhoto = (equipmentId, file) => uploadPhoto(equipmentId, file);

async function deletePhotoFiles(photos) {
  const paths = photos.flatMap((photo) => [photo.path, photo.thumb]).filter(Boolean);
  if (!paths.length) return;
  const { error } = await supabase.storage.from(PHOTO_BUCKET).remove(paths);
  if (error) throw error;
}

export const deleteEquipmentPhoto = (photo) => deletePhotoFiles([photo]);

export const saveEquipmentPhotos = (equipmentId, photos) =>
  supabase.from('equipment').update({ photos }).eq('id', equipmentId);

// ----- Ảnh dự án (ảnh soạn đồ) -----
// Lưu trong cùng bucket, thư mục projects/<id dự án>/. Cột projects.photos: [{ path, thumb, at, source, itemIds }].
// Thêm / xóa qua hàm SQL (supabase/project_photos.sql) để 2 người thao tác cùng lúc không ghi đè nhau.

// Tải lên nhiều ảnh rồi ghi vào dự án. entries: [{ file, source: 'scan' | 'upload', itemIds? }].
// Trả về danh sách ảnh mới nhất của dự án. onProgress(số ảnh đã tải xong, tổng).
export async function addProjectPhotos(projectId, entries, onProgress) {
  const uploaded = [];
  try {
    for (const entry of entries) {
      const photo = await uploadPhoto(`projects/${projectId}`, entry.file);
      uploaded.push({ ...photo, source: entry.source || 'upload', itemIds: entry.itemIds || [] });
      onProgress?.(uploaded.length, entries.length);
    }
    const { data, error } = await supabase.rpc('add_project_photos', { p_project_id: projectId, p_photos: uploaded });
    if (error) throw error;
    return parsePhotos(data);
  } catch (error) {
    // Ghi vào dự án thất bại -> dọn file đã tải để không để rác trong Storage
    await deletePhotoFiles(uploaded).catch(() => {});
    throw error;
  }
}

export async function removeProjectPhoto(projectId, photo) {
  const { data, error } = await supabase.rpc('remove_project_photo', { p_project_id: projectId, p_path: photo.path });
  if (error) throw error;
  await deletePhotoFiles([photo]).catch(() => {}); // file còn sót cũng không ảnh hưởng dự án
  return parsePhotos(data);
}

// Xóa file ảnh khi xóa cả dự án
export const deleteProjectPhotoFiles = (photos) => deletePhotoFiles(parsePhotos(photos));
