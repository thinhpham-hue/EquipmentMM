// Danh sách danh mục thiết bị dùng chung cho: sắp xếp kho, bộ lọc, form thêm/sửa.
// Thứ tự trong mảng = thứ tự ưu tiên khi sắp xếp.
export const EQUIPMENT_CATEGORIES = [
  { value: 'Camera', label: 'Camera', code: 'CAM' },
  { value: 'Lens', label: 'Lens (Ống kính)', code: 'LENS' },
  { value: 'Battery', label: 'Battery (Pin)', code: 'BATT' },
  { value: 'Mic Wireless', label: 'Mic Wireless', code: 'WMIC' },
  { value: 'Mic', label: 'Mic (Microphone)', code: 'MIC' },
  { value: 'Sound Recorder', label: 'Sound Recorder', code: 'REC' },
  { value: 'Lighting', label: 'Lighting (Đèn)', code: 'LIGHT' },
  // Chân đèn: đặt cạnh Lighting để trong kho nằm ngay dưới đèn. VD: MM-STAND-GODOX-280CS-01
  {
    value: 'Light Stand',
    label: 'Light Stand (Chân đèn)',
    code: 'STAND',
    modelHint: 'VD: 280CS, 1004BAC, C-Stand 40'
  },
  // Softbox / dome / tản sáng gắn đèn. VD: MM-SOFT-GODOX-QRP90-01
  {
    value: 'Softbox',
    label: 'Softbox (Tản sáng)',
    code: 'SOFT',
    modelHint: 'VD: QR-P90, Light Dome II, SB-UBW 120'
  },
  { value: 'Monitor', label: 'Monitor (Màn hình)', code: 'MON' },
  { value: 'Wireless Video', label: 'Wireless Video', code: 'WVID' },
  { value: 'Gimbal', label: 'Gimbal & Grip', code: 'GIMBAL' },
  { value: 'Tripod', label: 'Tripod', code: 'TRIPOD' },
  { value: 'Slider', label: 'Slider', code: 'SLIDER' },
  { value: 'Dock Charge', label: 'Dock Charge', code: 'CHARGE' },
  { value: 'Filter', label: 'Filter & Phụ kiện', code: 'FILTER' },
  { value: 'CamLink', label: 'CamLink', code: 'LINK' },
  // Cáp: MODEL = đầu A + TO + đầu B, VD: MM-CABLE-SMALLRIG-HDMITOMICROHDMI-01
  {
    value: 'Cable',
    label: 'Cable (Dây cáp)',
    code: 'CABLE',
    modelHint: 'VD: USB-C to USB-C, HDMI to Micro HDMI, XLR to 3.5'
  }
];

export const categoryModelHint = (category) =>
  EQUIPMENT_CATEGORIES.find((option) => option.value === category)?.modelHint || 'VD: S5 IIX, BLK22, RoadTrip';

export const categoryCode = (category) => EQUIPMENT_CATEGORIES.find((option) => option.value === category)?.code || '';

// Mã hãng dùng trong mã thiết bị (xem docs/quy-tac-ma-thiet-bi.md). Hãng lấy theo chữ in trên máy.
// Hãng chưa có trong danh sách vẫn gõ được, app tự chuyển thành chữ in hoa không dấu.
export const BRANDS = [
  { code: 'LUMIX', label: 'Panasonic Lumix' },
  { code: 'PANASONIC', label: 'Panasonic' },
  { code: 'SONY', label: 'Sony' },
  { code: 'CANON', label: 'Canon' },
  { code: 'NIKON', label: 'Nikon' },
  { code: 'BMD', label: 'Blackmagic Design' },
  { code: 'DJI', label: 'DJI' },
  { code: 'RODE', label: 'RODE' },
  { code: 'SENN', label: 'Sennheiser' },
  { code: 'SHURE', label: 'Shure' },
  { code: 'SENAL', label: 'Senal' },
  { code: 'ZOOM', label: 'Zoom' },
  { code: 'GODOX', label: 'Godox' },
  { code: 'ZHIYUN', label: 'Zhiyun' },
  { code: 'ULANZI', label: 'Ulanzi' },
  { code: 'SMALLRIG', label: 'SmallRig' },
  { code: 'BENRO', label: 'Benro' },
  { code: 'LIBEC', label: 'Libec' },
  { code: 'MBFOTO', label: 'MBFoto' },
  { code: 'YCONION', label: 'YC Onion' },
  { code: 'ACCSOON', label: 'Accsoon' },
  { code: 'VILTROX', label: 'Viltrox' },
  { code: 'FEELWORLD', label: 'Feelworld' },
  { code: 'NEEWER', label: 'Neewer' },
  { code: 'HAIDA', label: 'Haida' },
  { code: 'ZGCINE', label: 'ZGCine' },
  { code: 'ELGATO', label: 'Elgato' },
  { code: 'KINGMA', label: 'KingMa' },
  { code: 'POWEROWL', label: 'Powerowl' },
  { code: 'RAVPOWER', label: 'RAVPower' },
  { code: 'SANYO', label: 'Sanyo' },
  { code: 'PISEN', label: 'Pisen' },
  { code: 'OEM', label: 'Không rõ hãng' }
];

// Vai trò thiết bị con -> hậu tố mã. VD: MM-WMIC-RODE-PRO-01-TX1
export const SUB_ROLES = [
  { code: 'TX1', label: 'Bộ phát 1' },
  { code: 'TX2', label: 'Bộ phát 2' },
  { code: 'TX3', label: 'Bộ phát 3' },
  { code: 'RX', label: 'Bộ thu' },
  { code: 'RX2', label: 'Bộ thu 2' }
];

const CATEGORY_ORDER = Object.fromEntries(EQUIPMENT_CATEGORIES.map((option, index) => [option.value, index + 1]));

export const getCategoryOrder = (category) => CATEGORY_ORDER[category] || 99;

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
  { value: 'INCOMPLETE', label: 'Thiếu Phụ Kiện' },
  { value: 'LOST', label: 'Thất lạc' }
];

// Thẻ nhớ không có "thiếu phụ kiện"
export const SD_HEALTH_STATUSES = HEALTH_STATUSES.filter((status) => status.value !== 'INCOMPLETE');

export const EMPTY_EQUIPMENT_FORM ={ id: '', category: 'Camera', name: '', healthStatus: 'GOOD', note: '', subDevices: [] };

export const FORM_INPUT_CLASS =
  'w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500';

export const HEALTH_LABELS = {
  GOOD: 'Tốt',
  DAMAGED: 'Hư / Lỗi',
  MAINTENANCE: 'Bảo hành',
  INCOMPLETE: 'Thiếu phụ kiện',
  LOST: 'Thất lạc'
};

// Màu theo tình trạng: đỏ cho hư/lỗi và thất lạc, vàng cam cho bảo hành và thiếu phụ kiện
export const healthTone = (healthStatus) => (!healthStatus || healthStatus === 'GOOD' ? null : healthStatus === 'DAMAGED' || healthStatus === 'LOST' ? 'bad' : 'warn');

export const categoryLabel = (category) => EQUIPMENT_CATEGORIES.find((option) => option.value === category)?.label || category || 'Khác';
