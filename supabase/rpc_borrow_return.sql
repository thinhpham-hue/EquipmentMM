-- =====================================================================
-- RPC mượn / trả / xóa dự án — mỗi hàm chạy trong 1 transaction.
-- Cách chạy: Supabase Dashboard -> SQL Editor -> New query -> dán toàn bộ file -> Run.
-- Chạy lại nhiều lần không sao (create or replace).
--
-- Ý tưởng chính:
--   * Khóa dòng dự án (FOR UPDATE) để 2 thao tác trên cùng dự án chạy lần lượt.
--   * Chỉ cập nhật thiết bị/thẻ đang còn trong kho (status = true). Nếu 2 người cùng
--     mượn 1 máy, người đến sau sẽ không lấy được máy đó (trả về trong "skipped").
--   * Lỗi ở bất kỳ bước nào -> Postgres hủy toàn bộ, không có chuyện ghi một nửa.
-- =====================================================================


-- ---------------------------------------------------------------------
-- borrow_items: cho dự án mượn danh sách món.
--   p_items: mảng JSON các món sẽ thêm vào projects.items, ví dụ
--     [{"id":"MM-CAM-S5-1","name":"Lumix S5","itemType":"EQUIPMENT"},
--      {"id":"MM-SD-128GB-V30-1","name":"Thẻ MM-SD-128GB-V30-1","capacity":"128GB","itemType":"SD_CARD"}]
--   Trả về: {"borrowed": [id...], "skipped": [id...]}
-- ---------------------------------------------------------------------
create or replace function public.borrow_items(p_project_id text, p_items jsonb)
returns jsonb
language plpgsql
as $$
declare
  v_items    jsonb;
  v_eq_ids   text[];
  v_sd_ids   text[];
  v_borrowed text[] := '{}';
  v_got      text[];
begin
  select coalesce(items, '[]'::jsonb) into v_items
  from public.projects where id = p_project_id
  for update;

  if not found then
    raise exception 'Không tìm thấy dự án %', p_project_id;
  end if;

  select coalesce(array_agg(e->>'id'), '{}') into v_eq_ids
  from jsonb_array_elements(p_items) e
  where coalesce(e->>'itemType', 'EQUIPMENT') = 'EQUIPMENT';

  select coalesce(array_agg(e->>'id'), '{}') into v_sd_ids
  from jsonb_array_elements(p_items) e
  where e->>'itemType' = 'SD_CARD';

  -- Chỉ lấy những món còn trong kho. Dòng nào đang bị transaction khác sửa thì
  -- Postgres chờ, rồi kiểm tra lại status -> không bao giờ 2 dự án cùng mượn 1 món.
  with upd as (
    update public.equipment
       set status = false, "currentProject" = p_project_id
     where id = any(v_eq_ids) and status = true
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_got from upd;
  v_borrowed := v_borrowed || v_got;

  with upd as (
    update public.sd_cards
       set status = false, "currentProject" = p_project_id
     where id = any(v_sd_ids) and status = true
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_got from upd;
  v_borrowed := v_borrowed || v_got;

  -- Thêm vào danh sách món của dự án (chỉ những món mượn được)
  update public.projects
     set items = v_items || coalesce((
           select jsonb_agg(e || '{"status":"BORROWED"}'::jsonb)
           from jsonb_array_elements(p_items) e
           where e->>'id' = any(v_borrowed)
         ), '[]'::jsonb)
   where id = p_project_id;

  return jsonb_build_object(
    'borrowed', to_jsonb(v_borrowed),
    'skipped', coalesce((
      select jsonb_agg(e->>'id')
      from jsonb_array_elements(p_items) e
      where not (e->>'id' = any(v_borrowed))
    ), '[]'::jsonb)
  );
end;
$$;


-- ---------------------------------------------------------------------
-- return_items: trả các món đang mượn (BORROWED) của dự án về kho.
--   p_ids: id các món (id thiết bị, id thẻ, hoặc id thẻ nằm trong SD_PACK)
--   p_remove = true : xóa hẳn khỏi dự án (kéo nhầm, thu hồi)
--   p_remove = false: giữ lại trong dự án với trạng thái RETURNED (lịch sử)
--   Trả về: {"returned": số món}
-- ---------------------------------------------------------------------
--   p_conditions (tùy chọn, dùng khi Nhận trả có kiểm tra): món có vấn đề, dạng
--     {"MM-CAM-S5-1": {"health": "DAMAGED", "note": "Màn hình sọc"}, "MM-SD-32GB-AUDIO-6": {...}}
--     -> ghi tình trạng vào bảng thiết bị/thẻ VÀ lưu vào dòng RETURNED của dự án (returnHealth, returnNote)
--     trong cùng transaction.
-- Bản cũ chỉ có 3 tham số: xóa đi để không bị trùng tên hàm khi gọi.
drop function if exists public.return_items(text, text[], boolean);

create or replace function public.return_items(
  p_project_id text,
  p_ids text[],
  p_remove boolean default false,
  p_conditions jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
as $$
declare
  v_items   jsonb;
  v_targets bigint[];  -- vị trí (1, 2, 3...) của các món cần trả trong projects.items
  v_eq_ids  text[];
  v_sd_ids  text[];
begin
  select coalesce(items, '[]'::jsonb) into v_items
  from public.projects where id = p_project_id
  for update;

  if not found then
    raise exception 'Không tìm thấy dự án %', p_project_id;
  end if;

  -- Các món cần trả: đang BORROWED và (trùng id, hoặc là gói thẻ chứa id đó)
  select coalesce(array_agg(ord), '{}') into v_targets
  from jsonb_array_elements(v_items) with ordinality as a(e, ord)
  where e->>'status' = 'BORROWED'
    and (
      e->>'id' = any(p_ids)
      or (e->>'itemType' = 'SD_PACK' and exists (
            select 1 from jsonb_array_elements(coalesce(e->'cards', '[]'::jsonb)) c
            where c->>'id' = any(p_ids)))
    );

  if cardinality(v_targets) = 0 then
    return jsonb_build_object('returned', 0);
  end if;

  select coalesce(array_agg(e->>'id'), '{}') into v_eq_ids
  from jsonb_array_elements(v_items) with ordinality as a(e, ord)
  where ord = any(v_targets) and coalesce(e->>'itemType', 'EQUIPMENT') = 'EQUIPMENT';

  select coalesce(array_agg(x.id), '{}') into v_sd_ids
  from (
    select e->>'id' as id
    from jsonb_array_elements(v_items) with ordinality as a(e, ord)
    where ord = any(v_targets) and e->>'itemType' = 'SD_CARD'
    union all
    select c->>'id'
    from jsonb_array_elements(v_items) with ordinality as a(e, ord),
         jsonb_array_elements(coalesce(e->'cards', '[]'::jsonb)) c
    where ord = any(v_targets) and e->>'itemType' = 'SD_PACK'
  ) x;

  -- Không "giải phóng" món đang được ghi nhận ở dự án khác (dữ liệu lệch)
  update public.equipment
     set status = true, "currentProject" = null
   where id = any(v_eq_ids)
     and ("currentProject" = p_project_id or "currentProject" is null);

  update public.sd_cards
     set status = true, "currentProject" = null
   where id = any(v_sd_ids)
     and ("currentProject" = p_project_id or "currentProject" is null);

  -- Món bị báo lỗi khi nhận trả: cập nhật tình trạng + ghi chú
  update public.equipment t
     set "healthStatus" = c.value->>'health', note = c.value->>'note'
    from jsonb_each(coalesce(p_conditions, '{}'::jsonb)) c
   where t.id = c.key and t.id = any(v_eq_ids);

  update public.sd_cards t
     set "healthStatus" = c.value->>'health', note = c.value->>'note'
    from jsonb_each(coalesce(p_conditions, '{}'::jsonb)) c
   where t.id = c.key and t.id = any(v_sd_ids);

  update public.projects
     set items = coalesce((
           select jsonb_agg(
                    case when ord = any(v_targets)
                         then e
                              || jsonb_build_object(
                                   'status', 'RETURNED',
                                   'returnedAt', to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'))
                              || case when p_conditions ? (e->>'id')
                                      then jsonb_build_object(
                                             'returnHealth', p_conditions->(e->>'id')->>'health',
                                             'returnNote', p_conditions->(e->>'id')->>'note')
                                      else '{}'::jsonb end
                         else e end
                    order by ord)
           from jsonb_array_elements(v_items) with ordinality as a(e, ord)
           where not (p_remove and ord = any(v_targets))
         ), '[]'::jsonb)
   where id = p_project_id;

  return jsonb_build_object('returned', cardinality(v_targets));
end;
$$;


-- ---------------------------------------------------------------------
-- delete_project: trả mọi món đang mượn về kho rồi xóa dự án.
-- ---------------------------------------------------------------------
create or replace function public.delete_project(p_project_id text)
returns void
language plpgsql
as $$
begin
  perform 1 from public.projects where id = p_project_id for update;
  if not found then
    return; -- đã bị xóa rồi
  end if;

  update public.equipment set status = true, "currentProject" = null
   where "currentProject" = p_project_id;
  update public.sd_cards set status = true, "currentProject" = null
   where "currentProject" = p_project_id;

  delete from public.projects where id = p_project_id;
end;
$$;


grant execute on function public.borrow_items(text, jsonb) to anon, authenticated;
grant execute on function public.return_items(text, text[], boolean, jsonb) to anon, authenticated;
grant execute on function public.delete_project(text) to anon, authenticated;

-- Báo PostgREST nạp lại danh sách hàm ngay
notify pgrst, 'reload schema';
