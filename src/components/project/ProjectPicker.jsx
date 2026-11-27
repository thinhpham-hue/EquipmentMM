import React, { useEffect, useMemo, useRef, useState } from 'react';

const formatDate = (date) => (date ? date.split('-').reverse().join('/') : '--');
const borrowedCount = (project) =>
  (project.items || []).reduce((total, item) => total + (item.status !== 'BORROWED' ? 0 : item.itemType === 'SD_PACK' ? (item.cards || []).length : 1), 0);

// Nút chọn dự án + danh sách thả xuống: tìm theo tên / người phụ trách, lọc theo năm, nhóm theo năm.
export default function ProjectPicker({ projectList, yearsList, activeProject, onSelectProject, onAddYear }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('ALL');
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const list = useMemo(() => {
    const term = query.trim().toLowerCase();
    return projectList
      .filter(
        (project) =>
          (year === 'ALL' || project.year.toString() === year) &&
          (!term || project.name?.toLowerCase().includes(term) || project.borrower?.toLowerCase().includes(term))
      )
      .sort((left, right) => (right.handoverDate || '').localeCompare(left.handoverDate || ''));
  }, [projectList, query, year]);

  const years = [...new Set(list.map((project) => project.year.toString()))].sort((left, right) => Number(right) - Number(left));

  const pick = (project) => {
    onSelectProject(project);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="relative flex-1 min-w-0" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="w-full text-left flex items-center gap-3 bg-slate-950 border border-slate-800 hover:border-slate-600 rounded-xl px-3 py-2 transition-all"
      >
        <span className="flex-1 min-w-0">
          <span className="block font-extrabold text-[15px] text-white truncate">{activeProject?.name || 'Chọn dự án…'}</span>
          {activeProject && (
            <span className="block text-[11.5px] text-slate-400 truncate">
              Phụ trách: {activeProject.borrower || '--'} · Bàn giao {formatDate(activeProject.handoverDate)} · Năm {activeProject.year}
            </span>
          )}
        </span>
        <i className={`fa-solid fa-chevron-down text-xs text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}></i>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30 bg-slate-950/60" onClick={() => setOpen(false)}></div>
          <div className="absolute left-0 top-[calc(100%+6px)] w-[min(440px,100%)] z-40 bg-[#0e1628] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="p-2.5 space-y-2 border-b border-slate-800 bg-slate-900">
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && list[0] && pick(list[0])}
                placeholder="Tìm tên dự án, người phụ trách…"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500"
              />
              <div className="flex flex-wrap gap-1">
                {['ALL', ...[...yearsList].sort((left, right) => Number(right) - Number(left))].map((yearOption) => (
                  <button
                    key={yearOption}
                    type="button"
                    onClick={() => setYear(yearOption.toString())}
                    aria-pressed={year === yearOption.toString()}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      year === yearOption.toString() ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {yearOption === 'ALL' ? 'Mọi năm' : yearOption}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onAddYear}
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-dashed border-slate-600 text-blue-400 hover:text-white"
                >
                  + Năm
                </button>
              </div>
            </div>

            <div className="max-h-[340px] overflow-y-auto py-1" role="listbox">
              {years.length === 0 && <div className="text-xs text-slate-500 text-center py-5">Không có dự án nào khớp</div>}
              {years.map((groupYear) => (
                <div key={groupYear}>
                  <div className="px-3.5 pt-2.5 pb-1 text-[11px] font-extrabold tracking-widest text-slate-500">NĂM {groupYear}</div>
                  {list
                    .filter((project) => project.year.toString() === groupYear)
                    .map((project) => {
                      const borrowedTotal = borrowedCount(project);
                      const current = project.id === activeProject?.id;
                      return (
                        <button
                          key={project.id}
                          type="button"
                          role="option"
                          aria-selected={current}
                          onClick={() => pick(project)}
                          className={`w-full text-left grid grid-cols-[1fr_auto] gap-x-2.5 gap-y-0.5 px-3.5 py-2 border-l-[3px] ${
                            current ? 'bg-blue-600/15 border-blue-500' : 'border-transparent hover:bg-slate-800/70'
                          }`}
                        >
                          <span className="font-bold text-[13px] text-slate-100 truncate">{project.name}</span>
                          <span className="row-span-2 self-center flex items-center gap-1">
                            {current && <span className="px-1.5 py-px rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300">Đang mở</span>}
                            {borrowedTotal > 0 ? (
                              <span className="px-1.5 py-px rounded text-[10px] font-bold bg-amber-400/15 text-amber-300">Mượn {borrowedTotal} món</span>
                            ) : (
                              <span className="px-1.5 py-px rounded text-[10px] font-bold bg-slate-800 text-slate-400">Chưa mượn</span>
                            )}
                          </span>
                          <span className="text-[11.5px] text-slate-400 flex gap-2.5 flex-wrap">
                            <span>
                              Phụ trách <b className="text-slate-300 font-medium">{project.borrower || '--'}</b>
                            </span>
                            <span>
                              Bàn giao <b className="text-slate-300 font-medium">{formatDate(project.handoverDate)}</b>
                            </span>
                          </span>
                        </button>
                      );
                    })}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
