import React from 'react';

// Thanh trên cùng: logo, chuyển trang (Mượn / Trả, Hư hỏng), thêm thiết bị / thẻ nhớ, tải lại dữ liệu.
export default function Header({ view, setView, damagedCount, setModalType, loadAllDataFromSupabase }) {
  const renderNavButton = (key, label, extra) => (
    <button
      type="button"
      onClick={() => setView(key)}
      aria-current={view === key ? 'page' : undefined}
      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all ${
        view === key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
      }`}
    >
      {label}
      {extra}
    </button>
  );

  return (
    <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center gap-3 flex-shrink-0 z-20">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-blue-500/20 flex-shrink-0">
          <i className="fa-solid fa-film"></i>
        </div>
        <h1 className="hidden sm:block font-extrabold text-slate-100 text-sm tracking-wide">MEDIA MICE</h1>
      </div>

      <nav className="flex gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1" aria-label="Trang">
        {renderNavButton('work', 'Mượn / Trả')}
        {renderNavButton(
          'damaged',
          'Hư hỏng',
          damagedCount > 0 && (
            <span className={`px-1.5 rounded-full text-[10px] ${view === 'damaged' ? 'bg-white/25' : 'bg-rose-500/20 text-rose-300'}`}>
              {damagedCount}
            </span>
          )
        )}
      </nav>

      <div className="flex-1"></div>

      <button
        onClick={() => setModalType('EQUIPMENT_ADD')}
        className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5"
      >
        <i className="fa-solid fa-plus text-[10px]"></i>
        <span className="hidden md:inline">Thiết bị</span>
      </button>
      <button
        onClick={() => setModalType('SD')}
        className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5"
      >
        <i className="fa-solid fa-sd-card text-[10px]"></i>
        <span className="hidden md:inline">Thẻ nhớ</span>
      </button>
      <button
        onClick={loadAllDataFromSupabase}
        title="Tải lại dữ liệu từ máy chủ"
        aria-label="Tải lại dữ liệu từ máy chủ"
        className="bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white p-2 rounded-lg text-xs border border-slate-700"
      >
        <i className="fa-solid fa-rotate-left"></i>
      </button>
    </header>
  );
}
