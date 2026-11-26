import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from './lib/supabaseClient';
import {
  getTrailingNumber,
  getGroupPrefix,
  isHealthy,
  canBorrow,
  todayLocal,
  parseCardNumbers
} from './utils/Helpers';
import { getCategoryOrder, HEALTH_LABELS } from './utils/constants';
import { endDrag } from './utils/dragState';

import Header from './components/Header';
import Toast from './components/Toast';
import InventoryPanel from './components/inventory/InventoryPanel';
import ProjectPanel from './components/ProjectPanel';
import DamagedView from './components/DamagedView';

import AddEquipmentModal from './modals/AddEquipmentModal';
import EditEquipmentModal from './modals/EditEquipmentModal';
import ProjectModal from './modals/ProjectModal';
import ConfirmDeleteModal from './modals/ConfirmDeleteModal';
import PrintModal from './modals/PrintModal';
import SdModal from './modals/SdModal';
import ReturnCheckModal from './modals/ReturnCheckModal';

// Sắp xếp: Danh mục -> Nhóm cùng loại (phần mã trước số cuối) -> Số thứ tự
// để các thiết bị cùng loại luôn nằm cạnh nhau
const sortEquipment = (list) =>
  [...list].sort((a, b) => {
    const catDiff = getCategoryOrder(a.category) - getCategoryOrder(b.category);
    if (catDiff !== 0) return catDiff;
    const groupDiff = getGroupPrefix(a.id).localeCompare(getGroupPrefix(b.id));
    if (groupDiff !== 0) return groupDiff;
    return getTrailingNumber(a.id) - getTrailingNumber(b.id);
  });

const sortById = (list) => [...list].sort((a, b) => getTrailingNumber(a.id) - getTrailingNumber(b.id));

// Tách danh sách món trong dự án thành mã thiết bị và mã thẻ nhớ.
// SD_PACK (dữ liệu cũ) chứa nhiều thẻ trong `cards`.
const splitItemIds = (projectItems) => {
  const eqIds = [];
  const sdIds = [];
  projectItems.forEach((i) => {
    if (i.itemType === 'SD_PACK') sdIds.push(...(i.cards || []).map((c) => c.id));
    else if (i.itemType === 'SD_CARD') sdIds.push(i.id);
    else eqIds.push(i.id);
  });
  return { eqIds, sdIds };
};

const readDragPayload = (e) => {
  try {
    const raw = e.dataTransfer.getData('text/plain');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

// Bỏ khỏi danh sách chọn những món không còn mượn được (VD: người khác vừa cho mượn)
const pruneSelection = (setter, list) =>
  setter((prev) => {
    if (prev.size === 0) return prev;
    const ok = new Set(list.filter(canBorrow).map((i) => i.id));
    const next = new Set([...prev].filter((id) => ok.has(id)));
    return next.size === prev.size ? prev : next;
  });

export default function App() {
  const [equipmentList, setEquipmentList] = useState([]);
  const [sdCardList, setSdCardList] = useState([]);
  const [projectList, setProjectList] = useState([]);
  const [yearsList, setYearsList] = useState([new Date().getFullYear().toString()]);
  const [activeYear, setActiveYear] = useState(new Date().getFullYear().toString());
  const [activeProjectId, setActiveProjectId] = useState(null);

  const [view, setView] = useState('work'); // 'work' | 'damaged'
  const [mobileView, setMobileView] = useState('project'); // màn hình hẹp: 'inventory' | 'project'
  const [selectedEquipmentIds, setSelectedEquipmentIds] = useState(new Set());
  const [selectedSdIds, setSelectedSdIds] = useState(new Set());

  const [modalType, setModalType] = useState(null);
  const [editingItem, setEditingEquipment] = useState(null);
  const [toast, setToast] = useState(null);

  const activeYearRef = useRef(activeYear);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    activeYearRef.current = activeYear;
  }, [activeYear]);

  const showToast = useCallback((msg, type = 'info') => {
    clearTimeout(toastTimerRef.current);
    setToast({ msg, type });
    toastTimerRef.current = setTimeout(() => setToast(null), type === 'error' ? 5000 : 3000);
  }, []);

  const loadAllDataFromSupabase = useCallback(async () => {
    try {
      const [eqRes, sdRes, projRes, setRes] = await Promise.all([
        supabase.from('equipment').select('*'),
        supabase.from('sd_cards').select('*'),
        supabase.from('projects').select('*'),
        supabase.from('settings').select('*').eq('id', 'years_config').maybeSingle()
      ]);

      const loadError = [eqRes, sdRes, projRes, setRes].find((r) => r.error)?.error;
      if (loadError) {
        console.error('Supabase load error:', loadError);
        const isNetwork = /fetch|network/i.test(loadError.message || '');
        showToast(
          isNetwork
            ? 'Không kết nối được tới Supabase. Kiểm tra mạng hoặc project Supabase có đang bị tạm dừng (Paused) không.'
            : `Không tải được dữ liệu: ${loadError.message}`,
          'error'
        );
      }

      if (eqRes.data) setEquipmentList(sortEquipment(eqRes.data));
      if (sdRes.data) setSdCardList(sortById(sdRes.data));

      if (projRes.data) {
        const sortedProjs = [...projRes.data].sort((a, b) => a.id.localeCompare(b.id));
        setProjectList(sortedProjs);

        setActiveProjectId((prevId) => {
          if (prevId && sortedProjs.some((p) => p.id === prevId)) return prevId;
          const year = activeYearRef.current.toString();
          const projsInCurrentYear = sortedProjs.filter((p) => p.year.toString() === year);
          return projsInCurrentYear[0]?.id || sortedProjs[0]?.id || null;
        });
      }

      if (setRes.data?.years) {
        setYearsList([...setRes.data.years].sort((a, b) => Number(a) - Number(b)));
      }
    } catch (err) {
      console.error('Supabase load error:', err);
      showToast('Không kết nối được tới máy chủ dữ liệu!', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadAllDataFromSupabase();

    // Mỗi thao tác ghi 2-3 dòng -> gom các sự kiện realtime lại, chỉ tải lại 1 lần
    let reloadTimer;
    const channel = supabase
      .channel('schema-db-changes')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => {
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(loadAllDataFromSupabase, 400);
      })
      .subscribe();

    return () => {
      clearTimeout(reloadTimer);
      supabase.removeChannel(channel);
    };
  }, [loadAllDataFromSupabase]);

  // Chạy các lệnh ghi Supabase, kiểm tra lỗi. Nếu lỗi: báo cho người dùng và tải lại dữ liệu
  // từ máy chủ để hoàn tác phần giao diện đã cập nhật trước.
  // Thành công: trả về mảng kết quả (truthy); lỗi: trả về false.
  const syncToDb = useCallback(
    async (queries, successMsg) => {
      try {
        const results = await Promise.all(queries.filter(Boolean));
        const failed = results.find((r) => r?.error)?.error;
        if (failed) throw failed;
        if (successMsg) showToast(successMsg, 'success');
        return results;
      } catch (err) {
        console.error('Supabase write error:', err);
        showToast(`Lỗi lưu dữ liệu: ${err.message || err}. Đã tải lại dữ liệu từ máy chủ.`, 'error');
        await loadAllDataFromSupabase();
        return false;
      }
    },
    [showToast, loadAllDataFromSupabase]
  );

  // Cập nhật giao diện ngay (optimistic) cho thiết bị/thẻ và danh sách món của dự án
  const applyLocalChange = (eqIds, sdIds, patch, projectId, projectItems) => {
    const eqSet = new Set(eqIds);
    const sdSet = new Set(sdIds);
    if (eqSet.size) setEquipmentList((prev) => prev.map((e) => (eqSet.has(e.id) ? { ...e, ...patch } : e)));
    if (sdSet.size) setSdCardList((prev) => prev.map((c) => (sdSet.has(c.id) ? { ...c, ...patch } : c)));
    if (projectId) {
      setProjectList((prev) => prev.map((p) => (p.id === projectId ? { ...p, items: projectItems } : p)));
    }
  };

  // Cho dự án mượn danh sách món. entries: [{ item, itemType: 'EQUIPMENT' | 'SD_CARD' }]
  // Chỉ món đang trong kho và ở tình trạng Tốt mới được mượn.
  const borrowItems = useCallback(
    async (project, entries, successMsg) => {
      const valid = entries.filter((e) => canBorrow(e.item));
      if (!project || valid.length === 0) return false;

      const newEntries = valid.map(({ item, itemType }) =>
        itemType === 'SD_CARD'
          ? { id: item.id, name: `Thẻ ${item.id}`, capacity: item.capacity, itemType: 'SD_CARD', status: 'BORROWED' }
          : { id: item.id, name: item.name, itemType: 'EQUIPMENT', status: 'BORROWED' }
      );
      const projectItems = [...(project.items || []), ...newEntries];
      const { eqIds, sdIds } = splitItemIds(newEntries);
      const patch = { status: false, currentProject: project.id };

      applyLocalChange(eqIds, sdIds, patch, project.id, projectItems);

      // Máy chủ ghi tất cả trong 1 transaction và chỉ cho mượn món còn trong kho
      const payload = newEntries.map(({ status: _status, ...entry }) => entry);
      const results = await syncToDb([
        supabase.rpc('borrow_items', { p_project_id: project.id, p_items: payload })
      ]);
      if (!results) return false;

      const skipped = results[0].data?.skipped || [];
      if (skipped.length === 0) {
        if (successMsg) showToast(successMsg, 'success');
        return true;
      }

      // Có người khác vừa mượn trước -> hiển thị lại đúng dữ liệu trên máy chủ
      await loadAllDataFromSupabase();
      showToast(
        skipped.length === newEntries.length
          ? 'Không mượn được: các món này vừa được mượn ở dự án khác!'
          : `Đã mượn ${newEntries.length - skipped.length} món. Bỏ qua ${skipped.length} món vừa được mượn ở dự án khác: ${skipped.join(', ')}`,
        'error'
      );
      return false;
    },
    [syncToDb, showToast, loadAllDataFromSupabase]
  );

  // Trả các món đang mượn về kho.
  // removeFromProject = true: xóa hẳn khỏi dự án (kéo nhầm, thu hồi); false: giữ lại với trạng thái RETURNED.
  // Chỉ tác động lên các dòng BORROWED, lịch sử RETURNED của các lần mượn trước được giữ nguyên.
  // conditions (Nhận trả có kiểm tra): { [id]: { health, note } } cho món có vấn đề. Máy chủ ghi tình trạng
  // vào bảng thiết bị/thẻ và lưu returnHealth/returnNote vào dòng RETURNED trong cùng 1 transaction.
  const returnItems = useCallback(
    async (project, ids, { removeFromProject = false, successMsg, conditions = {} } = {}) => {
      if (!project) return false;
      const idSet = new Set(ids);
      const isTarget = (i) =>
        i.status === 'BORROWED' &&
        (idSet.has(i.id) || (i.itemType === 'SD_PACK' && (i.cards || []).some((c) => idSet.has(c.id))));

      const targets = (project.items || []).filter(isTarget);
      if (targets.length === 0) return false;

      const projectItems = removeFromProject
        ? project.items.filter((i) => !isTarget(i))
        : project.items.map((i) => {
            if (!isTarget(i)) return i;
            const cond = conditions[i.id];
            return {
              ...i,
              status: 'RETURNED',
              returnedAt: todayLocal(),
              ...(cond ? { returnHealth: cond.health, returnNote: cond.note } : {})
            };
          });
      const { eqIds, sdIds } = splitItemIds(targets);
      const patch = { status: true, currentProject: null };

      applyLocalChange(eqIds, sdIds, patch, project.id, projectItems);
      const condIds = Object.keys(conditions);
      if (condIds.length) {
        const applyHealth = (list) =>
          list.map((x) => (conditions[x.id] ? { ...x, healthStatus: conditions[x.id].health, note: conditions[x.id].note } : x));
        setEquipmentList(applyHealth);
        setSdCardList(applyHealth);
      }
      const results = await syncToDb(
        [
          supabase.rpc('return_items', {
            p_project_id: project.id,
            p_ids: ids,
            p_remove: removeFromProject,
            ...(condIds.length ? { p_conditions: conditions } : {})
          })
        ],
        successMsg
      );
      return Boolean(results);
    },
    [syncToDb]
  );

  const getProjectName = (projId) => {
    if (!projId) return 'Dự án';
    const proj = projectList.find((p) => p.id === projId);
    return proj ? proj.name : projId;
  };

  const activeProject = projectList.find((p) => p.id === activeProjectId) || null;

  useEffect(() => pruneSelection(setSelectedEquipmentIds, equipmentList), [equipmentList]);
  useEffect(() => pruneSelection(setSelectedSdIds, sdCardList), [sdCardList]);

  // Esc: bỏ chọn tất cả
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      setSelectedEquipmentIds((prev) => (prev.size ? new Set() : prev));
      setSelectedSdIds((prev) => (prev.size ? new Set() : prev));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Thêm món vào dự án đang mở (dùng chung cho nút +, nút "Thêm N món" và kéo thả)
  const borrowByIds = (eqIds = [], sdIds = []) => {
    if (!activeProject) {
      showToast('Hãy chọn một dự án trước!', 'error');
      return;
    }
    const eqItems = eqIds.map((id) => equipmentList.find((i) => i.id === id)).filter(Boolean);
    const sdItems = sdIds.map((id) => sdCardList.find((c) => c.id === id)).filter(Boolean);
    const entries = [
      ...eqItems.filter(canBorrow).map((item) => ({ item, itemType: 'EQUIPMENT' })),
      ...sdItems.filter(canBorrow).map((item) => ({ item, itemType: 'SD_CARD' }))
    ];
    const requested = eqIds.length + sdIds.length;

    if (entries.length === 0) {
      showToast(requested > 1 ? 'Các món này đang được mượn hoặc đang hỏng!' : 'Món này đang được mượn hoặc đang hỏng!', 'error');
      return;
    }

    const skipped = requested - entries.length;
    const msg =
      entries.length === 1
        ? `Đã thêm ${entries[0].itemType === 'SD_CARD' ? `thẻ ${entries[0].item.id}` : entries[0].item.name} vào ${activeProject.name}!`
        : `Đã thêm ${entries.length} món vào ${activeProject.name}!`;
    borrowItems(activeProject, entries, skipped > 0 ? `${msg} (Bỏ qua ${skipped} món đang mượn hoặc đang hỏng)` : msg);
    if (eqIds.length) setSelectedEquipmentIds(new Set());
    if (sdIds.length) setSelectedSdIds(new Set());
  };

  const handleDropOnProject = (e) => {
    e.preventDefault();
    endDrag();
    const payload = readDragPayload(e);
    if (payload?.type === 'EQUIPMENT_TO_PROJECT') borrowByIds(payload.itemIds || [payload.itemId], []);
    else if (payload?.type === 'SD_TO_PROJECT') borrowByIds([], payload.cardIds || [payload.cardId]);
  };

  // Gỡ món khỏi dự án (thêm nhầm): xóa khỏi danh sách dự án, món về kho ngay
  const unassign = (ids) =>
    returnItems(activeProject, ids, { removeFromProject: true, successMsg: 'Đã gỡ khỏi dự án, món trở lại kho!' });

  const handleDropOnPool = (e) => {
    e.preventDefault();
    endDrag();
    const payload = readDragPayload(e);
    if (payload?.type !== 'PROJECT_TO_POOL' || !activeProject) return;
    unassign(payload.itemIds || [payload.itemId]);
  };

  // Nhận trả có kiểm tra: trả mọi món về kho (giữ lịch sử RETURNED). Món có vấn đề được ghi tình trạng
  // ở cả bảng thiết bị/thẻ lẫn dòng "Đã trả về kho" của dự án, trong cùng 1 lần ghi.
  const confirmReturnCheck = async (rows) => {
    const project = activeProject;
    if (!project) return;
    const allIds = rows.flatMap((r) => r.ids);
    const stamp = `trả từ ${project.name}, ${todayLocal().split('-').reverse().join('/')}`;

    const conditions = {};
    rows
      .filter((r) => !r.ok)
      .forEach((r) => {
        const cond = { health: r.reason, note: `${r.note.trim()} (${stamp})` };
        if (r.kind === 'eq') conditions[r.ids[0]] = cond;
        else {
          const nums = parseCardNumbers(r.badNums);
          r.ids.filter((id) => nums.has(getTrailingNumber(id))).forEach((id) => (conditions[id] = cond));
        }
      });
    const badCount = Object.keys(conditions).length;

    const ok = await returnItems(project, allIds, {
      conditions,
      successMsg: badCount
        ? `Đã nhận trả ${allIds.length} món. ${badCount} món chuyển sang trang Hư hỏng.`
        : `Đã nhận trả ${allIds.length} món, tất cả về kho!`
    });
    if (ok) setModalType(null);
  };

  // Trang Hư hỏng: đánh dấu đã sửa xong -> trở lại tình trạng Tốt, cho mượn lại được
  const markFixed = (kind, item) => {
    const table = kind === 'eq' ? 'equipment' : 'sd_cards';
    const setter = kind === 'eq' ? setEquipmentList : setSdCardList;
    setter((prev) => prev.map((i) => (i.id === item.id ? { ...i, healthStatus: 'GOOD', note: '' } : i)));
    syncToDb(
      [supabase.from(table).update({ healthStatus: 'GOOD', note: '' }).eq('id', item.id)],
      `${item.id} đã sẵn sàng cho mượn (trước đó: ${HEALTH_LABELS[item.healthStatus] || item.healthStatus})`
    );
  };

  const addYear = () => {
    const ny = prompt('Nhập năm dự án mới:', (Math.max(...yearsList.map(Number)) + 1).toString());
    if (!ny || !ny.trim()) return;
    const formatted = ny.trim();
    if (!/^\d{4}$/.test(formatted)) {
      showToast('Năm không hợp lệ, vui lòng nhập 4 chữ số (VD: 2027).', 'error');
      return;
    }
    if (yearsList.includes(formatted)) {
      showToast(`Năm ${formatted} đã có.`, 'info');
      return;
    }
    const updated = [...yearsList, formatted].sort((a, b) => Number(a) - Number(b));
    setYearsList(updated);
    syncToDb([supabase.from('settings').upsert({ id: 'years_config', years: updated })], `Đã thêm năm ${formatted}`);
  };

  const pickProject = (p) => {
    setActiveProjectId(p.id);
    setActiveYear(p.year.toString());
    setMobileView('project');
  };

  const handleExecuteDeleteProject = async () => {
    const proj = activeProject;
    if (!proj) return;

    // Thu hồi tất cả món đang mượn về kho rồi mới xóa dự án
    const borrowed = (proj.items || []).filter((i) => i.status === 'BORROWED');
    const { eqIds, sdIds } = splitItemIds(borrowed);
    applyLocalChange(eqIds, sdIds, { status: true, currentProject: null }, null, null);
    setProjectList((prev) => prev.filter((p) => p.id !== proj.id));

    const remainingInYear = projectList.filter((p) => p.year.toString() === activeYear.toString() && p.id !== proj.id);
    setActiveProjectId(remainingInYear[0]?.id || null);
    setModalType(null);

    await syncToDb([supabase.rpc('delete_project', { p_project_id: proj.id })], `Đã xóa dự án "${proj.name}" thành công!`);
  };

  const openEditEquipment = (item) => {
    setEditingEquipment(item);
    setModalType('EQUIPMENT_EDIT');
  };

  const damagedCount = equipmentList.filter((e) => !isHealthy(e)).length + sdCardList.filter((c) => !isHealthy(c)).length;
  const projectBorrowedCount = (activeProject?.items || []).filter((i) => i.status === 'BORROWED').length;
  const borrowedItems = (activeProject?.items || []).filter((i) => i.status === 'BORROWED');

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100 antialiased overflow-hidden">
      <Header
        view={view}
        setView={setView}
        damagedCount={damagedCount}
        setModalType={setModalType}
        loadAllDataFromSupabase={loadAllDataFromSupabase}
      />

      {view === 'work' ? (
        <>
          {/* Màn hình hẹp: chỉ hiện 1 cột, chuyển qua lại bằng thanh này */}
          <div className="lg:hidden px-3 pt-3">
            <div className="flex gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800" role="tablist">
              {[
                ['inventory', 'Kho'],
                ['project', `Dự án · ${projectBorrowedCount} món`]
              ].map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={mobileView === key}
                  onClick={() => setMobileView(key)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${mobileView === key ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <main className="flex-1 min-h-0 p-3 grid gap-3 grid-cols-1 lg:grid-cols-[minmax(340px,36%)_1fr]">
            <InventoryPanel
              className={mobileView === 'inventory' ? '' : 'hidden lg:flex'}
              equipmentList={equipmentList}
              sdCardList={sdCardList}
              selectedEquipmentIds={selectedEquipmentIds}
              setSelectedEquipmentIds={setSelectedEquipmentIds}
              selectedSdIds={selectedSdIds}
              setSelectedSdIds={setSelectedSdIds}
              activeProject={activeProject}
              onBorrow={borrowByIds}
              onDropFromProject={handleDropOnPool}
              onEditEquipment={openEditEquipment}
              getProjectName={getProjectName}
            />
            <ProjectPanel
              className={mobileView === 'project' ? '' : 'hidden lg:flex'}
              projectList={projectList}
              yearsList={yearsList}
              activeProject={activeProject}
              equipmentList={equipmentList}
              onPick={pickProject}
              onAddYear={addYear}
              onDropFromInventory={handleDropOnProject}
              onUnassign={unassign}
              setModalType={setModalType}
            />
          </main>
        </>
      ) : (
        <main className="flex-1 min-h-0 p-3 flex">
          <DamagedView
            equipmentList={equipmentList}
            sdCardList={sdCardList}
            onFixed={markFixed}
            onEditEquipment={openEditEquipment}
            getProjectName={getProjectName}
          />
        </main>
      )}

      <Toast toast={toast} />

      {modalType === 'EQUIPMENT_ADD' && (
        <AddEquipmentModal
          onClose={() => setModalType(null)}
          equipmentList={equipmentList}
          setEquipmentList={setEquipmentList}
          syncToDb={syncToDb}
          showToast={showToast}
        />
      )}

      {modalType === 'EQUIPMENT_EDIT' && editingItem && (
        <EditEquipmentModal
          key={editingItem.id}
          item={editingItem}
          onClose={() => setModalType(null)}
          setEquipmentList={setEquipmentList}
          syncToDb={syncToDb}
          showToast={showToast}
          getProjectName={getProjectName}
        />
      )}

      {(modalType === 'PROJECT' || (modalType === 'PROJECT_EDIT' && activeProject)) && (
        <ProjectModal
          key={modalType === 'PROJECT_EDIT' ? activeProject.id : 'new'}
          project={modalType === 'PROJECT_EDIT' ? activeProject : null}
          activeYear={activeYear}
          yearsList={yearsList}
          projectList={projectList}
          onClose={() => setModalType(null)}
          setProjectList={setProjectList}
          syncToDb={syncToDb}
          showToast={showToast}
          setActiveYear={setActiveYear}
          setActiveProjectId={setActiveProjectId}
        />
      )}

      {modalType === 'RETURN_CHECK' && activeProject && borrowedItems.length > 0 && (
        <ReturnCheckModal
          key={activeProject.id}
          project={activeProject}
          equipmentList={equipmentList}
          onClose={() => setModalType(null)}
          onConfirm={confirmReturnCheck}
          showToast={showToast}
        />
      )}

      <SdModal
        modalType={modalType}
        setModalType={setModalType}
        sdCardList={sdCardList}
        setSdCardList={setSdCardList}
        syncToDb={syncToDb}
        showToast={showToast}
      />

      <ConfirmDeleteModal
        modalType={modalType}
        setModalType={setModalType}
        activeProject={activeProject}
        handleExecuteDeleteProject={handleExecuteDeleteProject}
      />

      <PrintModal modalType={modalType} setModalType={setModalType} activeProject={activeProject} />
    </div>
  );
}
