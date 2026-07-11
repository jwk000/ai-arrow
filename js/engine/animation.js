// ============================================================
// animation.js — 动画系统
// ============================================================

import { Dir, DIR_VECTOR } from '../models/point.js';

export const AnimState = Object.freeze({
  IDLE:         'idle',
  FLY_FORWARD:  'fly_forward',
  FLY_BACK:     'fly_back',
  FLY_OUT:      'fly_out',    // 蛇形滑出
});

const FLY_FORWARD_DURATION = 150;
const PAUSE_DURATION      = 80;
const FLY_BACK_DURATION   = 200;
const FLY_OUT_DURATION    = 350;  // 蛇形滑出时长

function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }
function easeInOutQuad(t) { return t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t + 2, 2)/2; }

export class AnimationManager {
  constructor() {
    this._entries = new Map();   // arrowId → { state, offsetHead, alpha, shiftSteps }
    this._timeline = [];         // [{ arrowId, state, duration, elapsed, onTick, onComplete }]
  }

  get isRunning() { return this._timeline.length > 0; }

  /**
   * 获取某箭矢当前的动画状态
   */
  getState(arrowId) {
    const entry = this._entries.get(arrowId);
    if (!entry) return { state: AnimState.IDLE };
    return {
      state:      entry.state,
      offsetHead: entry.offsetHead,
      alpha:      entry.alpha,
      shiftSteps: entry.shiftSteps,
    };
  }

  /**
   * 碰撞弹回：整条蛇向前爬到碰撞点 → 爬回原位
   */
  flyAndReturn(arrow, hitPoint, onComplete) {
    this._cancelArrow(arrow.id);

    // 计算向前爬的网格步数
    const origin = arrow.headPos;
    const blockedSteps = Math.abs(hitPoint.col - origin.col) + Math.abs(hitPoint.row - origin.row);

    // 阶段 1：蛇身向前爬
    this._push(arrow.id, {
      state: AnimState.FLY_FORWARD,
      duration: FLY_FORWARD_DURATION,
      onTick: (t) => {
        this._setShift(arrow.id, blockedSteps * t);
      },
      onComplete: () => {
        setTimeout(() => {
          // 阶段 2：爬回原位
          this._push(arrow.id, {
            state: AnimState.FLY_BACK,
            duration: FLY_BACK_DURATION,
            onTick: (t) => {
              const et = easeOutQuad(t);
              this._setShift(arrow.id, blockedSteps * (1 - et));
            },
            onComplete: () => {
              this._entries.delete(arrow.id);
              onComplete?.();
            },
          });
        }, PAUSE_DURATION);
      },
    });
  }

  /**
   * 蛇形滑出动画：整条折线沿箭头方向滑出画布。
   * gridCols / gridRows 用于计算滑出距离。
   */
  flyOut(arrow, onComplete, gridCols, gridRows) {
    this._cancelArrow(arrow.id);

    // 计算需要滑出的总步数（最远顶点到棋盘边缘 + 余量）
    const maxShift = this._computeShift(arrow, gridCols, gridRows);

    this._push(arrow.id, {
      state: AnimState.FLY_OUT,
      duration: FLY_OUT_DURATION,
      onTick: (t) => {
        const steps = maxShift * easeInOutQuad(t);
        this._setShift(arrow.id, steps);
        // 滑出时同时降低透明度
        this._setAlpha(arrow.id, 1 - t * 0.3);
      },
      onComplete: () => {
        this._entries.delete(arrow.id);
        onComplete?.();
      },
    });
  }

  /** 更新所有动画 */
  update(dt) {
    const completed = [];
    for (const anim of this._timeline) {
      anim.elapsed += dt;
      const progress = Math.min(anim.elapsed / anim.duration, 1);
      anim.onTick?.(progress);
      if (progress >= 1) completed.push(anim);
    }
    for (const anim of completed) {
      const idx = this._timeline.indexOf(anim);
      if (idx !== -1) this._timeline.splice(idx, 1);
      anim.onComplete?.();
    }
  }

  // ---- 内部 ----

  _cancelArrow(arrowId) {
    this._timeline = this._timeline.filter(a => a.arrowId !== arrowId);
    this._entries.delete(arrowId);
  }

  _push(arrowId, spec) {
    spec.arrowId = arrowId;
    spec.elapsed = 0;
    this._timeline.push(spec);
    const entry = this._entries.get(arrowId) || {};
    entry.state = spec.state;
    this._entries.set(arrowId, entry);
  }

  _setShift(arrowId, steps) {
    const entry = this._entries.get(arrowId);
    if (entry) entry.shiftSteps = steps;
  }

  _setAlpha(arrowId, a) {
    const entry = this._entries.get(arrowId);
    if (entry) entry.alpha = a;
  }

  /** 计算整条折线完全滑出画布所需的最小网格步数（+3 余量） */
  _computeShift(arrow, gridCols, gridRows) {
    let max = 0;
    for (const v of arrow.vertices) {
      let d;
      switch (arrow.arrowDirection) {
        case Dir.RIGHT: d = (gridCols - v.col); break;
        case Dir.LEFT:  d = v.col;              break;
        case Dir.DOWN:  d = (gridRows - v.row); break;
        case Dir.UP:    d = v.row;              break;
      }
      if (d > max) max = d;
    }
    return max + 3; // 余量保证完全滑出
  }
}
