-- =====================================================================
-- Mã thiết bị theo quy tắc MM-LOẠI-HÃNG-MODEL-SỐ (xem docs/quy-tac-ma-thiet-bi.md)
-- Chạy file này 1 lần trong Supabase > SQL Editor, TRƯỚC file migrate_equipment_ids.sql.
-- Chạy lại nhiều lần vẫn an toàn.
-- =====================================================================

-- 1. Cột lưu mã cũ (mã đang dán trên nhãn), để vẫn tìm được máy theo nhãn cũ.
alter table public.equipment add column if not exists "legacyId" text;

-- 2. Bộ đếm số thứ tự cho từng model. Giữ số lớn nhất từng cấp, nên máy bị xóa
--    thì số của nó cũng không bị cấp lại cho máy khác.
create table if not exists public.equipment_id_counters (
  prefix text primary key,          -- VD: MM-BATT-LUMIX-BLK22
  last_number integer not null default 0
);

-- 3. Cấp p_count số kế tiếp cho 1 model. Khóa dòng bộ đếm nên 2 người thêm cùng lúc
--    không bị trùng số.
--    VD: next_equipment_ids('MM-BATT-LUMIX-BLK22', 2) -> {MM-BATT-LUMIX-BLK22-09, MM-BATT-LUMIX-BLK22-10}
create or replace function public.next_equipment_ids(p_prefix text, p_count integer default 1)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max_existing integer;
  v_last integer;
begin
  if p_prefix !~ '^MM-[A-Z]+-[A-Z0-9]+-[A-Z0-9]+$' then
    raise exception 'Tiền tố mã không đúng quy tắc: %', p_prefix;
  end if;
  if p_count is null or p_count < 1 or p_count > 50 then
    raise exception 'Số lượng phải từ 1 đến 50';
  end if;

  insert into equipment_id_counters (prefix) values (p_prefix) on conflict (prefix) do nothing;
  select last_number into v_last from equipment_id_counters where prefix = p_prefix for update;

  -- Số lớn nhất đang có trong kho (phòng khi máy được thêm không qua hàm này)
  select coalesce(max(substring(id from '-(\d+)$')::integer), 0)
    into v_max_existing
    from equipment
   where id ~ ('^' || p_prefix || '-\d+$');

  v_last := greatest(v_last, v_max_existing);

  update equipment_id_counters set last_number = v_last + p_count where prefix = p_prefix;

  return array(
    select p_prefix || '-' || lpad((v_last + g)::text, 2, '0')
      from generate_series(1, p_count) as g
  );
end;
$$;

grant execute on function public.next_equipment_ids(text, integer) to anon, authenticated;

-- 4. Giữ chỗ các số đã dành cho máy cũ trong bảng đổi mã (docs/doi-ma-thiet-bi.csv), để máy
--    thêm mới trước khi đổi mã không lấy trùng số. Đoạn dưới do scripts/build-id-migration.mjs
--    tự cập nhật, đừng sửa tay.
-- BEGIN RESERVED
insert into public.equipment_id_counters (prefix, last_number) values
  ('MM-BATT-LUMIX-BLK22', 8),
  ('MM-BATT-SMALLRIG-VB99', 1),
  ('MM-BATT-SONY-NPF970', 3),
  ('MM-BATT-SONY-NPFV100', 2),
  ('MM-BATT-ZGCINE-V99', 4),
  ('MM-BATT-ZGCINE-X99', 1),
  ('MM-CAM-BMD-FOCUSDEMAND', 2),
  ('MM-CAM-BMD-STUDIO4K', 2),
  ('MM-CAM-BMD-ZOOMDEMAND', 2),
  ('MM-CAM-LUMIX-S5', 1),
  ('MM-CAM-LUMIX-S5IIX', 1),
  ('MM-CAM-SONY-HANDYCAM4K', 1),
  ('MM-CHARGE-KINGMA-BLK22X2', 1),
  ('MM-CHARGE-OEM-BLK22', 1),
  ('MM-CHARGE-OEM-NPF', 1),
  ('MM-CHARGE-PANASONIC-AAAX4', 1),
  ('MM-CHARGE-POWEROWL-AAAX8', 1),
  ('MM-CHARGE-RAVPOWER-NPFV', 1),
  ('MM-CHARGE-SANYO-AAAX4', 2),
  ('MM-FILTER-HAIDA-CPLVND', 1),
  ('MM-GIMBAL-DJI-RS3PRO', 1),
  ('MM-LENS-LUMIX-G1442PZ', 1),
  ('MM-LENS-LUMIX-G75175PZ', 1),
  ('MM-LENS-LUMIX-S100', 1),
  ('MM-LENS-LUMIX-S1635', 1),
  ('MM-LENS-LUMIX-S24105', 1),
  ('MM-LENS-LUMIX-S70300', 1),
  ('MM-LIGHT-GODOX-200W', 1),
  ('MM-LIGHT-ULANZI-60W', 2),
  ('MM-LIGHT-ZHIYUN-100W', 1),
  ('MM-LIGHT-ZHIYUN-200W', 2),
  ('MM-LINK-ELGATO-CAMLINK4K', 1),
  ('MM-MIC-RODE-NT3', 1),
  ('MM-MIC-RODE-VIDEOMICPRO', 1),
  ('MM-MIC-SENAL-ENG18RL', 1),
  ('MM-MIC-SENN-ME2', 2),
  ('MM-MIC-SHURE-MV7', 2),
  ('MM-MON-FEELWORLD-7IN', 1),
  ('MM-MON-NEEWER-PROMPTER', 1),
  ('MM-MON-VILTROX-DC550PRO', 2),
  ('MM-REC-ZOOM-H4N', 1),
  ('MM-REC-ZOOM-H6', 3),
  ('MM-SLIDER-YCONION-CHOCOLATESE20', 1),
  ('MM-TRIPOD-BENRO-A550FN1', 1),
  ('MM-TRIPOD-BENRO-KH25PCN', 1),
  ('MM-TRIPOD-LIBEC-LX7', 1),
  ('MM-TRIPOD-MBFOTO-ROADTRIP', 1),
  ('MM-TRIPOD-SMALLRIG-5876', 1),
  ('MM-TRIPOD-SMALLRIG-MONO5565', 1),
  ('MM-TRIPOD-ULANZI-U190PRO', 1),
  ('MM-WMIC-RODE-GOII', 2),
  ('MM-WMIC-RODE-PRO', 8),
  ('MM-WMIC-SENN-GW4', 6),
  ('MM-WMIC-SENN-HANDHELD', 1),
  ('MM-WVID-ACCSOON-CINEEYE2PRO', 1)
on conflict (prefix) do update set last_number = greatest(public.equipment_id_counters.last_number, excluded.last_number);
-- END RESERVED

notify pgrst, 'reload schema';
