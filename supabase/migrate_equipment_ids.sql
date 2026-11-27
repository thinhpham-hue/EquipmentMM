-- =====================================================================
-- ĐỔI MÃ THIẾT BỊ CŨ SANG QUY TẮC MỚI
-- File được sinh tự động từ docs/doi-ma-thiet-bi.csv bằng scripts/build-id-migration.mjs.
-- Đừng sửa tay: sửa file CSV rồi chạy lại script.
--
-- Chạy SAU file equipment_ids.sql. Cả khối chạy trong 1 transaction: lỗi ở đâu thì
-- không có gì bị đổi. Chạy lại lần 2 cũng an toàn (máy đã đổi sẽ được bỏ qua).
--
-- Đổi: 92 máy, 30 thiết bị con, gộp 2 máy vào bộ.
-- Tên thiết bị cũng được cập nhật theo cột "Tên thiết bị" trong bảng.
-- Mã cũ được lưu vào cột "legacyId" (máy), "legacyId" trong thiết bị con và trong
-- danh sách món của dự án, để vẫn tra được theo nhãn cũ.
-- =====================================================================

alter table public.equipment add column if not exists "legacyId" text;

do $$
declare
  m_eq  jsonb := '{"MM-BATTERY-LUMIX-1":"MM-BATT-LUMIX-BLK22-01","MM-BATTERY-LUMIX-2":"MM-BATT-LUMIX-BLK22-02","MM-BATTERY-LUMIX-3":"MM-BATT-LUMIX-BLK22-03","MM-BATTERY-LUMIX-4":"MM-BATT-LUMIX-BLK22-04","MM-BATTERY-LUMIX-5":"MM-BATT-LUMIX-BLK22-05","MM-BATTERY-LUMIX-6":"MM-BATT-LUMIX-BLK22-06","MM-BATTERY-LUMIX-7":"MM-BATT-LUMIX-BLK22-07","MM-BATTERY-LUMIX-8":"MM-BATT-LUMIX-BLK22-08","MM-BATTERY-SMALLRIG-99-6":"MM-BATT-SMALLRIG-VB99-01","MM-BATTERY-NPF970-1":"MM-BATT-SONY-NPF970-01","MM-BATTERY-NPF970-2":"MM-BATT-SONY-NPF970-02","MM-BATTERY-NPF970-3":"MM-BATT-SONY-NPF970-03","MM-BATTERY-SONY-4":"MM-BATT-SONY-NPFV100-01","MM-BATTERY-SONY-5":"MM-BATT-SONY-NPFV100-02","MM-BATTERY-ZGCINE-V99-1":"MM-BATT-ZGCINE-V99-01","MM-BATTERY-ZGCINE-V99-2":"MM-BATT-ZGCINE-V99-02","MM-BATTERY-ZGCINE-V99-3":"MM-BATT-ZGCINE-V99-03","MM-BATTERY-ZGCINE-V99-4":"MM-BATT-ZGCINE-V99-04","MM-BATTERY-ZGCINE-X99-5":"MM-BATT-ZGCINE-X99-01","MM-BM-FOCUS-1":"MM-CAM-BMD-FOCUSDEMAND-01","MM-BM-FOCUS-2":"MM-CAM-BMD-FOCUSDEMAND-02","MM-CAM-BM4K-1":"MM-CAM-BMD-STUDIO4K-01","MM-CAM-BM4K-2":"MM-CAM-BMD-STUDIO4K-02","MM-BM-ZOOM-1":"MM-CAM-BMD-ZOOMDEMAND-01","MM-BM-ZOOM-2":"MM-CAM-BMD-ZOOMDEMAND-02","MM-CAM-S5-1":"MM-CAM-LUMIX-S5-01","MM-CAM-S51Ix-2":"MM-CAM-LUMIX-S5IIX-01","MM-CAM-SONY-1":"MM-CAM-SONY-HANDYCAM4K-01","MM-CHARGE-LUMIXDual-2":"MM-CHARGE-KINGMA-BLK22X2-01","MM-CHARGE-LUMIX-1":"MM-CHARGE-OEM-BLK22-01","MM-CHARGE-AAA4-5":"MM-CHARGE-SANYO-AAAX4-01","MM-CHARGE-AAA4-6":"MM-CHARGE-SANYO-AAAX4-02","MM-CHARGE-AAA4-7":"MM-CHARGE-PANASONIC-AAAX4-01","MM-CHARGE-AAA8-8":"MM-CHARGE-POWEROWL-AAAX8-01","MM-CHARGE-NP-4":"MM-CHARGE-OEM-NPF-01","MM-CHARGE-SONY-3":"MM-CHARGE-RAVPOWER-NPFV-01","MM-FILTER-HAIDA":"MM-FILTER-HAIDA-CPLVND-01","MM-GIMBAL-RS3PRO-1":"MM-GIMBAL-DJI-RS3PRO-01","MM-LENS-LUMIX-G14/42-6":"MM-LENS-LUMIX-G1442PZ-01","MM-LENS-LUMIX-G75/175-5":"MM-LENS-LUMIX-G75175PZ-01","MM-LENS-LUMIX-100-3":"MM-LENS-LUMIX-S100-01","MM-LENS-LUMIX-S16/35-4":"MM-LENS-LUMIX-S1635-01","MM-LENS-LUMIX-24/105-1":"MM-LENS-LUMIX-S24105-01","MM-LENS-LUMIX-70/300-2":"MM-LENS-LUMIX-S70300-01","MM-LIGHT-GODOX-200-4":"MM-LIGHT-GODOX-200W-01","MM-LIGHT-ULANZI-60-5":"MM-LIGHT-ULANZI-60W-01","MM-LIGHT-ULANZI-60-6":"MM-LIGHT-ULANZI-60W-02","MM-LIGHT-ZHIYUN-100-1":"MM-LIGHT-ZHIYUN-100W-01","MM-LIGHT-ZHIYUN-200-2":"MM-LIGHT-ZHIYUN-200W-01","MM-LIGHT-ZHIYUN-200-3":"MM-LIGHT-ZHIYUN-200W-02","MM-CAMLINK-4K-1":"MM-LINK-ELGATO-CAMLINK4K-01","MM-MIC-RODENT3-1":"MM-MIC-RODE-NT3-01","MM-MIC-RODE-VIDEOMIC-5":"MM-MIC-RODE-VIDEOMICPRO-01","MM-MIC-SENALENG18RL-4":"MM-MIC-SENAL-ENG18RL-01","MM-MIC-ME2-1":"MM-MIC-SENN-ME2-01","MM-MIC-ME2-2":"MM-MIC-SENN-ME2-02","MM-MIC-SHUREMV7-2":"MM-MIC-SHURE-MV7-01","MM-MIC-SHUREMV7-3":"MM-MIC-SHURE-MV7-02","MM-MONITOR-FEELWORLD-7.0-3":"MM-MON-FEELWORLD-7IN-01","MM-TELEPROMPTER-NEEWER-1":"MM-MON-NEEWER-PROMPTER-01","MM-MONITOR-VILTROX-5.5-1":"MM-MON-VILTROX-DC550PRO-01","MM-MONITOR-VILTROX-5.5-2":"MM-MON-VILTROX-DC550PRO-02","MM-RECORDER-ZOOMH4-1":"MM-REC-ZOOM-H4N-01","MM-RECORDER-ZOOMH6-2":"MM-REC-ZOOM-H6-01","MM-RECORDER-ZOOMH6-3":"MM-REC-ZOOM-H6-02","MM-RECORDER-ZOOMH6-4":"MM-REC-ZOOM-H6-03","MM-SLIDER-YCONION-1":"MM-SLIDER-YCONION-CHOCOLATESE20-01","MM-TRIPOD-BENROMINI-2":"MM-TRIPOD-BENRO-A550FN1-01","MM-TRIPOD-BENRO-1":"MM-TRIPOD-BENRO-KH25PCN-01","MM-TRIPODLIBEC-3":"MM-TRIPOD-LIBEC-LX7-01","MM-TRIPOD-MBFOTO-4":"MM-TRIPOD-MBFOTO-ROADTRIP-01","MM-MONO-SMALLRIG364PRO-7":"MM-TRIPOD-SMALLRIG-MONO5565-01","MM-TRIPOD-SMALLRIG-6":"MM-TRIPOD-SMALLRIG-5876-01","MM-TRIPOD-ULANZI-U190-5":"MM-TRIPOD-ULANZI-U190PRO-01","MM-RODEG02-1":"MM-WMIC-RODE-GOII-01","MM-RODEG02-2":"MM-WMIC-RODE-GOII-02","MM-RODEPRO-1":"MM-WMIC-RODE-PRO-01","MM-RODEPRO-2":"MM-WMIC-RODE-PRO-02","MM-RODEPRO-3":"MM-WMIC-RODE-PRO-03","MM-RODEPRO-4":"MM-WMIC-RODE-PRO-04","MM-RODEPRO-5":"MM-WMIC-RODE-PRO-05","MM-RODEPRO-6":"MM-WMIC-RODE-PRO-06","MM-RODEPRO-7":"MM-WMIC-RODE-PRO-07","MM-RODEPRO-8":"MM-WMIC-RODE-PRO-08","MM-SENN-GW4-1":"MM-WMIC-SENN-GW4-01","MM-SENN-GW4-2":"MM-WMIC-SENN-GW4-02","MM-SENN-GW4-3":"MM-WMIC-SENN-GW4-03","MM-SENN-GW4-4":"MM-WMIC-SENN-GW4-04","MM-SENN-GW4-5":"MM-WMIC-SENN-GW4-05","MM-SENN-GW4-6":"MM-WMIC-SENN-GW4-06","MM-TRANS-HANDHELD-1":"MM-WMIC-SENN-HANDHELD-01","MM-ACCSOON-T-1":"MM-WVID-ACCSOON-CINEEYE2PRO-01"}'::jsonb;
  m_sub jsonb := '{"RODEGO2-1-T1":"MM-WMIC-RODE-GOII-01-TX1","RODEGO2-1-T2":"MM-WMIC-RODE-GOII-01-TX2","RODEGO2-1-R":"MM-WMIC-RODE-GOII-01-RX","RODEGO2-2-T1":"MM-WMIC-RODE-GOII-02-TX1","RODEGO2-2-T2":"MM-WMIC-RODE-GOII-02-TX2","RODEGO2-2-R":"MM-WMIC-RODE-GOII-02-RX","RODEPRO-1-T1":"MM-WMIC-RODE-PRO-01-TX1","RODEPRO-1-T2":"MM-WMIC-RODE-PRO-01-TX2","RODEPRO-1-R":"MM-WMIC-RODE-PRO-01-RX","RODEPRO-2-T1":"MM-WMIC-RODE-PRO-02-TX1","RODEPRO-2-T2":"MM-WMIC-RODE-PRO-02-TX2","RODEPRO-2-R":"MM-WMIC-RODE-PRO-02-RX","RODEPRO-3-T1":"MM-WMIC-RODE-PRO-03-TX1","RODEPRO-3-T2":"MM-WMIC-RODE-PRO-03-TX2","RODEPRO-3-R":"MM-WMIC-RODE-PRO-03-RX","RODEPRO-4-T1":"MM-WMIC-RODE-PRO-04-TX1","RODEPRO-4-T2":"MM-WMIC-RODE-PRO-04-TX2","RODEPRO-4-R":"MM-WMIC-RODE-PRO-04-RX","RODEPRO-5-T1":"MM-WMIC-RODE-PRO-05-TX1","RODEPRO-5-T2":"MM-WMIC-RODE-PRO-05-TX2","RODEPRO-5-R":"MM-WMIC-RODE-PRO-05-RX","RODEPRO-6-T1":"MM-WMIC-RODE-PRO-06-TX1","RODEPRO-6-T2":"MM-WMIC-RODE-PRO-06-TX2","RODEPRO-6-R":"MM-WMIC-RODE-PRO-06-RX","RODEPRO-7-T1":"MM-WMIC-RODE-PRO-07-TX1","RODEPRO-7-T2":"MM-WMIC-RODE-PRO-07-TX2","RODEPRO-7-R":"MM-WMIC-RODE-PRO-07-RX","RODEPRO-8-T1":"MM-WMIC-RODE-PRO-08-TX1","RODEPRO-8-T2":"MM-WMIC-RODE-PRO-08-TX2","RODEPRO-8-R":"MM-WMIC-RODE-PRO-08-RX"}'::jsonb;
  m_merge jsonb := '{"MM-ACCSOON-T-1":{"id":"MM-WVID-ACCSOON-CINEEYE2PRO-01-TX","parent":"MM-WVID-ACCSOON-CINEEYE2PRO-01","name":"Bộ phát (TX)"},"MM-ACCSOON-R-1":{"id":"MM-WVID-ACCSOON-CINEEYE2PRO-01-RX","parent":"MM-WVID-ACCSOON-CINEEYE2PRO-01","name":"Bộ thu (RX)"}}'::jsonb;
  m_name jsonb := '{"MM-BATT-LUMIX-BLK22-01":"Pin LUMIX 1","MM-BATT-LUMIX-BLK22-02":"Pin LUMIX 2","MM-BATT-LUMIX-BLK22-03":"Pin LUMIX 3","MM-BATT-LUMIX-BLK22-04":"Pin LUMIX 4","MM-BATT-LUMIX-BLK22-05":"Pin LUMIX 5","MM-BATT-LUMIX-BLK22-06":"Pin LUMIX 6","MM-BATT-LUMIX-BLK22-07":"Pin LUMIX 7","MM-BATT-LUMIX-BLK22-08":"Pin LUMIX 8","MM-BATT-SMALLRIG-VB99-01":"SMALLRIG 99","MM-BATT-SONY-NPF970-01":"NP-F970","MM-BATT-SONY-NPF970-02":"NP-F970","MM-BATT-SONY-NPF970-03":"NP-F970","MM-BATT-SONY-NPFV100-01":"Sony","MM-BATT-SONY-NPFV100-02":"Sony","MM-BATT-ZGCINE-V99-01":"ZGCINE V99","MM-BATT-ZGCINE-V99-02":"ZGCINE V99","MM-BATT-ZGCINE-V99-03":"ZGCINE V99","MM-BATT-ZGCINE-V99-04":"ZGCINE V99","MM-BATT-ZGCINE-X99-01":"ZGCINE X99","MM-CAM-BMD-FOCUSDEMAND-01":"Blackmagic Design Focus Demand","MM-CAM-BMD-FOCUSDEMAND-02":"Blackmagic Design Focus Demand","MM-CAM-BMD-STUDIO4K-01":"Black Magic Studio 4K","MM-CAM-BMD-STUDIO4K-02":"Black Magic Studio 4K","MM-CAM-BMD-ZOOMDEMAND-01":"Blackmagic Design Zoom Demand","MM-CAM-BMD-ZOOMDEMAND-02":"Blackmagic Design Zoom Demand","MM-CAM-LUMIX-S5-01":"Lumix s5","MM-CAM-LUMIX-S5IIX-01":"Lumix s5 IIx","MM-CAM-SONY-HANDYCAM4K-01":"Sony Handycam 4K","MM-CHARGE-KINGMA-BLK22X2-01":"Lumix (Dual)","MM-CHARGE-OEM-BLK22-01":"Lumix (Single)","MM-CHARGE-SANYO-AAAX4-01":"AAA (4 slot)","MM-CHARGE-SANYO-AAAX4-02":"AAA (4 slot)","MM-CHARGE-PANASONIC-AAAX4-01":"AAA (4 slot)","MM-CHARGE-POWEROWL-AAAX8-01":"AAA (8 slot)","MM-CHARGE-OEM-NPF-01":"NP","MM-CHARGE-RAVPOWER-NPFV-01":"Sony","MM-FILTER-HAIDA-CPLVND-01":"HAIDA CPL-VND","MM-GIMBAL-DJI-RS3PRO-01":"Ronin RS3 PRO","MM-LENS-LUMIX-G1442PZ-01":"Lumix G 14-42 PZ","MM-LENS-LUMIX-G75175PZ-01":"Lumix G 75-175 PZ","MM-LENS-LUMIX-S100-01":"Lumix 100","MM-LENS-LUMIX-S1635-01":"Lumix S Pro 16-35","MM-LENS-LUMIX-S24105-01":"Lumix 24-105","MM-LENS-LUMIX-S70300-01":"Lumix 70-300","MM-LIGHT-GODOX-200W-01":"Godox 200W","MM-LIGHT-ULANZI-60W-01":"Ulanzi 60","MM-LIGHT-ULANZI-60W-02":"Ulanzi 60","MM-LIGHT-ZHIYUN-100W-01":"Zhiyun 100W","MM-LIGHT-ZHIYUN-200W-01":"Zhiyun 200W","MM-LIGHT-ZHIYUN-200W-02":"Zhiyun 200W","MM-LINK-ELGATO-CAMLINK4K-01":"CamLink 4K","MM-MIC-RODE-NT3-01":"RODE Handheld NT3","MM-MIC-RODE-VIDEOMICPRO-01":"RODE VideoMic Pro","MM-MIC-SENAL-ENG18RL-01":"Senal ENG-18RL","MM-MIC-SENN-ME2-01":"Mic Val Sennheiser ME2-11","MM-MIC-SENN-ME2-02":"Mic Val Sennheiser ME2-11","MM-MIC-SHURE-MV7-01":"Shure MV7","MM-MIC-SHURE-MV7-02":"Shure MV7","MM-MON-FEELWORLD-7IN-01":"FEELWORLD","MM-MON-NEEWER-PROMPTER-01":"Neewer","MM-MON-VILTROX-DC550PRO-01":"Viltrox DC550 Pro","MM-MON-VILTROX-DC550PRO-02":"Viltrox DC550 Pro","MM-REC-ZOOM-H4N-01":"Zoom H4N","MM-REC-ZOOM-H6-01":"Zoom H6","MM-REC-ZOOM-H6-02":"Zoom H6","MM-REC-ZOOM-H6-03":"Zoom H6","MM-SLIDER-YCONION-CHOCOLATESE20-01":"YC Onion Chocolate SE Motorized 20cm","MM-TRIPOD-BENRO-A550FN1-01":"Benro Mini Tripod A550FN1","MM-TRIPOD-BENRO-KH25PCN-01":"Benro KH25PCN","MM-TRIPOD-LIBEC-LX7-01":"Libec LX7","MM-TRIPOD-MBFOTO-ROADTRIP-01":"MBFOTO RoadTrip Aluminum","MM-TRIPOD-SMALLRIG-MONO5565-01":"SmallRig 5565 (MONOPOD)","MM-TRIPOD-SMALLRIG-5876-01":"SmallRig 5876","MM-TRIPOD-ULANZI-U190PRO-01":"Ulanzi U190 Pro","MM-WMIC-RODE-GOII-01":"RODE Wireless GO II","MM-WMIC-RODE-GOII-02":"RODE Wireless GO II","MM-WMIC-RODE-PRO-01":"RODE Wireless PRO","MM-WMIC-RODE-PRO-02":"RODE Wireless PRO","MM-WMIC-RODE-PRO-03":"RODE Wireless PRO","MM-WMIC-RODE-PRO-04":"RODE Wireless PRO","MM-WMIC-RODE-PRO-05":"RODE Wireless PRO","MM-WMIC-RODE-PRO-06":"RODE Wireless PRO","MM-WMIC-RODE-PRO-07":"RODE Wireless PRO","MM-WMIC-RODE-PRO-08":"RODE Wireless PRO","MM-WMIC-SENN-GW4-01":"Sennheiser GW4 (R+T)","MM-WMIC-SENN-GW4-02":"Sennheiser GW4 (R+T)","MM-WMIC-SENN-GW4-03":"Sennheiser GW4 (R+T)","MM-WMIC-SENN-GW4-04":"Sennheiser GW4 (R+T)","MM-WMIC-SENN-GW4-05":"Sennheiser GW4 (R+T)","MM-WMIC-SENN-GW4-06":"Sennheiser GW4 (R+T)","MM-WMIC-SENN-HANDHELD-01":"Senheiser (handheld)","MM-WVID-ACCSOON-CINEEYE2PRO-01":"Accsoon CineEye 2 PRO"}'::jsonb;
  v_sub_type text;
  v_subs jsonb;
  v_health text;
  n_merge integer := 0;
  v_missing text[];
  v_clash text[];
  v_new jsonb;
  r record;
  n_eq integer;
  n_sub integer := 0;
  n_proj integer;
begin
  lock table public.equipment, public.projects in share row exclusive mode;

  -- Mã cũ không còn, mà mã mới cũng chưa có -> bảng đổi mã có dòng sai
  select array_agg(k) into v_missing
    from jsonb_object_keys(m_eq) k
   where not exists (select 1 from public.equipment where id = k)
     and not exists (select 1 from public.equipment where id = m_eq->>k);
  if v_missing is not null then
    raise exception 'Không tìm thấy các mã cũ sau trong kho: %', v_missing;
  end if;

  -- Mã cũ vẫn còn mà mã mới đã bị 1 máy khác chiếm
  select array_agg(x.value) into v_clash
    from jsonb_each_text(m_eq) x
   where exists (select 1 from public.equipment where id = x.key)
     and exists (select 1 from public.equipment where id = x.value);
  if v_clash is not null then
    raise exception 'Mã mới đã được dùng cho máy khác: %', v_clash;
  end if;

  -- 1. Bảng thiết bị
  update public.equipment e
     set id = m_eq->>e.id,
         "legacyId" = coalesce(e."legacyId", e.id)
   where m_eq ? e.id;
  get diagnostics n_eq = row_count;

  -- Tên thiết bị theo bảng đổi mã
  update public.equipment e
     set name = m_name->>e.id
   where m_name ? e.id and e.name is distinct from m_name->>e.id;

  -- 2. Thiết bị con (cột subDevices có thể là jsonb / json / text)
  select data_type into v_sub_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'equipment' and column_name = 'subDevices';

  for r in
    select id, "subDevices"::text::jsonb as subs
      from public.equipment
     where "subDevices" is not null and "subDevices"::text not in ('', 'null', '[]')
  loop
    continue when jsonb_typeof(r.subs) <> 'array';
    continue when not exists (select 1 from jsonb_array_elements(r.subs) s where m_sub ? (s->>'id'));

    select jsonb_agg(
             case when m_sub ? (s->>'id')
                  then s || jsonb_build_object('id', m_sub->>(s->>'id'), 'legacyId', s->>'id')
                  else s end
             order by o)
      into v_new
      from jsonb_array_elements(r.subs) with ordinality as t(s, o);

    execute format('update public.equipment set "subDevices" = ($1)::text::%s where id = $2', v_sub_type)
      using v_new, r.id;
    n_sub := n_sub + 1;
  end loop;

  -- 2b. Gộp máy cũ vào bộ: máy đó thành thiết bị con của máy mẹ, rồi xóa dòng máy cũ
  for r in select key as old_id, value as v from jsonb_each(m_merge) loop
    select "subDevices"::text::jsonb into v_subs from public.equipment where id = r.v->>'parent';
    if not found then
      raise exception 'Không tìm thấy máy mẹ % để gộp %', r.v->>'parent', r.old_id;
    end if;
    if v_subs is null or jsonb_typeof(v_subs) <> 'array' then v_subs := '[]'::jsonb; end if;
    continue when exists (select 1 from jsonb_array_elements(v_subs) s where s->>'id' = r.v->>'id');

    if exists (select 1 from public.equipment where id = r.old_id and "currentProject" is not null) then
      raise exception 'Máy % đang ở dự án, hãy nhận trả trước khi gộp', r.old_id;
    end if;
    select coalesce("healthStatus", 'GOOD') into v_health
      from public.equipment where id in (r.old_id, r.v->>'parent')
     order by (id = r.old_id) desc limit 1;

    v_subs := v_subs || jsonb_build_array(jsonb_build_object(
      'id', r.v->>'id', 'name', r.v->>'name', 'healthStatus', v_health, 'legacyId', r.old_id));
    execute format('update public.equipment set "subDevices" = ($1)::text::%s where id = $2', v_sub_type)
      using v_subs, r.v->>'parent';

    if not (m_eq ? r.old_id) then
      -- mã cũ của máy bị gộp vẫn tìm được qua máy mẹ
      update public.equipment
         set "legacyId" = concat_ws(', ', nullif("legacyId", ''), r.old_id)
       where id = r.v->>'parent' and coalesce("legacyId", '') not like '%' || r.old_id || '%';
      delete from public.equipment where id = r.old_id;
    end if;
    n_merge := n_merge + 1;
  end loop;

  -- 3. Danh sách món của mọi dự án (kể cả lịch sử đã trả)
  update public.projects p
     set items = (
           select jsonb_agg(
                    case when m_eq ? (i->>'id')
                         then i || jsonb_build_object('id', m_eq->>(i->>'id'), 'legacyId', i->>'id')
                         when m_merge ? (i->>'id')
                         then i || jsonb_build_object('id', m_merge->(i->>'id')->>'parent', 'legacyId', i->>'id')
                         else i end
                    order by o)
             from jsonb_array_elements(p.items) with ordinality as t(i, o))
   where jsonb_typeof(p.items) = 'array'
     and exists (select 1 from jsonb_array_elements(p.items) i where m_eq ? (i->>'id') or m_merge ? (i->>'id'));
  get diagnostics n_proj = row_count;

  raise notice 'Đã đổi mã % máy, cập nhật thiết bị con của % máy, gộp % máy vào bộ, cập nhật % dự án.', n_eq, n_sub, n_merge, n_proj;
end;
$$;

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

notify pgrst, 'reload schema';
