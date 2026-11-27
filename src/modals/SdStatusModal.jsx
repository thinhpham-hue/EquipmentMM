import React, { useRef, useState } from "react";
import {
  getGroupPrefix,
  getTrailingNumber,
  isAvailable,
  numberRanges,
  rangeText,
} from "../utils/Helpers";
import {
  FORM_INPUT_CLASS,
  HEALTH_LABELS,
  SD_HEALTH_STATUSES,
  healthTone,
} from "../utils/constants";

const CELL_TONE = {
  bad: "border-rose-500/50 bg-rose-500/15 text-rose-300",
  warn: "border-amber-400/50 bg-amber-400/15 text-amber-300",
};

// Cập nhật tình trạng thẻ nhớ (Tốt / Hư / Bảo hành / Thất lạc) cho 1 hay nhiều thẻ, có thể ở nhiều lô.
// Hiện lô vừa bấm + mọi lô có thẻ đang chọn ở ngoài. Bấm số để chọn, Shift + bấm để chọn cả đoạn (trong 1 lô).
// Thẻ đang ở dự án vẫn cập nhật được (VD: báo mất ngay).
export default function SdStatusModal({
  prefix,
  initialIds = [],
  sdCardList,
  onClose,
  onSave,
  getProjectName,
}) {
  const [prefixes] = useState(() =>
    [...new Set([prefix, ...initialIds.map(getGroupPrefix)])].sort(),
  );
  const lots = prefixes.map((lotPrefix) => ({
    prefix: lotPrefix,
    cards: sdCardList
      .filter((card) => getGroupPrefix(card.id) === lotPrefix)
      .sort((left, right) => getTrailingNumber(left.id) - getTrailingNumber(right.id)),
  }));
  const cards = lots.flatMap((lot) => lot.cards);
  const [selected, setSelected] = useState(
    () => new Set(initialIds.filter((id) => cards.some((card) => card.id === id))),
  );
  const [health, setHealth] = useState("GOOD"); // mặc định Tốt, người dùng tự chọn tình trạng khác
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const anchorRef = useRef(initialIds[0] || null);

  const toggle = (event, card) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const anchorCard = anchorRef.current && cards.find((lotCard) => lotCard.id === anchorRef.current);
      const lot = getGroupPrefix(card.id);
      if (event.shiftKey && anchorCard && getGroupPrefix(anchorCard.id) === lot) {
        const [rangeStart, rangeEnd] = [
          getTrailingNumber(anchorCard.id),
          getTrailingNumber(card.id),
        ].sort((left, right) => left - right);
        cards
          .filter(
            (lotCard) =>
              getGroupPrefix(lotCard.id) === lot &&
              getTrailingNumber(lotCard.id) >= rangeStart &&
              getTrailingNumber(lotCard.id) <= rangeEnd,
          )
          .forEach((lotCard) => next.add(lotCard.id));
      } else if (next.has(card.id)) next.delete(card.id);
      else next.add(card.id);
      return next;
    });
    anchorRef.current = card.id;
  };

  const ids = cards.filter((card) => selected.has(card.id)).map((card) => card.id);
  const needNote = health !== "GOOD";
  const canSave = ids.length > 0 && (!needNote || note.trim()) && !saving;

  const submit = async (event) => {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    const saved = await onSave(ids, health, note.trim());
    setSaving(false);
    if (saved) onClose();
  };

  const shortPrefix = (lotPrefix) => lotPrefix.replace(/^MM-SD-/, "");
  const selectionText = lots
    .map((lot) => {
      const cardNumbers = lot.cards
        .filter((card) => selected.has(card.id))
        .map((card) => getTrailingNumber(card.id));
      if (!cardNumbers.length) return "";
      const rangesText = numberRanges(cardNumbers).map(rangeText).join(", ");
      return lots.length > 1 ? `${shortPrefix(lot.prefix)}: ${rangesText}` : rangesText;
    })
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <form
        onSubmit={submit}
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-hidden shadow-2xl flex flex-col"
      >
        <div className="p-4 border-b border-slate-800 flex items-center gap-2">
          <h3 className="font-bold text-white text-base flex-1 min-w-0">
            <i className="fa-solid fa-sd-card text-indigo-400 mr-2"></i>
            Tình trạng thẻ ·{" "}
            <span className="font-mono text-sm">
              {lots.length === 1 ? prefix : `${lots.length} lô`}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1"
            aria-label="Đóng"
          >
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Chọn thẻ *{" "}
                <span className="font-normal text-slate-500">
                  (Shift + bấm để chọn cả đoạn)
                </span>
              </label>
              {ids.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelected(new Set())}
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Bỏ chọn
                </button>
              )}
            </div>
            {lots.map((lot) => (
              <div key={lot.prefix} className="mb-2 last:mb-0">
                {lots.length > 1 && (
                  <div className="font-mono text-[11px] font-bold text-slate-300 mb-1">
                    {lot.prefix}
                    <span className="ml-1.5 font-sans font-normal text-slate-500">
                      chọn {lot.cards.filter((card) => selected.has(card.id)).length}
                    </span>
                  </div>
                )}
                <div className="grid gap-1 grid-cols-[repeat(auto-fill,minmax(38px,1fr))]">
                  {lot.cards.map((card) => {
                    const tone = healthTone(card.healthStatus);
                    const isSelected = selected.has(card.id);
                    const isOut = !isAvailable(card.status);
                    const title = [
                      card.id,
                      tone
                        ? `${HEALTH_LABELS[card.healthStatus] || card.healthStatus}${card.note ? `: ${card.note}` : ""}`
                        : "Tốt",
                      isOut ? `đang ở ${getProjectName(card.currentProject)}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={(event) => toggle(event, card)}
                        title={title}
                        aria-pressed={isSelected}
                        className={`h-7 rounded-md border font-mono text-[11px] font-bold transition-colors ${
                          isSelected
                            ? "bg-indigo-400 border-indigo-400 text-slate-950"
                            : tone
                              ? CELL_TONE[tone]
                              : `bg-slate-950 text-indigo-200 hover:border-indigo-400 ${isOut ? "border-dashed border-slate-600" : "border-slate-700"}`
                        } ${card.healthStatus === "LOST" && !isSelected ? "line-through" : ""}`}
                      >
                        {getTrailingNumber(card.id)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="text-[10.5px] text-slate-500 mt-1.5">
              Đỏ: hư / thất lạc (gạch ngang) · Vàng: bảo hành · Viền đứt: đang ở
              dự án. Rê chuột lên số để xem ghi chú.
            </p>
          </div>

          <div className="grid grid-cols-[140px_1fr] gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Tình trạng mới *
              </label>
              <select
                value={health}
                onChange={(event) => setHealth(event.target.value)}
                className={FORM_INPUT_CLASS}
              >
                {SD_HEALTH_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {needNote ? "Mô tả *" : "Ghi chú"}
              </label>
              <input
                type="text"
                value={needNote ? note : ""}
                disabled={!needNote}
                onChange={(event) => setNote(event.target.value)}
                placeholder={
                  needNote
                    ? health === "LOST"
                      ? "VD: mất ở dự án ABC, đã tìm không thấy"
                      : "VD: không nhận thẻ, báo lỗi ghi"
                    : "Về Tốt thì xóa ghi chú cũ"
                }
                className={`${FORM_INPUT_CLASS} disabled:opacity-50`}
              />
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-800 flex items-center gap-2">
          <span className="text-[11px] text-slate-400 flex-1 min-w-0 truncate">
            {ids.length ? (
              <>
                {ids.length} thẻ:{" "}
                <span className="font-mono text-slate-200">{selectionText}</span>
              </>
            ) : (
              "Chưa chọn thẻ nào"
            )}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:bg-slate-800"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? "Đang lưu…" : "Lưu tình trạng"}
          </button>
        </div>
      </form>
    </div>
  );
}
