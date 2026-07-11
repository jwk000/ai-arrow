// ============================================================
// renderer.js — Canvas 渲染器（固定 600×800 画布）
// ============================================================

import { Dir, DIR_VECTOR, point } from '../models/point.js';
import { ARROW_COLORS } from '../models/polyline.js';
import { AnimState } from './animation.js';

/** 画布固定尺寸 */
export const CANVAS_W = 600;
export const CANVAS_H = 800;

/** 默认布局 */
export const LAYOUT = {
  padding: 30,
  cellSize: 60,       // 默认 Easy，由 Game.start 覆盖
  lineWidth: 6,
  arrowHeadSize: 10,
  hitRadius: 20,
  dotRadius: 1.5,
};

/**
 * 主渲染器
 */
export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Board} board
   * @param {AnimationManager} anim
   * @param {object} [opts]
   */
  constructor(canvas, board, anim, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.board = board;
    this.anim = anim;
    this.layout = { ...LAYOUT, ...opts.layout };

    // 悬停 / 选中
    this._colorIdx = 0;
  }

  /** 初始化 Canvas 为固定 600×800 */
  initSize() {
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;
  }

  /** 分配颜色 */
  assignColors() {
    for (const arrow of this.board.arrows) {
      if (!arrow.color) {
        arrow.color = ARROW_COLORS[this._colorIdx % ARROW_COLORS.length];
        this._colorIdx++;
      }
    }
  }

  /** 每帧渲染 */
  render() {
    const ctx = this.ctx;
    const { padding, cellSize, dotRadius } = this.layout;
    const { gridCols, gridRows } = this.board;
    const gw = gridCols * cellSize;
    const gh = gridRows * cellSize;

    // —— 清屏 ——
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // —— 动态暖色渐变背景 ——
    const t = performance.now() * 0.0001;
    const hue1 = (30 + Math.sin(t) * 10) % 360;     // 橙金
    const hue2 = (15 + Math.cos(t * 1.3) * 8) % 360; // 暖琥珀
    const grad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
    grad.addColorStop(0, `hsl(${hue1}, 60%, 92%)`);
    grad.addColorStop(0.5, `hsl(${hue2}, 50%, 95%)`);
    grad.addColorStop(1, `hsl(${hue1}, 55%, 88%)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // —— 棋盘区域（半透明白） ——
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(padding, padding, gw, gh);

    // —— 网格交叉点 ——
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    for (let col = 0; col <= gridCols; col++) {
      for (let row = 0; row <= gridRows; row++) {
        const px = padding + col * cellSize;
        const py = padding + row * cellSize;
        ctx.beginPath();
        ctx.arc(px, py, dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // —— 箭矢 ——
    for (const arrow of this.board.arrows) {
      const animState = this.anim.getState(arrow.id);
      const alpha = animState.alpha != null ? animState.alpha : 1;

      const isMoving = (animState.state === AnimState.FLY_OUT || animState.state === AnimState.FLY_FORWARD || animState.state === AnimState.FLY_BACK);

      if (isMoving && animState.shiftSteps != null) {
        // 蛇形爬行（飞出、前爬、回爬）：头部增长、尾部缩退
        const headSteps = Math.floor(animState.shiftSteps);
        const snakeVerts = arrow.snakeVertices(headSteps);
        if (snakeVerts.length >= 2) {
          // 飞出时需要裁剪（蛇会爬出画布），弹回时不需要（蛇在画布内）
          if (animState.state === AnimState.FLY_OUT) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(padding, padding, gw, gh);
            ctx.clip();
          }
          this._drawVertexList(snakeVerts, arrow.color, alpha);
          this._drawHeadAt(snakeVerts[0], arrow.arrowDirection, arrow.color, alpha);
          if (animState.state === AnimState.FLY_OUT) ctx.restore();
        }
      } else {
        // 静止
        this._drawBody(arrow, alpha);
        this._drawHeadAt(arrow.headPos, arrow.arrowDirection, arrow.color, alpha);
      }
    }

    // 暂无悬停/选中效果（移动端不需要）
  }

  // ---- 内部绘制 ----

  /** 绘制折线身体（原始位置） */
  _drawBody(arrow, alpha) {
    this._drawVertexList(arrow.vertices, arrow.color, alpha);
  }

  /** 用顶点列表绘制折线 */
  _drawVertexList(verts, color, alpha) {
    const ctx = this.ctx;
    const { padding, cellSize, lineWidth } = this.layout;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(padding + verts[0].col * cellSize, padding + verts[0].row * cellSize);
    for (let i = 1; i < verts.length; i++) {
      ctx.lineTo(padding + verts[i].col * cellSize, padding + verts[i].row * cellSize);
    }
    ctx.stroke();
    ctx.restore();
  }

  /** 在指定位置绘制箭头头部 */
  _drawHeadAt(pos, dir, color, alpha) {
    const ctx = this.ctx;
    const { padding, cellSize, arrowHeadSize: hs } = this.layout;
    const px = padding + pos.col * cellSize;
    const py = padding + pos.row * cellSize;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.translate(px, py);
    _rotateDir(ctx, dir);
    _triangle(ctx, hs);
    ctx.restore();
  }

  /** 像素 → 网格坐标 */
  pixelToGrid(canvasX, canvasY) {
    const { padding, cellSize } = this.layout;
    return {
      col: Math.round((canvasX - padding) / cellSize),
      row: Math.round((canvasY - padding) / cellSize),
    };
  }
}

// ---- 独立绘制辅助 ----

function _rotateDir(ctx, dir) {
  switch (dir) {
    case Dir.RIGHT: ctx.rotate(0);            break;
    case Dir.DOWN:  ctx.rotate(Math.PI / 2);  break;
    case Dir.LEFT:  ctx.rotate(Math.PI);      break;
    case Dir.UP:    ctx.rotate(-Math.PI / 2); break;
  }
}

function _triangle(ctx, hs) {
  // 圆润可爱的箭头
  ctx.beginPath();
  ctx.moveTo(hs, 0);
  ctx.quadraticCurveTo(hs * 0.3, -hs * 0.55, -hs * 0.5, -hs * 0.65);
  ctx.quadraticCurveTo(-hs * 0.9, -hs * 0.15, -hs * 0.5, hs * 0.65);
  ctx.quadraticCurveTo(hs * 0.3, hs * 0.55, hs, 0);
  ctx.fill();
}
