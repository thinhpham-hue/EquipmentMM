-- =====================================================================
-- Ảnh thiết bị. Chạy 1 lần trong Supabase > SQL Editor. Chạy lại vẫn an toàn.
-- =====================================================================

-- 1. Danh sách ảnh của từng máy: [{ "path": "...", "thumb": "...", "at": "2026-11-27T..." }]
--    Ảnh đầu tiên là ảnh chính (hiện trong danh sách kho).
alter table public.equipment add column if not exists photos jsonb not null default '[]'::jsonb;

-- 2. Bucket lưu ảnh: công khai để xem bằng link, tối đa 5 MB/ảnh (app đã nén còn ~200 KB),
--    chỉ nhận file ảnh.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('equipment-photos', 'equipment-photos', true, 5242880,
        array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 3. Quyền: app chưa có đăng nhập nên mở cho anon xem / tải lên / xóa, CHỈ trong bucket này.
drop policy if exists "equipment photos select" on storage.objects;
create policy "equipment photos select" on storage.objects
  for select to anon, authenticated using (bucket_id = 'equipment-photos');

drop policy if exists "equipment photos insert" on storage.objects;
create policy "equipment photos insert" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'equipment-photos');

drop policy if exists "equipment photos delete" on storage.objects;
create policy "equipment photos delete" on storage.objects
  for delete to anon, authenticated using (bucket_id = 'equipment-photos');

notify pgrst, 'reload schema';
