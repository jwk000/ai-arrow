// ============================================================
// input.js — 鼠标 / 触摸输入处理
// ============================================================

/**
 * 将 Canvas 像素坐标转换为网格坐标（最近交叉点）
 *
 * @param {number} canvasX
 * @param {number} canvasY
 * @param {{ padding: number, cellSize: number }} layout
 * @returns {{ col: number, row: number }}
 */
export function pixelToGrid(canvasX, canvasY, layout) {
  const col = Math.round((canvasX - layout.padding) / layout.cellSize);
  const row = Math.round((canvasY - layout.padding) / layout.cellSize);
  return { col, row };
}

/**
 * 将网格坐标转换为 Canvas 像素坐标
 */
export function gridToPixel(col, row, layout) {
  return {
    x: layout.padding + col * layout.cellSize,
    y: layout.padding + row * layout.cellSize,
  };
}

/**
 * 判断点击位置是否在箭头头部的命中区域内
 *
 * @param {{ x: number, y: number }} clickPixel
 * @param {{ x: number, y: number }} arrowPixel  - 箭头头部的像素位置
 * @param {number} hitRadius                      - 命中半径（像素）
 */
export function isHit(clickPixel, arrowPixel, hitRadius) {
  const dx = clickPixel.x - arrowPixel.x;
  const dy = clickPixel.y - arrowPixel.y;
  return dx * dx + dy * dy <= hitRadius * hitRadius;
}

/**
 * 绑定输入事件到 Canvas
 *
 * @param {HTMLCanvasElement} canvas
 * @param {(gridPoint: {col,row}) => void} onClick
 * @param {{ padding: number, cellSize: number }} layout
 * @returns {{ dispose: () => void }}
 */
export function bindInput(canvas, onClick, layout) {
  function handler(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const gp = pixelToGrid(x, y, layout);
    onClick(gp);
  }

  canvas.addEventListener('click', handler);
  // 移动端
  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    if (e.changedTouches.length === 1) {
      handler(e.changedTouches[0]);
    }
  });

  return {
    dispose() {
      canvas.removeEventListener('click', handler);
    },
  };
}
