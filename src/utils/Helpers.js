// Phần mã trước số thứ tự cuối, dùng để gom các thiết bị cùng loại.
// VD: MM-BATTERY-LUMIX-3 -> MM-BATTERY-LUMIX
export const getGroupPrefix = (id) => (id || '').replace(/-\d+$/, '');

export const getTrailingNumber = (text) => {
  if (!text) return 0;
  const match = text.match(/-(\d+)$/);
  return match ? parseInt(match[1], 10) : 0;
};

// Dữ liệu cũ có thể lưu status dạng true / 'true' / 'AVAILABLE'. Code mới luôn ghi boolean.
export const isAvailable = (status) => status === true || status === 'true' || status === 'AVAILABLE';

// Ngày hôm nay theo giờ máy (YYYY-MM-DD). Không dùng toISOString() vì nó trả về ngày UTC,
// ở Việt Nam (UTC+7) trước 7h sáng sẽ bị lùi 1 ngày.
export const todayLocal = () => {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

// Tốc độ thẻ nhớ: ưu tiên cột `speed` nếu có, nếu không thì đọc từ mã (VD: MM-SD-256GB-V60-3 -> V60)
export const getSdSpeed = (card) => {
  if (card?.speed) return String(card.speed).toUpperCase();
  const match = card?.id?.match(/(?:^|-)(V\d{2})(?:-|$)/i);
  return match ? match[1].toUpperCase() : null;
};

export const parseSubDevices = (subDevices) => {
  if (Array.isArray(subDevices)) return subDevices;
  if (typeof subDevices === 'string') {
    try {
      const parsed = JSON.parse(subDevices);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

// Trả về true nếu có mã thiết bị con bị trùng
export const hasDuplicateSubIds = (subDevices) => {
  const ids = (subDevices || []).map((subDevice) => (subDevice.id || '').trim()).filter(Boolean);
  return new Set(ids).size !== ids.length;
};

// Gom các thẻ có số thứ tự liên tiếp thành dải. Dải từ minRun thẻ trở lên trả về
// { type: 'range', items }, còn lại trả từng thẻ { type: 'single', item }.
// Đầu vào phải cùng tiền tố và đã sắp xếp theo số đuôi tăng dần.
export const groupConsecutiveRuns = (items, minRun = 3) => {
  const runs = [];
  items.forEach((item) => {
    const last = runs[runs.length - 1];
    const itemNumber = getTrailingNumber(item.id);
    if (last && itemNumber === getTrailingNumber(last[last.length - 1].id) + 1) last.push(item);
    else runs.push([item]);
  });
  return runs.flatMap((run) =>
    run.length >= minRun ? [{ type: 'range', items: run }] : run.map((item) => ({ type: 'single', item }))
  );
};

// Tình trạng thiết bị/thẻ: thiếu dữ liệu coi như Tốt
export const isHealthy = (item) => (item?.healthStatus || 'GOOD') === 'GOOD';

// Chỉ cho mượn món đang trong kho VÀ đang ở tình trạng Tốt
export const canBorrow = (item) => Boolean(item) && isAvailable(item.status) && isHealthy(item);

// [1,2,3,5,7,8] -> [[1,3],[5,5],[7,8]]
export const numberRanges = (numbers) => {
  const ranges = [];
  [...numbers].sort((left, right) => left - right).forEach((number) => {
    const last = ranges[ranges.length - 1];
    if (last && number === last[1] + 1) last[1] = number;
    else ranges.push([number, number]);
  });
  return ranges;
};

export const rangeText = ([rangeStart, rangeEnd]) => (rangeStart === rangeEnd ? `${rangeStart}` : `${rangeStart} ➔ ${rangeEnd}`);

// Danh sách món của dự án -> mỗi món 1 dòng. Gói thẻ SD_PACK (dữ liệu cũ) được tách thành từng thẻ.
export const flattenProjectItems = (items) =>
  (items || []).flatMap((item) =>
    item.itemType === 'SD_PACK'
      ? (item.cards || []).map((card) => ({ id: card.id, name: `Thẻ ${card.id}`, capacity: card.capacity, itemType: 'SD_CARD', status: item.status }))
      : [item]
  );

// "12, 15-17" -> Set {12, 15, 16, 17}
export const parseCardNumbers = (text) => {
  const numbers = new Set();
  (text || '')
    .split(/[\s,;]+/)
    .filter(Boolean)
    .forEach((part) => {
      const match = part.match(/^(\d+)(?:-(\d+))?$/);
      if (!match) return;
      const first = Number(match[1]);
      const second = match[2] ? Number(match[2]) : first;
      for (let number = Math.min(first, second); number <= Math.max(first, second); number++) numbers.add(number);
    });
  return numbers;
};

// ---- Mã thiết bị theo quy tắc MM-LOẠI-HÃNG-MODEL-SỐ (docs/quy-tac-ma-thiet-bi.md) ----

// Chữ in hoa, bỏ dấu tiếng Việt, chỉ giữ A-Z và 0-9. VD: "Lumix 24/105" -> "LUMIX24105"
export const toCodePart = (text) =>
  (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

export const EQUIPMENT_ID_PATTERN = /^MM-([A-Z]+)-([A-Z0-9]+)-([A-Z0-9]+)-(\d{2,})$/;

// Tách mã theo quy tắc -> { cat, brand, model, num } hoặc null nếu là mã cũ
export const parseEquipmentId = (id) => {
  const match = EQUIPMENT_ID_PATTERN.exec(id || '');
  return match ? { category: match[1], brand: match[2], model: match[3], number: parseInt(match[4], 10) } : null;
};

// Số kế tiếp ước tính trên máy (số chính thức do máy chủ cấp khi lưu)
export const nextLocalNumber = (equipmentList, prefix) =>
  equipmentList.reduce((max, equipment) => {
    const parsed = parseEquipmentId(equipment.id);
    return parsed && `MM-${parsed.category}-${parsed.brand}-${parsed.model}` === prefix ? Math.max(max, parsed.number) : max;
  }, 0) + 1;

export const padNumber = (number) => String(number).padStart(2, '0');
