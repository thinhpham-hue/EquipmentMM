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
import SdStatusModal from './modals/SdStatusModal';
import ScanLabelsModal from './modals/ScanLabelsModal';
import ProjectPhotosModal from './modals/ProjectPhotosModal';
import { addProjectPhotos, deleteProjectPhotoFiles } from './utils/photos';

// Sắp xếp: Danh mục -> Nhóm cùng loại (phần mã trước số cuối) -> Số thứ tự
// để các thiết bị cùng loại luôn nằm cạnh nhau
const sortEquipment = (list) =>
  [...list].sort((left, right) => {
    const categoryDiff = getCategoryOrder(left.category) - getCategoryOrder(right.category);
    if (categoryDiff !== 0) return categoryDiff;
    const groupDiff = getGroupPrefix(left.id).localeCompare(getGroupPrefix(right.id));
    if (groupDiff !== 0) return groupDiff;
    return getTrailingNumber(left.id) - getTrailingNumber(right.id);
  });

const sortById = (list) => [...list].sort((left, right) => getTrailingNumber(left.id) - getTrailingNumber(right.id));

// Tách danh sách món trong dự án thành mã thiết bị và mã thẻ nhớ.
// SD_PACK (dữ liệu cũ) chứa nhiều thẻ trong `cards`.
const splitItemIds = (projectItems) => {
  const equipmentIds = [];
  const sdIds = [];
  projectItems.forEach((item) => {
    if (item.itemType === 'SD_PACK') sdIds.push(...(item.cards || []).map((card) => card.id));
    else if (item.itemType === 'SD_CARD') sdIds.push(item.id);
    else equipmentIds.push(item.id);
  });
  return { equipmentIds, sdIds };
};

const readDragPayload = (event) => {
  try {
    const raw = event.dataTransfer.getData('text/plain');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

// Bỏ khỏi danh sách chọn những món không còn mượn được (VD: người khác vừa cho mượn)
const pruneSelection = (setter, list) =>
  setter((prev) => {
    if (prev.size === 0) return prev;
    const borrowableIds = new Set(list.filter(canBorrow).map((item) => item.id));
    const next = new Set([...prev].filter((id) => borrowableIds.has(id)));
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
  const [sdStatusTarget, setSdStatusTarget] = useState(null); // { prefix, ids } cho form tình trạng thẻ
  const [toast, setToast] = useState(null);

  const activeYearRef = useRef(activeYear);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    activeYearRef.current = activeYear;
  }, [activeYear]);

  const showToast = useCallback((message, type = 'info') => {
    clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), type === 'error' ? 5000 : 3000);
  }, []);

  const loadAllDataFromSupabase = useCallback(async () => {
    try {
      const [equipmentResult, sdCardResult, projectResult, settingsResult] = await Promise.all([
        supabase.from('equipment').select('*'),
        supabase.from('sd_cards').select('*'),
        supabase.from('projects').select('*'),
        supabase.from('settings').select('*').eq('id', 'years_config').maybeSingle()
      ]);

      const loadError = [equipmentResult, sdCardResult, projectResult, settingsResult].find((result) => result.error)?.error;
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

      if (equipmentResult.data) setEquipmentList(sortEquipment(equipmentResult.data));
      if (sdCardResult.data) setSdCardList(sortById(sdCardResult.data));

      if (projectResult.data) {
        const sortedProjects = [...projectResult.data].sort((left, right) => left.id.localeCompare(right.id));
        setProjectList(sortedProjects);

        setActiveProjectId((prevId) => {
          if (prevId && sortedProjects.some((project) => project.id === prevId)) return prevId;
          const year = activeYearRef.current.toString();
          const projectsInCurrentYear = sortedProjects.filter((project) => project.year.toString() === year);
          return projectsInCurrentYear[0]?.id || sortedProjects[0]?.id || null;
        });
      }

      if (settingsResult.data?.years) {
        setYearsList([...settingsResult.data.years].sort((left, right) => Number(left) - Number(right)));
      }
    } catch (error) {
      console.error('Supabase load error:', error);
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
    async (queries, successMessage) => {
      try {
        const results = await Promise.all(queries.filter(Boolean));
        const failed = results.find((result) => result?.error)?.error;
        if (failed) throw failed;
        if (successMessage) showToast(successMessage, 'success');
        return results;
      } catch (error) {
        console.error('Supabase write error:', error);
        showToast(`Lỗi lưu dữ liệu: ${error.message || error}. Đã tải lại dữ liệu từ máy chủ.`, 'error');
        await loadAllDataFromSupabase();
        return false;
      }
    },
    [showToast, loadAllDataFromSupabase]
  );

  // Cập nhật giao diện ngay (optimistic) cho thiết bị/thẻ và danh sách món của dự án
  const applyLocalChange = (equipmentIds, sdIds, patch, projectId, projectItems) => {
    const equipmentIdSet = new Set(equipmentIds);
    const sdIdSet = new Set(sdIds);
    if (equipmentIdSet.size) setEquipmentList((prev) => prev.map((equipment) => (equipmentIdSet.has(equipment.id) ? { ...equipment, ...patch } : equipment)));
    if (sdIdSet.size) setSdCardList((prev) => prev.map((card) => (sdIdSet.has(card.id) ? { ...card, ...patch } : card)));
    if (projectId) {
      setProjectList((prev) => prev.map((project) => (project.id === projectId ? { ...project, items: projectItems } : project)));
    }
  };

  // Cho dự án mượn danh sách món. entries: [{ item, itemType: 'EQUIPMENT' | 'SD_CARD' }]
  // Chỉ món đang trong kho và ở tình trạng Tốt mới được mượn.
  const borrowItems = useCallback(
    async (project, entries, successMessage) => {
      const valid = entries.filter((entry) => canBorrow(entry.item));
      if (!project || valid.length === 0) return false;

      const newEntries = valid.map(({ item, itemType }) =>
        itemType === 'SD_CARD'
          ? { id: item.id, name: `Thẻ ${item.id}`, capacity: item.capacity, itemType: 'SD_CARD', status: 'BORROWED' }
          : { id: item.id, name: item.name, itemType: 'EQUIPMENT', status: 'BORROWED' }
      );
      const projectItems = [...(project.items || []), ...newEntries];
      const { equipmentIds, sdIds } = splitItemIds(newEntries);
      const patch = { status: false, currentProject: project.id };

      applyLocalChange(equipmentIds, sdIds, patch, project.id, projectItems);

      // Máy chủ ghi tất cả trong 1 transaction và chỉ cho mượn món còn trong kho
      const payload = newEntries.map(({ status: _status, ...entry }) => entry);
      const results = await syncToDb([
        supabase.rpc('borrow_items', { p_project_id: project.id, p_items: payload })
      ]);
      if (!results) return false;

      const skipped = results[0].data?.skipped || [];
      if (skipped.length === 0) {
        if (successMessage) showToast(successMessage, 'success');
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
    async (project, ids, { removeFromProject = false, successMessage, conditions = {} } = {}) => {
      if (!project) return false;
      const idSet = new Set(ids);
      const isTarget = (item) =>
        item.status === 'BORROWED' &&
        (idSet.has(item.id) || (item.itemType === 'SD_PACK' && (item.cards || []).some((card) => idSet.has(card.id))));

      const targets = (project.items || []).filter(isTarget);
      if (targets.length === 0) return false;

      const projectItems = removeFromProject
        ? project.items.filter((item) => !isTarget(item))
        : project.items.map((item) => {
            if (!isTarget(item)) return item;
            const condition = conditions[item.id];
            return {
              ...item,
              status: 'RETURNED',
              returnedAt: todayLocal(),
              ...(condition ? { returnHealth: condition.health, returnNote: condition.note } : {})
            };
          });
      const { equipmentIds, sdIds } = splitItemIds(targets);
      const patch = { status: true, currentProject: null };

      applyLocalChange(equipmentIds, sdIds, patch, project.id, projectItems);
      const conditionIds = Object.keys(conditions);
      if (conditionIds.length) {
        const applyHealth = (list) =>
          list.map((item) => (conditions[item.id] ? { ...item, healthStatus: conditions[item.id].health, note: conditions[item.id].note } : item));
        setEquipmentList(applyHealth);
        setSdCardList(applyHealth);
      }
      const results = await syncToDb(
        [
          supabase.rpc('return_items', {
            p_project_id: project.id,
            p_ids: ids,
            p_remove: removeFromProject,
            ...(conditionIds.length ? { p_conditions: conditions } : {})
          })
        ],
        successMessage
      );
      return Boolean(results);
    },
    [syncToDb]
  );

  const getProjectName = (projectId) => {
    if (!projectId) return 'Dự án';
    const project = projectList.find((candidate) => candidate.id === projectId);
    return project ? project.name : projectId;
  };

  const activeProject = projectList.find((project) => project.id === activeProjectId) || null;

  useEffect(() => pruneSelection(setSelectedEquipmentIds, equipmentList), [equipmentList]);
  useEffect(() => pruneSelection(setSelectedSdIds, sdCardList), [sdCardList]);

  // Esc: bỏ chọn tất cả
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setSelectedEquipmentIds((prev) => (prev.size ? new Set() : prev));
      setSelectedSdIds((prev) => (prev.size ? new Set() : prev));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Thêm món vào dự án đang mở (dùng chung cho nút +, nút "Thêm N món" và kéo thả)
  const borrowByIds = (equipmentIds = [], sdIds = []) => {
    if (!activeProject) {
      showToast('Hãy chọn một dự án trước!', 'error');
      return;
    }
    const equipmentItems = equipmentIds.map((id) => equipmentList.find((equipment) => equipment.id === id)).filter(Boolean);
    const sdItems = sdIds.map((id) => sdCardList.find((card) => card.id === id)).filter(Boolean);
    const entries = [
      ...equipmentItems.filter(canBorrow).map((item) => ({ item, itemType: 'EQUIPMENT' })),
      ...sdItems.filter(canBorrow).map((item) => ({ item, itemType: 'SD_CARD' }))
    ];
    const requested = equipmentIds.length + sdIds.length;

    if (entries.length === 0) {
      showToast(requested > 1 ? 'Các món này đang được mượn hoặc đang hỏng!' : 'Món này đang được mượn hoặc đang hỏng!', 'error');
      return;
    }

    const skipped = requested - entries.length;
    const message =
      entries.length === 1
        ? `Đã thêm ${entries[0].itemType === 'SD_CARD' ? `thẻ ${entries[0].item.id}` : entries[0].item.name} vào ${activeProject.name}!`
        : `Đã thêm ${entries.length} món vào ${activeProject.name}!`;
    borrowItems(activeProject, entries, skipped > 0 ? `${message} (Bỏ qua ${skipped} món đang mượn hoặc đang hỏng)` : message);
    if (equipmentIds.length) setSelectedEquipmentIds(new Set());
    if (sdIds.length) setSelectedSdIds(new Set());
  };

  const handleDropOnProject = (event) => {
    event.preventDefault();
    endDrag();
    const payload = readDragPayload(event);
    if (payload?.type === 'EQUIPMENT_TO_PROJECT') borrowByIds(payload.itemIds || [payload.itemId], []);
    else if (payload?.type === 'SD_TO_PROJECT') borrowByIds([], payload.cardIds || [payload.cardId]);
  };

  // Gỡ món khỏi dự án (thêm nhầm): xóa khỏi danh sách dự án, món về kho ngay
  const unassign = (ids) =>
    returnItems(activeProject, ids, { removeFromProject: true, successMessage: 'Đã gỡ khỏi dự án, món trở lại kho!' });

  const handleDropOnPool = (event) => {
    event.preventDefault();
    endDrag();
    const payload = readDragPayload(event);
    if (payload?.type !== 'PROJECT_TO_POOL' || !activeProject) return;
    unassign(payload.itemIds || [payload.itemId]);
  };

  // Nhận trả có kiểm tra: trả mọi món về kho (giữ lịch sử RETURNED). Món có vấn đề được ghi tình trạng
  // ở cả bảng thiết bị/thẻ lẫn dòng "Đã trả về kho" của dự án, trong cùng 1 lần ghi.
  const confirmReturnCheck = async (rows) => {
    const project = activeProject;
    if (!project) return;
    const allIds = rows.flatMap((row) => row.ids);
    const stamp = `trả từ ${project.name}, ${todayLocal().split('-').reverse().join('/')}`;

    const conditions = {};
    rows
      .filter((row) => !row.isGood)
      .forEach((row) => {
        const condition = { health: row.reason, note: `${row.note.trim()} (${stamp})` };
        if (row.kind === 'equipment') conditions[row.ids[0]] = condition;
        else {
          const cardNumbers = parseCardNumbers(row.badCardNumbers);
          row.ids.filter((id) => cardNumbers.has(getTrailingNumber(id))).forEach((id) => (conditions[id] = condition));
        }
      });
    const badCount = Object.keys(conditions).length;

    const succeeded = await returnItems(project, allIds, {
      conditions,
      successMessage: badCount
        ? `Đã nhận trả ${allIds.length} món. ${badCount} món chuyển sang trang Hư hỏng.`
        : `Đã nhận trả ${allIds.length} món, tất cả về kho!`
    });
    if (succeeded) setModalType(null);
  };

  // Trang Hư hỏng: đánh dấu đã sửa xong -> trở lại tình trạng Tốt, cho mượn lại được
  const markFixed = (kind, item) => {
    const table = kind === 'equipment' ? 'equipment' : 'sd_cards';
    const setter = kind === 'equipment' ? setEquipmentList : setSdCardList;
    setter((prev) => prev.map((existing) => (existing.id === item.id ? { ...existing, healthStatus: 'GOOD', note: '' } : existing)));
    syncToDb(
      [supabase.from(table).update({ healthStatus: 'GOOD', note: '' }).eq('id', item.id)],
      `${item.id} đã sẵn sàng cho mượn (trước đó: ${HEALTH_LABELS[item.healthStatus] || item.healthStatus})`
    );
  };

  // Cập nhật tình trạng 1 hay nhiều thẻ nhớ (hư / bảo hành / thất lạc / tốt). Ghi chú kèm ngày cập nhật.
  const updateSdHealth = async (ids, health, note) => {
    const date = todayLocal().split('-').reverse().join('/');
    const patch = { healthStatus: health, note: health === 'GOOD' ? '' : `${note} (${date})` };
    const idSet = new Set(ids);
    setSdCardList((prev) => prev.map((card) => (idSet.has(card.id) ? { ...card, ...patch } : card)));
    const label = HEALTH_LABELS[health] || health;
    return syncToDb(
      [supabase.from('sd_cards').update(patch).in('id', ids)],
      ids.length === 1 ? `${ids[0]}: ${label}` : `Đã cập nhật ${ids.length} thẻ: ${label}`
    );
  };

  const openSdStatus = (prefix, ids = []) => {
    setSdStatusTarget({ prefix, ids, openedAt: Date.now() }); // openedAt: mỗi lần mở là form mới
    setModalType('SD_STATUS');
  };

  const addYear = () => {
    const newYear = prompt('Nhập năm dự án mới:', (Math.max(...yearsList.map(Number)) + 1).toString());
    if (!newYear || !newYear.trim()) return;
    const formatted = newYear.trim();
    if (!/^\d{4}$/.test(formatted)) {
      showToast('Năm không hợp lệ, vui lòng nhập 4 chữ số (VD: 2027).', 'error');
      return;
    }
    if (yearsList.includes(formatted)) {
      showToast(`Năm ${formatted} đã có.`, 'info');
      return;
    }
    const updated = [...yearsList, formatted].sort((left, right) => Number(left) - Number(right));
    setYearsList(updated);
    syncToDb([supabase.from('settings').upsert({ id: 'years_config', years: updated })], `Đã thêm năm ${formatted}`);
  };

  const pickProject = (project) => {
    setActiveProjectId(project.id);
    setActiveYear(project.year.toString());
    setMobileView('project');
  };

  // ----- Ảnh soạn đồ của dự án -----
  const updateProjectPhotos = (projectId, photos) =>
    setProjectList((prev) => prev.map((project) => (project.id === projectId ? { ...project, photos } : project)));

  // Lưu ảnh từ "Quét ảnh" vào dự án (chạy nền sau khi đóng form quét)
  const saveScanPhotos = async (projectId, entries) => {
    if (!entries.length) return;
    const projectName = getProjectName(projectId);
    try {
      const photos = await addProjectPhotos(projectId, entries);
      updateProjectPhotos(projectId, photos);
      showToast(`Đã lưu ${entries.length} ảnh soạn đồ vào ${projectName}`, 'success');
    } catch (error) {
      console.error(error);
      showToast(`Không lưu được ảnh vào dự án: ${error.message || error}`, 'error');
    }
  };

  const deleteActiveProject = async () => {
    const project = activeProject;
    if (!project) return;

    // Thu hồi tất cả món đang mượn về kho rồi mới xóa dự án
    const borrowed = (project.items || []).filter((item) => item.status === 'BORROWED');
    const { equipmentIds, sdIds } = splitItemIds(borrowed);
    applyLocalChange(equipmentIds, sdIds, { status: true, currentProject: null }, null, null);
    setProjectList((prev) => prev.filter((other) => other.id !== project.id));

    const remainingInYear = projectList.filter((other) => other.year.toString() === activeYear.toString() && other.id !== project.id);
    setActiveProjectId(remainingInYear[0]?.id || null);
    setModalType(null);

    await syncToDb([supabase.rpc('delete_project', { p_project_id: project.id })], `Đã xóa dự án "${project.name}" thành công!`);
    // Dọn file ảnh soạn đồ của dự án trong Storage (lỗi cũng không ảnh hưởng gì)
    deleteProjectPhotoFiles(project.photos).catch((error) => console.warn('Không xóa được ảnh dự án', error));
  };

  const openEditEquipment = (item) => {
    setEditingEquipment(item);
    setModalType('EQUIPMENT_EDIT');
  };

  const damagedCount = equipmentList.filter((equipment) => !isHealthy(equipment)).length + sdCardList.filter((card) => !isHealthy(card)).length;
  const projectBorrowedCount = (activeProject?.items || []).filter((item) => item.status === 'BORROWED').length;
  const borrowedItems = (activeProject?.items || []).filter((item) => item.status === 'BORROWED');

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
              onSdStatus={openSdStatus}
              getProjectName={getProjectName}
            />
            <ProjectPanel
              className={mobileView === 'project' ? '' : 'hidden lg:flex'}
              projectList={projectList}
              yearsList={yearsList}
              activeProject={activeProject}
              equipmentList={equipmentList}
              onSelectProject={pickProject}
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
            onSdStatus={openSdStatus}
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

      {modalType === 'SCAN_LABELS' && activeProject && (
        <ScanLabelsModal
          key={activeProject.id}
          project={activeProject}
          equipmentList={equipmentList}
          sdCardList={sdCardList}
          onClose={() => setModalType(null)}
          onBorrow={borrowByIds}
          onSavePhotos={(entries) => saveScanPhotos(activeProject.id, entries)}
          getProjectName={getProjectName}
        />
      )}

      {modalType === 'PROJECT_PHOTOS' && activeProject && (
        <ProjectPhotosModal
          key={activeProject.id}
          project={activeProject}
          equipmentList={equipmentList}
          onClose={() => setModalType(null)}
          onPhotosChanged={updateProjectPhotos}
          showToast={showToast}
        />
      )}

      {modalType === 'SD_STATUS' && sdStatusTarget && (
        <SdStatusModal
          key={sdStatusTarget.openedAt}
          prefix={sdStatusTarget.prefix}
          initialIds={sdStatusTarget.ids}
          sdCardList={sdCardList}
          onClose={() => setModalType(null)}
          onSave={updateSdHealth}
          getProjectName={getProjectName}
        />
      )}

      <ConfirmDeleteModal
        modalType={modalType}
        setModalType={setModalType}
        activeProject={activeProject}
        onConfirmDelete={deleteActiveProject}
      />

      <PrintModal modalType={modalType} setModalType={setModalType} activeProject={activeProject} />
    </div>
  );
}
