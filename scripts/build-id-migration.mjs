// Đọc bảng đổi mã docs/doi-ma-thiet-bi.csv (sau khi đã duyệt/sửa trong Excel) và sinh ra
// supabase/migrate_equipment_ids.sql để chạy trong Supabase > SQL Editor.
//
//   node scripts/build-id-migration.mjs
//
// Script kiểm tra: mã mới đúng quy tắc, không trùng, mã thiết bị con khớp mã máy mẹ.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvPath = join(root, 'docs', 'doi-ma-thiet-bi.csv');
const outPath = join(root, 'supabase', 'migrate_equipment_ids.sql');

const MAIN_RE = /^MM-[A-Z]+-[A-Z0-9]+-[A-Z0-9]+-\d{2,}$/;
const SUB_RE = /^-(TX\d+|RX\d*|[A-Z0-9]+)$/;

// CSV đơn giản có hỗ trợ ngoặc kép. Excel bản tiếng Việt có thể lưu bằng dấu ';'.
function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const separator = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { cell += '"'; index++; }
      else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"') quoted = true;
    else if (character === separator) { row.push(cell); cell = ''; }
    else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += character;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((csvRow) => csvRow.some((cellText) => cellText.trim()));
}

const rows = parseCsv(readFileSync(csvPath, 'utf8'));
const header = rows.shift().map((heading) => heading.trim());
const columnIndex = (name) => {
  const index = header.indexOf(name);
  if (index < 0) throw new Error(`Thiếu cột "${name}" trong ${csvPath}`);
  return index;
};
const [oldIdColumn, newIdColumn, parentColumn, nameColumn] = [columnIndex('Mã cũ'), columnIndex('Mã mới'), columnIndex('Thuộc máy mẹ'), columnIndex('Tên thiết bị')];

// equipmentMap: mã máy cũ -> mã mới. subMap: mã thiết bị con cũ -> mã mới.
// mergeMap: 1 MÁY cũ (mã bắt đầu bằng MM-) trở thành thiết bị con của 1 bộ, VD Accsoon T-1 + R-1
//           gộp thành bộ CINEEYE2PRO-01 có -TX và -RX. nameMap: mã mới -> tên thiết bị theo bảng.
const equipmentMap = {}, subMap = {}, mergeMap = {}, nameMap = {}, errors = [], seen = new Set();
const cleanName = (text) => (text || '').replace(/^[\s└]+/, '').trim();
for (const [rowIndex, row] of rows.entries()) {
  const line = rowIndex + 2;
  const oldId = (row[oldIdColumn] || '').trim();
  const newId = (row[newIdColumn] || '').trim().toUpperCase();
  const parent = (row[parentColumn] || '').trim().toUpperCase();
  if (!oldId || !newId) { errors.push(`Dòng ${line}: thiếu mã cũ hoặc mã mới`); continue; }
  if (seen.has(newId)) errors.push(`Dòng ${line}: mã mới ${newId} bị trùng`);
  seen.add(newId);

  if (parent) {
    if (!MAIN_RE.test(parent)) errors.push(`Dòng ${line}: mã máy mẹ ${parent} sai quy tắc`);
    if (!newId.startsWith(parent) || !SUB_RE.test(newId.slice(parent.length)))
      errors.push(`Dòng ${line}: mã thiết bị con ${newId} phải là <mã máy mẹ>-TX1/-TX2/-RX`);
    if (oldId.startsWith('MM-')) mergeMap[oldId] = { id: newId, parent, name: cleanName(row[nameColumn]) };
    else subMap[oldId] = newId;
  } else {
    if (!MAIN_RE.test(newId)) errors.push(`Dòng ${line}: mã mới ${newId} sai quy tắc MM-LOẠI-HÃNG-MODEL-SỐ`);
    equipmentMap[oldId] = newId;
    if (cleanName(row[nameColumn])) nameMap[newId] = cleanName(row[nameColumn]);
  }
}
// Mã máy mẹ ở dòng thiết bị con phải là mã mới của 1 máy trong bảng
const mainNewIds = new Set(Object.values(equipmentMap));
rows.forEach((row, rowIndex) => {
  const parent = (row[parentColumn] || '').trim().toUpperCase();
  if (parent && !mainNewIds.has(parent)) errors.push(`Dòng ${rowIndex + 2}: máy mẹ ${parent} không có trong cột Mã mới`);
});

if (errors.length) {
  console.error(`Có ${errors.length} lỗi, chưa sinh file SQL:\n- ` + errors.join('\n- '));
  process.exit(1);
}

const jsonbLiteral = (object) => `'${JSON.stringify(object).replace(/'/g, "''")}'::jsonb`;

const sql = `-- =====================================================================
-- ĐỔI MÃ THIẾT BỊ CŨ SANG QUY TẮC MỚI
-- File được sinh tự động từ docs/doi-ma-thiet-bi.csv bằng scripts/build-id-migration.mjs.
-- Đừng sửa tay: sửa file CSV rồi chạy lại script.
--
-- Chạy SAU file equipment_ids.sql. Cả khối chạy trong 1 transaction: lỗi ở đâu thì
-- không có gì bị đổi. Chạy lại lần 2 cũng an toàn (máy đã đổi sẽ được bỏ qua).
--
-- Đổi: ${Object.keys(equipmentMap).length} máy, ${Object.keys(subMap).length} thiết bị con, gộp ${Object.keys(mergeMap).length} máy vào bộ.
-- Tên thiết bị cũng được cập nhật theo cột "Tên thiết bị" trong bảng.
-- Mã cũ được lưu vào cột "legacyId" (máy), "legacyId" trong thiết bị con và trong
-- danh sách món của dự án, để vẫn tra được theo nhãn cũ.
-- =====================================================================

alter table public.equipment add column if not exists "legacyId" text;

do $$
declare
  m_eq  jsonb := ${jsonbLiteral(equipmentMap)};
  m_sub jsonb := ${jsonbLiteral(subMap)};
  m_merge jsonb := ${jsonbLiteral(mergeMap)};
  m_name jsonb := ${jsonbLiteral(nameMap)};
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

notify pgrst, 'reload schema';
`;

// Số lớn nhất đã dành cho từng model -> giữ chỗ trong bộ đếm của hàm cấp mã
const reserved = {};
for (const id of Object.values(equipmentMap)) {
  const match = /^(.*)-(\d+)$/.exec(id);
  reserved[match[1]] = Math.max(reserved[match[1]] || 0, parseInt(match[2], 10));
}
const reserveSql =
  `insert into public.equipment_id_counters (prefix, last_number) values
` +
  Object.entries(reserved)
    .sort()
    .map(([prefix, lastNumber]) => `  ('${prefix}', ${lastNumber})`)
    .join(',\n') +
  `
on conflict (prefix) do update set last_number = greatest(public.equipment_id_counters.last_number, excluded.last_number);`;

const idsPath = join(root, 'supabase', 'equipment_ids.sql');
const idsSql = readFileSync(idsPath, 'utf8').replace(
  /-- BEGIN RESERVED[\s\S]*?-- END RESERVED/,
  `-- BEGIN RESERVED
${reserveSql}
-- END RESERVED`
);
writeFileSync(idsPath, idsSql, 'utf8');

writeFileSync(outPath, sql.replace("notify pgrst, 'reload schema';", `${reserveSql}

notify pgrst, 'reload schema';`), 'utf8');
console.log(`Đã sinh ${outPath}: ${Object.keys(equipmentMap).length} máy, ${Object.keys(subMap).length} thiết bị con.`);
