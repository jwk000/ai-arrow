// ============================================================
// point.js — 坐标系统、方向常量、工具函数
// ============================================================

/** 方向常量 */
export const Dir = Object.freeze({
  UP:    'up',
  DOWN:  'down',
  LEFT:  'left',
  RIGHT: 'right',
});

/** 各方向的单位向量 {dc, dr} */
export const DIR_VECTOR = {
  [Dir.UP]:    { dc:  0, dr: -1 },
  [Dir.DOWN]:  { dc:  0, dr:  1 },
  [Dir.LEFT]:  { dc: -1, dr:  0 },
  [Dir.RIGHT]: { dc:  1, dr:  0 },
};

/** 反方向映射 */
export const OPPOSITE = {
  [Dir.UP]:    Dir.DOWN,
  [Dir.DOWN]:  Dir.UP,
  [Dir.LEFT]:  Dir.RIGHT,
  [Dir.RIGHT]: Dir.LEFT,
};

/** 所有方向的数组（用于随机打散） */
export const ALL_DIRS = [Dir.UP, Dir.DOWN, Dir.LEFT, Dir.RIGHT];

/** 创建网格坐标点 */
export function point(col, row) {
  return { col, row };
}

/** 判断方向是否水平 */
export function isHorizontal(dir) {
  return dir === Dir.LEFT || dir === Dir.RIGHT;
}

/** 判断方向是否垂直 */
export function isVertical(dir) {
  return dir === Dir.UP || dir === Dir.DOWN;
}

/** 两点是否相等 */
export function ptEqual(a, b) {
  return a.col === b.col && a.row === b.row;
}

/** 按方向移动 */
export function move(p, dir, steps = 1) {
  const v = DIR_VECTOR[dir];
  return point(p.col + v.dc * steps, p.row + v.dr * steps);
}

/** 点到棋盘边界的网格步数 */
export function stepsToEdge(p, dir, cols, rows) {
  switch (dir) {
    case Dir.UP:    return p.row;
    case Dir.DOWN:  return rows - p.row;
    case Dir.LEFT:  return p.col;
    case Dir.RIGHT: return cols - p.col;
  }
}

/** 计算从 origin 沿 direction 到 target 的网格距离
 *  前提：target 在 origin 的 direction 方向上 */
export function gridDist(origin, target) {
  return Math.abs(target.col - origin.col) + Math.abs(target.row - origin.row);
}

/** 线段标准化（保证 min→max 顺序，便于比较） */
export function normSegment(a, b) {
  if (a.col === b.col) {
    return a.row <= b.row
      ? { a: point(a.col, a.row), b: point(b.col, b.row) }
      : { a: point(b.col, b.row), b: point(a.col, a.row) };
  } else {
    return a.col <= b.col
      ? { a: point(a.col, a.row), b: point(b.col, b.row) }
      : { a: point(b.col, b.row), b: point(a.col, a.row) };
  }
}

/** 判断值是否在 [min, max] 区间内（含端点） */
export function inRange(val, min, max) {
  return val >= Math.min(min, max) && val <= Math.max(min, max);
}

/**
 * 判断点 p 是否在线段 seg 上（含端点）。
 * 线段必须是水平或垂直的。
 */
export function isOnSegment(p, seg) {
  const a = seg.a, b = seg.b;
  if (a.row === b.row) {
    // 水平段
    return p.row === a.row && inRange(p.col, a.col, b.col);
  } else {
    // 垂直段
    return p.col === a.col && inRange(p.row, a.row, b.row);
  }
}
