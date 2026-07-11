// ============================================================
// polyline.js — ArrowPolyline 箭矢折线模型
// ============================================================

import { Dir, DIR_VECTOR, isHorizontal, isVertical, ptEqual, point, normSegment, isOnSegment } from './point.js';

let _nextId = 1;

/** 箭头颜色 — 统一暗色 */
export const ARROW_COLORS = [
  '#1a1a2e',
  '#2d2d44',
  '#3a3a52',
  '#1e1e30',
  '#252538',
  '#33334d',
];

/**
 * 箭矢折线
 *
 * vertices:       GridPoint[] — 折线顶点序列，长度 ≥ 2
 * arrowHeadIndex: number      — 箭头所在顶点的索引（0 或 length-1）
 * arrowDirection: Direction   — 箭头指向
 */
export class ArrowPolyline {
  constructor(vertices, arrowHeadIndex, arrowDirection) {
    this.id = `a${_nextId++}`;
    this.vertices = vertices;
    this.arrowHeadIndex = arrowHeadIndex;
    this.arrowDirection = arrowDirection;
    this.color = null; // 由渲染器分配
  }

  // ---- 派生属性 ----

  /** 所有线段：相邻顶点组成的 {a, b} 数组 */
  get segments() {
    const segs = [];
    for (let i = 0; i < this.vertices.length - 1; i++) {
      segs.push({ a: this.vertices[i], b: this.vertices[i + 1] });
    }
    return segs;
  }

  /** 箭头顶点坐标 */
  get headPos() {
    return this.vertices[this.arrowHeadIndex];
  }

  /** 飞行射线 */
  get flightRay() {
    return { origin: this.headPos, direction: this.arrowDirection };
  }

  /** 身体末端顶点（与箭头相对的一端） */
  get tailPos() {
    return this.arrowHeadIndex === 0
      ? this.vertices[this.vertices.length - 1]
      : this.vertices[0];
  }

  // ---- 查询方法 ----

  /** 某点是否在折线顶点上 */
  hasVertex(p) {
    return this.vertices.some(v => ptEqual(v, p));
  }

  /** 某线段是否属于本折线 */
  hasSegment(a, b) {
    return this.segments.some(s =>
      (ptEqual(s.a, a) && ptEqual(s.b, b)) ||
      (ptEqual(s.a, b) && ptEqual(s.b, a))
    );
  }

  /** 某点是否在折线上（顶点或线段内任意点） */
  containsPoint(p) {
    return this.segments.some(s => isOnSegment(p, s));
  }

  /**
   * 扁平点列表：沿折线路径，每隔一步（一格）取一个点。
   * 从 tail 到 head 排列。
   * 例如顶点 (0,0)→(3,0)→(3,2) 展开为:
   *   [(0,0),(1,0),(2,0),(3,0),(3,1),(3,2)]
   */
  get flatPoints() {
    if (this._flatPoints) return this._flatPoints;
    const pts = [];
    for (let i = 0; i < this.vertices.length - 1; i++) {
      const a = this.vertices[i];
      const b = this.vertices[i + 1];
      const dc = Math.sign(b.col - a.col);
      const dr = Math.sign(b.row - a.row);
      let cur = point(a.col, a.row);
      while (!ptEqual(cur, b)) {
        pts.push(cur);
        cur = point(cur.col + dc, cur.row + dr);
      }
    }
    pts.push(point(this.vertices[this.vertices.length - 1].col, this.vertices[this.vertices.length - 1].row));
    this._flatPoints = pts;
    return pts;
  }

  /** 折线总长（网格步数） */
  get totalSteps() {
    return this.flatPoints.length - 1;
  }

  /**
   * 蛇形爬行动画的当前顶点。
   * headSteps 为头部沿 arrowDirection 向前爬了多少格。
   * 返回当前可见的顶点序列（尾部缩退、头部延长）。
   */
  snakeVertices(headSteps) {
    const flat = this.flatPoints;
    const N = flat.length;
    if (headSteps >= N) return []; // 全部爬出

    const dirVec = DIR_VECTOR[this.arrowDirection];
    const result = [];

    // 头部：从 headPos 向前延伸 headSteps 格
    const extHead = point(
      this.headPos.col + dirVec.dc * headSteps,
      this.headPos.row + dirVec.dr * headSteps
    );
    result.push(extHead);

    // 身体：从 headPos 往后取 N - headSteps - 1 个原始扁平点
    // （去掉尾部被"吃掉"的 headSteps 格）
    const keepCount = N - headSteps;
    for (let i = N - 1; i >= N - keepCount; i--) {
      if (i < 0) break;
      result.push(point(flat[i].col, flat[i].row));
    }

    return result;
  }

  /**
   * 获取从 headPos 出发、沿 arrowDirection、长度为 n 步的射线终点
   * n 为 0 时返回 headPos 自身
   */
  rayPoint(steps) {
    const v = DIR_VECTOR[this.arrowDirection];
    return point(
      this.headPos.col + v.dc * steps,
      this.headPos.row + v.dr * steps
    );
  }

  // ---- 静态工厂 ----

  /**
   * 静态 ID 重置（用于新游戏）
   */
  static resetIdCounter() {
    _nextId = 1;
  }

  /**
   * 根据顶点序列创建箭头。
   * 默认箭头在最后一个顶点，指向最后一段的延伸方向（朝外）。
   */
  static fromVertices(vertices, direction) {
    const headIdx = vertices.length - 1;
    return new ArrowPolyline(vertices, headIdx, direction);
  }
}
