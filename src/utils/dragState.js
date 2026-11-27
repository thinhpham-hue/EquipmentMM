// Loại món đang được kéo, để vùng thả biết có nhận hay không ngay trong lúc kéo
// (dataTransfer.getData chỉ đọc được khi thả). 'in' = từ Kho sang Dự án, 'out' = từ Dự án về Kho.
export const dragState = { kind: null };

export const startDrag = (event, kind, payload, label) => {
  dragState.kind = kind;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', JSON.stringify(payload));
  if (label) {
    const ghost = document.createElement('div');
    ghost.textContent = label;
    ghost.style.cssText =
      'position:fixed;top:-1000px;left:-1000px;padding:6px 12px;border-radius:10px;background:#2563eb;color:#fff;font:700 12px sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.4)';
    document.body.appendChild(ghost);
    event.dataTransfer.setDragImage(ghost, 10, 10);
    setTimeout(() => ghost.remove(), 0);
  }
};

export const endDrag = () => {
  dragState.kind = null;
};
