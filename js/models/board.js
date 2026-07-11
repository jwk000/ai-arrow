// ============================================================
// board.js — Board 棋盘模型
// ============================================================

import { ptEqual, point, normSegment, inRange } from './point.js';

export class Board {
  /**
   * @param {number} cols - 网格列数（交叉点 col 范围 0..cols）
   * @param {number} rows - 网格行数（交叉点 row 范围 0..rows）
   */
  constructor(cols, rows) {
    this.gridCols = cols;
    this.gridRows = rows;
    this.arrows = [];
  }

  // ---- 添加 / 移除 ----

  addArrow(arrow) {
    this.arrows.push(arrow);
  }

  removeArrow(id) {
    const idx = this.arrows.findIndex(a => a.id === id);
    if (idx !== -1) this.arrows.splice(idx, 1);
  }

  // ---- 查询 ----

  getArrowById(id) {
    return this.arrows.find(a => a.id === id) || null;
  }

  /** 查找头部在指定位置的箭头 */
  getArrowAtHead(p) {
    return this.arrows.find(a => ptEqual(a.headPos, p)) || null;
  }

  /** 查找顶点在指定位置的第一条箭头 */
  getArrowAtVertex(p) {
    return this.arrows.find(a => a.hasVertex(p)) || null;
  }

  /** 查找包含指定点的第一条箭头（顶点或线段上任意点） */
  getArrowAtPoint(p) {
    return this.arrows.find(a => a.containsPoint(p)) || null;
  }

  get allSegments() {
    return this.arrows.flatMap(a => a.segments);
  }

  // ---- 棋盘范围 ----

  isOnBoard(p) {
    return p.col >= 0 && p.col <= this.gridCols &&
           p.row >= 0 && p.row <= this.gridRows;
  }

  // ---- 占用检查 ----

  /** 网格点是否已被某条箭矢的顶点占用 */
  isPointOccupied(p) {
    return this.arrows.some(a => a.hasVertex(p));
  }

  /** 网格边（线段）是否已被占用 */
  isSegmentOccupied(seg) {
    return this.arrows.some(a => a.hasSegment(seg.a, seg.b));
  }

  /** 两点之间的路径是否与任何已有箭矢重叠 */
  isPathFree(a, b) {
    const seg = normSegment(a, b);
    return !this.isSegmentOccupied(seg);
  }

  /**
   * 完整合法性检查：新箭矢能否放入当前棋盘？
   * 规则：
   *  1. 所有线段不与已有箭矢的线段重叠或交叉
   *  2. 所有顶点不与已有箭矢的顶点重合
   *  3. 所有点都在棋盘内
   */
  canPlaceArrow(arrow) {
    // 1. 所有线段检查
    for (const newSeg of arrow.segments) {
      for (const existing of this.arrows) {
        for (const existSeg of existing.segments) {
          if (segmentsOverlapOrCross(newSeg, existSeg)) {
            return false;
          }
        }
      }
    }

    // 2. 顶点不与已有顶点重合
    for (const v of arrow.vertices) {
      if (!this.isOnBoard(v)) return false;
      if (this.isPointOccupied(v)) return false;
    }

    return true;
  }

  // ---- 克隆 ----

  clone() {
    const b = new Board(this.gridCols, this.gridRows);
    b.arrows = [...this.arrows];
    return b;
  }
}

// ============================================================
// 线段相交 / 重叠检测（均在网格线上，简化为轴对齐）
// ============================================================

/**
 * 两条轴对齐线段是否重叠或交叉。
 * 重叠：同向共线且有公共区间。
 * 交叉：一横一竖且交点在线段内部（含端点）。
 */
export function segmentsOverlapOrCross(s1, s2) {
  const n1 = normSegment(s1.a, s1.b);
  const n2 = normSegment(s2.a, s2.b);
  const h1 = n1.a.row === n1.b.row; // s1 水平？
  const h2 = n2.a.row === n2.b.row; // s2 水平？

  if (h1 && h2) {
    // 两段都水平
    if (n1.a.row !== n2.a.row) return false;
    return n1.a.col < n2.b.col && n2.a.col < n1.b.col;
  }
  if (!h1 && !h2) {
    // 两段都垂直
    if (n1.a.col !== n2.a.col) return false;
    return n1.a.row < n2.b.row && n2.a.row < n1.b.row;
  }

  // 一横一竖
  const horiz = h1 ? n1 : n2;
  const vert  = h1 ? n2 : n1;
  const hy = horiz.a.row;
  const vx = vert.a.col;
  return vx >= horiz.a.col && vx <= horiz.b.col &&
         hy >= vert.a.row   && hy <= vert.b.row;
}
