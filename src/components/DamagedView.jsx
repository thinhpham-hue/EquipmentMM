import React from 'react';
import { isHealthy, isAvailable, getGroupPrefix } from '../utils/Helpers';
import { HEALTH_LABELS, healthTone, categoryLabel } from '../utils/constants';

const TONE_CHIP = {
  bad: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  warn: 'bg-amber-400/20 text-amber-300 border-amber-400/30'
};

// Trang Hư hỏng: thiết bị và thẻ nhớ không ở tình trạng Tốt. Các món này không kéo vào dự án được.
export default function DamagedView({ equipmentList, sdCardList, onFixed, onEditEquipment, onSdStatus, getProjectName }) {
  const rows = [
    ...equipmentList.filter((equipment) => !isHealthy(equipment)).map((equipment) => ({ kind: 'equipment', item: equipment, name: equipment.name, categoryText: categoryLabel(equipment.category) })),
    ...sdCardList.filter((card) => !isHealthy(card)).map((card) => ({ kind: 'sdCard', item: card, name: `Thẻ nhớ ${card.capacity || ''}`.trim(), categoryText: 'Thẻ nhớ' }))
  ];

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl flex flex-col min-h-0 overflow-hidden flex-1">
      <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
        <h2 className="font-extrabold text-white text-[15px]">Thiết bị cần xử lý</h2>
        <span className="text-[11px] text-slate-400">Các món ở đây không kéo vào dự án được cho tới khi đánh dấu sửa xong.</span>
      </div>
      <div className="flex-1 overflow-auto p-3 min-h-0">
        {rows.length === 0 ? (
          <div className="text-center text-slate-500 text-xs py-16 border border-dashed border-slate-800 rounded-xl">
            <b className="block text-slate-300 text-sm mb-1">Không có thiết bị nào cần xử lý</b>
            Món bị báo lỗi khi nhận trả sẽ xuất hiện ở đây.
          </div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-left text-[10.5px] uppercase tracking-wider text-slate-500">
                <th className="px-2 py-2 font-semibold">Mã</th>
                <th className="px-2 py-2 font-semibold">Thiết bị</th>
                <th className="px-2 py-2 font-semibold">Danh mục</th>
                <th className="px-2 py-2 font-semibold">Tình trạng</th>
                <th className="px-2 py-2 font-semibold">Ghi chú</th>
                <th className="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ kind, item, name, categoryText }) => {
                const tone = healthTone(item.healthStatus);
                return (
                  <tr key={`${kind}-${item.id}`} className="border-t border-slate-800 align-middle">
                    <td className="px-2 py-2.5 font-mono text-[11px] text-blue-400 whitespace-nowrap">{item.id}</td>
                    <td className="px-2 py-2.5 text-slate-100">
                      {name}
                      {!isAvailable(item.status) && (
                        <span className="ml-1.5 px-1.5 py-px rounded text-[10px] font-bold bg-slate-800 text-slate-300">
                          Ở: {getProjectName(item.currentProject)}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-slate-300 whitespace-nowrap">{categoryText}</td>
                    <td className="px-2 py-2.5">
                      <span className={`px-1.5 py-px rounded text-[10px] font-bold border whitespace-nowrap ${TONE_CHIP[tone]}`}>
                        {HEALTH_LABELS[item.healthStatus] || item.healthStatus}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-slate-400 min-w-[200px]">{item.note || '—'}</td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap">
                      {(kind === 'equipment' || onSdStatus) && (
                        <button
                          type="button"
                          onClick={() => (kind === 'equipment' ? onEditEquipment(item) : onSdStatus(getGroupPrefix(item.id), [item.id]))}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 hover:text-white mr-1.5"
                        >
                          Sửa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onFixed(kind, item)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold hover:bg-emerald-500 hover:text-emerald-950"
                      >
                        {item.healthStatus === 'LOST' ? 'Đã tìm thấy' : 'Đã sửa xong'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
