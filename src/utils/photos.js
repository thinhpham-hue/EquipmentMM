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
async function loadBitmap(file) {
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

// Nén + tải lên 1 ảnh (bản lớn và bản nhỏ). Trả về { path, thumb, at }.
export async function uploadEquipmentPhoto(equipmentId, file) {
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} không phải file ảnh`);
  const bitmap = await loadBitmap(file);
  const [full, thumb] = await Promise.all([toBlob(bitmap, FULL_SIDE, 0.82), toBlob(bitmap, THUMB_SIDE, 0.75)]);
  bitmap.close?.();

  const base = `${equipmentId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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

export async function deleteEquipmentPhoto(photo) {
  const { error } = await supabase.storage.from(PHOTO_BUCKET).remove([photo.path, photo.thumb].filter(Boolean));
  if (error) throw error;
}

export const saveEquipmentPhotos = (equipmentId, photos) =>
  supabase.from('equipment').update({ photos }).eq('id', equipmentId);
