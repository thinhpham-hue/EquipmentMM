// Danh sách danh mục thiết bị dùng chung cho: sắp xếp kho, bộ lọc, form thêm/sửa.
// Thứ tự trong mảng = thứ tự ưu tiên khi sắp xếp.
export const EQUIPMENT_CATEGORIES = [
  { value: 'Camera', label: 'Camera' },
  { value: 'Lens', label: 'Lens (Ống kính)' },
  { value: 'Battery', label: 'Battery (Pin)' },
  { value: 'Mic Wireless', label: 'Mic Wireless' },
  { value: 'Mic', label: 'Mic (Microphone)' },
  { value: 'Sound Recorder', label: 'Sound Recorder' },
  { value: 'Lighting', label: 'Lighting (Đèn)' },
  { value: 'Monitor', label: 'Monitor (Màn hình)' },
  { value: 'Wireless Video', label: 'Wireless Video' },
  { value: 'Gimbal', label: 'Gimbal & Grip' },
  { value: 'Tripod', label: 'Tripod' },
  { value: 'Slider', label: 'Slider' },
  { value: 'Dock Charge', label: 'Dock Charge' },
  { value: 'Filter', label: 'Filter & Phụ kiện' },
  { value: 'CamLink', label: 'CamLink' }
];

const CATEGORY_ORDER = Object.fromEntries(EQUIPMENT_CATEGORIES.map((c, i) => [c.value, i + 1]));

export const getCategoryOrder = (cat) => CATEGORY_ORDER[cat] || 99;

export const SD_CAPACITIES = [
  { value: '32GB', label: '32 GB (Audio)' },
  { value: '64GB', label: '64 GB' },
  { value: '128GB', label: '128 GB' },
  { value: '256GB', label: '256 GB' },
  { value: '512GB', label: '512 GB' }
];

// Tình trạng thiết bị (chỉ chọn được ở form Sửa; thêm mới luôn là GOOD)
export const HEALTH_STATUSES = [
  { value: 'GOOD', label: 'Tốt (100%)' },
  { value: 'DAMAGED', label: 'Hư / Lỗi' },
  { value: 'MAINTENANCE', label: 'Bảo Hành' },
  { value: 'INCOMPLETE', label: 'Thiếu Phụ Kiện' }
];

export const EMPTY_EQ_FORM ={ id: '', category: 'Camera', name: '', healthStatus: 'GOOD', note: '', subDevices: [] };

export const FORM_INPUT_CLASS =
  'w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500';

export const HEALTH_LABELS = {
  GOOD: 'Tốt',
  DAMAGED: 'Hư / Lỗi',
  MAINTENANCE: 'Bảo hành',
  INCOMPLETE: 'Thiếu phụ kiện'
};

// Màu theo tình trạng: đỏ cho hư/lỗi, vàng cam cho bảo hành và thiếu phụ kiện
export const healthTone = (h) => (!h || h === 'GOOD' ? null : h === 'DAMAGED' ? 'bad' : 'warn');

export const categoryLabel = (cat) => EQUIPMENT_CATEGORIES.find((c) => c.value === cat)?.label || cat || 'Khác';
