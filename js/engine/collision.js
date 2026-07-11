// ============================================================
// collision.js — 碰撞检测：射线 vs 线段 / 射线 vs 箭矢集合
// ============================================================

import { Dir, isHorizontal, isVertical, ptEqual, point } from '../models/point.js';

/**
 * 单次射线投射结果
 * @typedef {{ hit: boolean, arrowId?: string, point?: {col,row}, steps?: number }} RayResult
 */

/**
 * 对棋盘上所有箭矢进行射线检测（排除 flyingId 自身）。
 *
 * @param {{ origin: {col,row}, direction: string }} ray
 * @param {ArrowPolyline[]} arrows   - 所有箭矢
 * @param {string} excludeId        - 排除的箭矢 ID（自身）
 * @returns {RayResult}
 */
export function raycast(ray, arrows, excludeId) {
  let closestSteps = Infinity;
  let closestArrowId = null;
  let closestPoint = null;

  for (const arrow of arrows) {
    if (arrow.id === excludeId) continue;

    for (const seg of arrow.segments) {
      const result = raySegmentHit(ray, seg);
      if (result && result.steps < closestSteps) {
        closestSteps = result.steps;
        closestArrowId = arrow.id;
        closestPoint = result.point;
      }
    }
  }

  if (closestArrowId === null) {
    return { hit: false };
  }
  return {
    hit: true,
    arrowId: closestArrowId,
    point: closestPoint,
    steps: closestSteps,
  };
}

/**
 * 射线 vs 单条线段（轴对齐），包含共线重叠检测。
 *
 * @param {{ origin, direction }} ray
 * @param {{ a: {col,row}, b: {col,row} }} seg
 * @returns {{ point: {col,row}, steps: number } | null}
 */
function raySegmentHit(ray, seg) {
  const { origin, direction } = ray;
  const segHoriz = seg.a.row === seg.b.row;
  const rayHoriz = isHorizontal(direction);

  // ---- 垂直相交（一横一竖）----
  if (rayHoriz !== segHoriz) {
    return _crossHit(ray, seg, rayHoriz);
  }

  // ---- 共线重叠（同向）----
  return _collinearHit(ray, seg, rayHoriz);
}

/** 垂直相交：一横一竖 */
function _crossHit(ray, seg, rayHoriz) {
  const { origin, direction } = ray;

  if (rayHoriz) {
    // 水平射线 vs 垂直线段
    const segCol = seg.a.col;
    const segRowMin = Math.min(seg.a.row, seg.b.row);
    const segRowMax = Math.max(seg.a.row, seg.b.row);

    if (origin.row < segRowMin || origin.row > segRowMax) return null;

    if (direction === Dir.RIGHT && segCol <= origin.col) return null;
    if (direction === Dir.LEFT  && segCol >= origin.col) return null;

    const hitPoint = point(segCol, origin.row);
    if (ptEqual(hitPoint, origin)) return null;

    return { point: hitPoint, steps: Math.abs(segCol - origin.col) };
  } else {
    // 垂直线段 vs 水平线段
    const segRow = seg.a.row;
    const segColMin = Math.min(seg.a.col, seg.b.col);
    const segColMax = Math.max(seg.a.col, seg.b.col);

    if (origin.col < segColMin || origin.col > segColMax) return null;

    if (direction === Dir.DOWN && segRow <= origin.row) return null;
    if (direction === Dir.UP   && segRow >= origin.row) return null;

    const hitPoint = point(origin.col, segRow);
    if (ptEqual(hitPoint, origin)) return null;

    return { point: hitPoint, steps: Math.abs(segRow - origin.row) };
  }
}

/** 共线重叠：射线与线段同向（都是横或都是竖） */
function _collinearHit(ray, seg, rayHoriz) {
  const { origin, direction } = ray;

  if (rayHoriz) {
    // 两段都水平
    if (origin.row !== seg.a.row) return null; // 不同行

    const segMin = Math.min(seg.a.col, seg.b.col);
    const segMax = Math.max(seg.a.col, seg.b.col);

    if (direction === Dir.RIGHT) {
      // 射线向右：线段需要在原点右边
      if (segMax <= origin.col) return null;
      // 最近交点 = 线段最左端，但不超过原点
      const hitCol = Math.max(segMin, origin.col + 1); // +1 避免原点自身
      if (hitCol > segMax) return null;
      const hitPoint = point(hitCol, origin.row);
      // 排除原点恰好在 segMin 的情况
      if (ptEqual(hitPoint, origin)) return null;
      return { point: hitPoint, steps: hitCol - origin.col };
    } else {
      // LEFT
      if (segMin >= origin.col) return null;
      const hitCol = Math.min(segMax, origin.col - 1);
      if (hitCol < segMin) return null;
      const hitPoint = point(hitCol, origin.row);
      if (ptEqual(hitPoint, origin)) return null;
      return { point: hitPoint, steps: origin.col - hitCol };
    }
  } else {
    // 两段都垂直
    if (origin.col !== seg.a.col) return null; // 不同列

    const segMin = Math.min(seg.a.row, seg.b.row);
    const segMax = Math.max(seg.a.row, seg.b.row);

    if (direction === Dir.DOWN) {
      if (segMax <= origin.row) return null;
      const hitRow = Math.max(segMin, origin.row + 1);
      if (hitRow > segMax) return null;
      const hitPoint = point(origin.col, hitRow);
      if (ptEqual(hitPoint, origin)) return null;
      return { point: hitPoint, steps: hitRow - origin.row };
    } else {
      // UP
      if (segMin >= origin.row) return null;
      const hitRow = Math.min(segMax, origin.row - 1);
      if (hitRow < segMin) return null;
      const hitPoint = point(origin.col, hitRow);
      if (ptEqual(hitPoint, origin)) return null;
      return { point: hitPoint, steps: origin.row - hitRow };
    }
  }
}
