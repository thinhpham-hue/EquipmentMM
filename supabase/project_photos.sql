-- =====================================================================
-- Ảnh dự án (ảnh soạn đồ). Chạy 1 lần trong Supabase > SQL Editor. Chạy lại vẫn an toàn.
-- Cần chạy equipment_photos.sql trước (dùng chung bucket "equipment-photos", thư mục projects/...).
-- =====================================================================

-- 1. Danh sách ảnh của dự án:
--    [{ "path": "...", "thumb": "...", "at": "2026-12-10T...", "source": "scan" | "upload", "itemIds": ["MM-..."] }]
--    source = "scan": ảnh từ Quét ảnh (itemIds = các món nhận ra trong ảnh); "upload": tải lên thủ công.
alter table public.projects add column if not exists photos jsonb not null default '[]'::jsonb;

-- 2. Thêm ảnh: nối vào cuối danh sách trong 1 lệnh (khóa dòng), 2 người tải cùng lúc không mất ảnh của nhau.
create or replace function public.add_project_photos(p_project_id text, p_photos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_photos jsonb;
begin
  if jsonb_typeof(p_photos) <> 'array' then
    raise exception 'p_photos phải là mảng';
  end if;
  update public.projects
     set photos = coalesce(photos, '[]'::jsonb) || p_photos
   where id = p_project_id
  returning photos into v_photos;
  if not found then
    raise exception 'Không tìm thấy dự án %', p_project_id;
  end if;
  return v_photos;
end;
$$;

-- 3. Xóa 1 ảnh theo đường dẫn (file trong Storage do app xóa).
create or replace function public.remove_project_photo(p_project_id text, p_path text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_photos jsonb;
begin
  update public.projects
     set photos = coalesce(
           (select jsonb_agg(photo) from jsonb_array_elements(photos) as photo where photo->>'path' <> p_path),
           '[]'::jsonb)
   where id = p_project_id
  returning photos into v_photos;
  return coalesce(v_photos, '[]'::jsonb);
end;
$$;

grant execute on function public.add_project_photos(text, jsonb) to anon, authenticated;
grant execute on function public.remove_project_photo(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
