import React, { useEffect, useMemo, useRef, useState } from 'react';
import { canBorrow, isAvailable, isHealthy } from '../utils/Helpers';
import { HEALTH_LABELS } from '../utils/constants';
import { AI_BATCH_SIZE, buildLabelIndex, readLabelsFromImage, readLabelsWithAi, releaseLabelReader } from '../utils/labelScan';

const SOURCE_LABELS = { legacy: 'nhãn mã cũ', sub: 'nhãn thiết bị con → cả bộ' };

// Quét ảnh chụp lúc soạn đồ: đọc mã trên nhãn, hiện danh sách để xác nhận rồi thêm vào show.
// Món khớp chính xác được tick sẵn; món "gần đúng" (OCR đọc sai 1-2 ký tự) phải tự tick.
// onSavePhotos(entries): lưu ảnh đã quét vào dự án, entries = [{ file, source: 'scan', itemIds }].
export default function ScanLabelsModal({ project, equipmentList, sdCardList, onClose, onBorrow, onSavePhotos, getProjectName }) {
  const [photos, setPhotos] = useState([]); // [{ key, name, previewUrl, status, progress, error, text }]
  const [found, setFound] = useState({}); // itemId -> { kind, itemId, certain, sources:Set, photoNumbers:Set, readTexts:Set }
  const [checked, setChecked] = useState(new Set());
  const [showRawText, setShowRawText] = useState(false);
  const [savePhotos, setSavePhotos] = useState(true); // lưu ảnh vào dự án khi thêm vào show
  const cameraInput = useRef(null);
  const fileInput = useRef(null);
  const queue = useRef(Promise.resolve());
  const isMounted = useRef(true);
  const photoCounter = useRef(0); // số thứ tự ảnh (1, 2, 3…) hiển thị trong kết quả
  const previewUrls = useRef([]);
  const filesByKey = useRef({}); // giữ file gốc để bấm "Thử lại" khi đọc lỗi
  const aiFailure = useRef(''); // AI lỗi (chưa cấu hình / mất mạng) -> các ảnh sau đọc bằng máy luôn
  const [aiNotice, setAiNotice] = useState('');
  const [aiWaitNotice, setAiWaitNotice] = useState(''); // đang chờ hạn mức AI để thử lại
  const pendingPhotos = useRef([]); // ảnh chờ gom nhóm gửi AI: [{ key, photoNumber }]
  const batchTimer = useRef(null);

  const labelIndex = useMemo(() => buildLabelIndex(equipmentList, sdCardList), [equipmentList, sdCardList]);
  const equipmentById = useMemo(() => new Map(equipmentList.map((equipment) => [equipment.id, equipment])), [equipmentList]);
  const cardById = useMemo(() => new Map(sdCardList.map((card) => [card.id, card])), [sdCardList]);
  const itemOf = (result) => (result.kind === 'equipment' ? equipmentById.get(result.itemId) : cardById.get(result.itemId));

  useEffect(() => {
    isMounted.current = true;
    const createdUrls = previewUrls.current; // cùng 1 mảng, ảnh thêm sau cũng nằm trong đây
    return () => {
      isMounted.current = false;
      releaseLabelReader();
      clearTimeout(batchTimer.current);
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const updatePhoto = (key, patch) =>
    setPhotos((previous) => previous.map((photo) => (photo.key === key ? { ...photo, ...patch } : photo)));

  const recordMatches = (photoNumber, matches) => {
    // Món khớp chính xác và còn mượn được -> tick sẵn
    const certainIds = matches.filter((match) => match.certain).map((match) => match.entry.itemId);
    setChecked((previous) => {
      const next = new Set(previous);
      certainIds.forEach((itemId) => {
        if (canBorrow(equipmentById.get(itemId) || cardById.get(itemId))) next.add(itemId);
      });
      return next;
    });
    setFound((previous) => {
      const next = { ...previous };
      matches.forEach(({ entry, certain, readText, partial, candidateCount }) => {
        const existing = next[entry.itemId];
        const result = existing
          ? { ...existing, sources: new Set(existing.sources), photoNumbers: new Set(existing.photoNumbers), readTexts: new Set(existing.readTexts) }
          : {
              kind: entry.kind,
              itemId: entry.itemId,
              certain: false,
              partial: true,
              candidateCount: Infinity,
              sources: new Set(),
              photoNumbers: new Set(),
              readTexts: new Set()
            };
        result.certain = result.certain || certain;
        // "Một phần mã" chỉ khi mọi lần đọc đều chỉ thấy 1 phần; giữ số mã có thể ít nhất
        result.partial = result.partial && Boolean(partial);
        if (partial) result.candidateCount = Math.min(result.candidateCount, candidateCount);
        result.sources.add(entry.source);
        result.photoNumbers.add(photoNumber);
        result.readTexts.add(readText);
        next[entry.itemId] = result;
      });
      return next;
    });
  };

  const addFiles = (fileList) => {
    const files = [...(fileList || [])].filter((file) => file.type.startsWith('image/'));
    files.forEach((file) => {
      photoCounter.current += 1;
      const photoNumber = photoCounter.current;
      const key = `${Date.now()}-${photoNumber}`;
      const previewUrl = URL.createObjectURL(file);
      previewUrls.current.push(previewUrl);
      filesByKey.current[key] = file;
      setPhotos((previous) => [
        ...previous,
        { key, photoNumber, name: file.name, previewUrl, status: 'waiting', progress: 0, error: '', text: '', matchCount: 0 }
      ]);
      queueReading(key, photoNumber);
    });
  };

  // Gom ảnh thành nhóm (tối đa AI_BATCH_SIZE) để gửi AI 1 lần, tiết kiệm lượt gọi.
  // Chọn nhiều ảnh cùng lúc -> gửi ngay; chụp từng ảnh bằng camera -> chờ 3 giây sau ảnh cuối để gom thêm.
  const BATCH_WAIT_MS = 3000;
  const queueReading = (key, photoNumber) => {
    updatePhoto(key, { status: 'waiting', progress: 0, error: '' });
    pendingPhotos.current.push({ key, photoNumber });
    clearTimeout(batchTimer.current);
    if (pendingPhotos.current.length >= AI_BATCH_SIZE) flushPending();
    else batchTimer.current = setTimeout(flushPending, BATCH_WAIT_MS);
  };

  const flushPending = () => {
    clearTimeout(batchTimer.current);
    while (pendingPhotos.current.length) {
      const batch = pendingPhotos.current.splice(0, AI_BATCH_SIZE);
      queue.current = queue.current.then(() => readBatch(batch));
    }
  };

  const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

  const finishPhoto = ({ key, photoNumber }, result, method) => {
    recordMatches(photoNumber, result.matches);
    updatePhoto(key, {
      status: 'done',
      progress: 1,
      text: result.text,
      matchCount: result.matches.length,
      itemIds: [...new Set(result.matches.map((match) => match.entry.itemId))],
      method
    });
  };

  // Đọc 1 nhóm ảnh: AI trước; AI quá hạn mức thì chờ rồi thử lại; AI không dùng được thì đọc trên máy từng ảnh.
  const readBatch = async (batch) => {
    if (!isMounted.current) return;
    batch.forEach(({ key }) => updatePhoto(key, { status: 'reading', progress: 0.3 }));

    if (!aiFailure.current) {
      for (let attempt = 1; attempt <= 3 && isMounted.current; attempt++) {
        try {
          const results = await readLabelsWithAi(
            batch.map(({ key }) => filesByKey.current[key]),
            labelIndex
          );
          if (!isMounted.current) return;
          setAiWaitNotice('');
          batch.forEach((photo, index) => finishPhoto(photo, results[index], 'ai'));
          return;
        } catch (error) {
          console.warn('AI đọc nhãn thất bại', error);
          if (error?.rateLimited && !error.perDay && attempt < 3) {
            const seconds = Math.min(60, Math.max(5, error.retryAfterSeconds || 30));
            setAiWaitNotice(`AI đang quá hạn mức (gói miễn phí giới hạn số lần gọi mỗi phút), tự thử lại sau ${seconds} giây…`);
            await wait(seconds * 1000);
            continue;
          }
          aiFailure.current = error?.message || String(error);
          if (isMounted.current) {
            setAiWaitNotice('');
            setAiNotice(aiFailure.current);
          }
          break;
        }
      }
    }

    // Dự phòng: đọc chữ trên máy, từng ảnh một
    for (const photo of batch) {
      if (!isMounted.current) return;
      try {
        const result = await readLabelsFromImage(filesByKey.current[photo.key], labelIndex, (progress) =>
          updatePhoto(photo.key, { progress })
        );
        if (!isMounted.current) return;
        finishPhoto(photo, result, 'device');
      } catch (error) {
        console.error('Đọc ảnh nhãn thất bại', error);
        updatePhoto(photo.key, { status: 'error', error: error?.message || String(error) });
      }
    }
  };

  const results = Object.values(found).map((result) => {
    const item = itemOf(result);
    let state = 'ready';
    let reason = '';
    if (!item) state = 'missing';
    else if (!isAvailable(item.status) && item.currentProject === project.id) {
      state = 'already';
      reason = 'Đã có trong show này';
    } else if (!isAvailable(item.status)) {
      state = 'blocked';
      reason = `Đang ở ${getProjectName(item.currentProject)}`;
    } else if (!isHealthy(item)) {
      state = 'blocked';
      reason = HEALTH_LABELS[item.healthStatus] || item.healthStatus;
    }
    return { ...result, item, state, reason };
  });
  const order = { ready: 0, already: 1, blocked: 2, missing: 3 };
  results.sort(
    (left, right) =>
      order[left.state] - order[right.state] || Number(right.certain) - Number(left.certain) || left.itemId.localeCompare(right.itemId)
  );

  const selectable = results.filter((result) => result.state === 'ready');
  const selectedResults = selectable.filter((result) => checked.has(result.itemId));
  const isReading = photos.some((photo) => photo.status === 'waiting' || photo.status === 'reading');

  const toggle = (itemId) =>
    setChecked((previous) => {
      const next = new Set(previous);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });

  const confirmSelection = () => {
    const equipmentIds = selectedResults.filter((result) => result.kind === 'equipment').map((result) => result.itemId);
    const sdIds = selectedResults.filter((result) => result.kind === 'sdCard').map((result) => result.itemId);
    if (!equipmentIds.length && !sdIds.length) return;
    onBorrow(equipmentIds, sdIds);
    if (savePhotos && photos.length) {
      onSavePhotos(
        photos
          .filter((photo) => filesByKey.current[photo.key])
          .map((photo) => ({ file: filesByKey.current[photo.key], source: 'scan', itemIds: photo.itemIds || [] }))
      );
    }
    onClose();
  };

  const buttonClass = 'px-3 py-2 rounded-lg text-xs font-semibold border';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-hidden shadow-2xl flex flex-col">
        <div className="p-4 border-b border-slate-800 flex items-center gap-2">
          <h3 className="font-bold text-white text-base flex-1 min-w-0 truncate">
            <i className="fa-solid fa-camera text-blue-400 mr-2"></i>
            Quét ảnh soạn đồ · {project.name}
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1" aria-label="Đóng">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => cameraInput.current?.click()}
              className={`${buttonClass} bg-blue-600 hover:bg-blue-500 text-white border-blue-500`}
            >
              <i className="fa-solid fa-camera mr-1"></i> Chụp ảnh
            </button>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className={`${buttonClass} bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700`}
            >
              <i className="fa-solid fa-images mr-1"></i> Chọn ảnh
            </button>
            <span className="text-[11px] text-slate-500 flex-1 min-w-[200px]">
              Chụp gần, đủ sáng, nhãn quay về phía máy. Một ảnh có thể chứa nhiều nhãn.
            </span>
            <input
              ref={cameraInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = '';
              }}
            />
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = '';
              }}
            />
          </div>

          {photos.length > 0 && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
              {photos.map((photo) => (
                <div key={photo.key} className="relative aspect-square rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
                  <img src={photo.previewUrl} alt="" className="w-full h-full object-cover" />
                  <span className="absolute top-1 left-1 px-1.5 rounded bg-slate-900/90 text-[10px] font-bold text-white">
                    {photo.photoNumber}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 bg-slate-950/85 px-1.5 py-1 text-[10px] font-semibold">
                    {photo.status === 'waiting' && <span className="text-slate-400">Chờ đọc…</span>}
                    {photo.status === 'reading' && (
                      <span className="text-blue-300">
                        <i className="fa-solid fa-spinner fa-spin mr-1"></i>
                        {Math.round(photo.progress * 100)}%
                      </span>
                    )}
                    {photo.status === 'done' && (
                      <span className={photo.matchCount ? 'text-emerald-300' : 'text-amber-300'}>
                        {photo.method === 'ai' ? 'AI · ' : ''}
                        {photo.matchCount ? `Thấy ${photo.matchCount} mã` : 'Không thấy mã'}
                      </span>
                    )}
                    {photo.status === 'error' && (
                      <button
                        type="button"
                        onClick={() => queueReading(photo.key, photo.photoNumber)}
                        title={`Lỗi: ${photo.error}`}
                        className="text-rose-300 hover:text-rose-200 underline underline-offset-2"
                      >
                        Lỗi · Thử lại
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {aiWaitNotice && (
            <div className="text-[11px] text-blue-200 bg-blue-500/10 border border-blue-500/30 rounded-lg px-2.5 py-1.5">
              <i className="fa-solid fa-hourglass-half mr-1"></i>
              {aiWaitNotice}
            </div>
          )}

          {aiNotice && (
            <div className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
              <i className="fa-solid fa-robot mr-1"></i>
              Chưa dùng được AI ({aiNotice}), đang đọc bằng máy nên kém chính xác hơn.
            </div>
          )}

          {photos.some((photo) => photo.status === 'error') && (
            <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
              <i className="fa-solid fa-triangle-exclamation mr-1"></i>
              {photos.find((photo) => photo.status === 'error').error} Bấm "Thử lại" trên ảnh bị lỗi.
            </div>
          )}

          {photos.length === 0 && (
            <div className="text-center text-slate-500 text-xs py-10 border border-dashed border-slate-800 rounded-xl">
              <i className="fa-solid fa-boxes-packing text-2xl mb-2 block"></i>
              Chụp ảnh đồ đã soạn cho show. App đọc mã trên nhãn và liệt kê để bạn xác nhận.
              <span className="block mt-1 text-slate-600">Lần đầu cần tải bộ đọc chữ (vài MB), các lần sau nhanh hơn.</span>
            </div>
          )}

          {results.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-400 uppercase">Tìm thấy {results.length} món</span>
                {selectable.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setChecked(
                        selectedResults.length === selectable.length ? new Set() : new Set(selectable.map((result) => result.itemId))
                      )
                    }
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    {selectedResults.length === selectable.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                  </button>
                )}
              </div>
              {results.map((result) => {
                const isSelectable = result.state === 'ready';
                const isChecked = isSelectable && checked.has(result.itemId);
                const name =
                  result.kind === 'sdCard' ? `Thẻ nhớ ${result.item?.capacity || ''}`.trim() : result.item?.name || result.itemId;
                const notes = [...result.sources].map((source) => SOURCE_LABELS[source]).filter(Boolean);
                return (
                  <label
                    key={result.itemId}
                    className={`flex items-start gap-2.5 rounded-lg border px-2.5 py-2 ${
                      isSelectable ? 'cursor-pointer hover:border-slate-600' : 'opacity-60'
                    } ${isChecked ? 'border-blue-500/60 bg-blue-500/10' : 'border-slate-800 bg-slate-950/50'}`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-blue-600"
                      disabled={!isSelectable}
                      checked={isChecked}
                      onChange={() => toggle(result.itemId)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs text-slate-100 font-semibold">{name}</span>
                        {!result.certain && (
                          <span className="px-1.5 py-px rounded text-[10px] font-bold bg-amber-400/15 text-amber-300 border border-amber-400/30">
                            {!result.partial
                              ? 'Gần đúng, kiểm tra lại'
                              : result.candidateCount > 1
                                ? `Mã bị che · 1 trong ${result.candidateCount} mã có thể`
                                : 'Chỉ đọc được 1 phần mã, kiểm tra lại'}
                          </span>
                        )}
                        {result.reason && (
                          <span className="px-1.5 py-px rounded text-[10px] font-bold bg-slate-800 text-slate-300">{result.reason}</span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-blue-400">{result.itemId}</div>
                      <div className="text-[10.5px] text-slate-500 truncate">
                        Ảnh {[...result.photoNumbers].join(', ')} · đọc được: “{[...result.readTexts][0]}”
                        {notes.length > 0 && ` · ${notes.join(', ')}`}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          {photos.some((photo) => photo.status === 'done') && (
            <div>
              <button type="button" onClick={() => setShowRawText((isShown) => !isShown)} className="text-[11px] text-slate-500 hover:text-slate-300">
                <i className={`fa-solid fa-chevron-${showRawText ? 'down' : 'right'} mr-1`}></i>
                Chữ app đọc được (để kiểm tra khi thiếu món)
              </button>
              {showRawText && (
                <div className="mt-1.5 space-y-1.5">
                  {photos
                    .filter((photo) => photo.status === 'done')
                    .map((photo) => (
                      <pre
                        key={photo.key}
                        className="text-[10.5px] text-slate-400 bg-slate-950 border border-slate-800 rounded-lg p-2 whitespace-pre-wrap max-h-32 overflow-y-auto"
                      >
                        Ảnh {photo.photoNumber}:{'\n'}
                        {photo.text.trim() || '(không đọc được chữ nào)'}
                      </pre>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-800 flex items-center gap-2 flex-wrap">
          <div className="flex-1 min-w-[180px]">
            <div className="text-[11px] text-slate-400">
              {isReading ? 'Đang đọc ảnh…' : selectable.length ? `Đã chọn ${selectedResults.length}/${selectable.length} món thêm được` : ''}
            </div>
            {photos.length > 0 && (
              <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-blue-600"
                  checked={savePhotos}
                  onChange={(event) => setSavePhotos(event.target.checked)}
                />
                Lưu {photos.length} ảnh vào dự án
              </label>
            )}
          </div>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:bg-slate-800">
            Hủy
          </button>
          <button
            type="button"
            onClick={confirmSelection}
            disabled={!selectedResults.length}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Thêm {selectedResults.length || ''} món vào show
          </button>
        </div>
      </div>
    </div>
  );
}
