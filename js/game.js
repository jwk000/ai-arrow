// ============================================================
// game.js — 游戏主控制器
// ============================================================

import { Board } from './models/board.js';
import { ArrowPolyline } from './models/polyline.js';
import { raycast } from './engine/collision.js';
import { AnimationManager } from './engine/animation.js';
import { Renderer, CANVAS_W, CANVAS_H } from './engine/renderer.js';
import { bindInput } from './engine/input.js';
import { generateLevel } from './ai/generator.js';
import { playClick, playBlock, playEliminate, playLevelComplete, startBGM, initAudio } from './engine/audio.js';

const State = Object.freeze({
  PLAYING:        'playing',
  ANIMATING:      'animating',
  LEVEL_COMPLETE: 'level_complete',
});

const DIFFICULTY = {
  easy:   { label: 'Easy',   cellSize: 60, cols: 9,  rows: 12, maxRetries: 30 },
  medium: { label: 'Medium', cellSize: 45, cols: 12, rows: 16, maxRetries: 50 },
  hard:   { label: 'Hard',   cellSize: 35, cols: 15, rows: 21, maxRetries: 80 },
};

export class Game {
  constructor(canvas, hudEl) {
    this.canvas = canvas;
    this.hudEl = hudEl;

    this.board = new Board(9, 12);
    this.anim = new AnimationManager();
    this.renderer = new Renderer(canvas, this.board, this.anim);
    this.renderer.initSize();

    this.state = State.PLAYING;
    this.difficulty = 'easy';
    this.steps = 0;
    this.totalArrows = 0;
    this.elapsedMs = 0;
    this._startTime = 0;

    this._inputDisposer = null;
    this._rafId = null;
    this._lastFrame = 0;

    this.onStateChange = null;
  }

  // ================================================================
  // 公共 API
  // ================================================================

  start(difficulty = 'easy') {
    this.difficulty = difficulty;
    const cfg = DIFFICULTY[difficulty];
    if (!cfg) throw new Error(`Unknown difficulty: ${difficulty}`);

    this.steps = 0;
    this.elapsedMs = 0;
    this._startTime = performance.now();
    ArrowPolyline.resetIdCounter();
    this.renderer._colorIdx = 0;

    this.renderer.layout.cellSize = cfg.cellSize;
    this.board = new Board(cfg.cols, cfg.rows);
    this.renderer.board = this.board;

    const level = generateLevel(cfg.cols, cfg.rows, cfg);
    if (!level) {
      const fallback = generateLevel(cfg.cols, cfg.rows, cfg);
      if (!fallback) { alert('无法生成关卡，请刷新重试。'); return; }
      this.board = fallback.board;
      this.renderer.board = this.board;
    } else {
      this.board = level.board;
      this.renderer.board = this.board;
    }

    this.totalArrows = this.board.arrows.length;
    this.renderer.initSize();
    this.renderer.assignColors();

    this._bindInput();
    this._startLoop();
    this._updateHUD();

    this._setState(State.PLAYING);
  }

  reset() { this.start(this.difficulty); }

  destroy() {
    this._unbindInput();
    if (this._rafId) cancelAnimationFrame(this._rafId);
  }

  // ================================================================
  // 内部流程
  // ================================================================

  _setState(s) {
    this.state = s;
    const elapsed = this.state === State.LEVEL_COMPLETE
      ? this.elapsedMs
      : (performance.now() - this._startTime);
    this.onStateChange?.(s, {
      steps: this.steps,
      remaining: this.board.arrows.length,
      total: this.totalArrows,
      elapsed,
    });
  }

  _onClick(gridPoint) {
    if (this.state === State.ANIMATING) return;

    const arrow = this.board.getArrowAtPoint(gridPoint);
    if (!arrow) return;

    // 首次交互初始化音频
    initAudio();
    startBGM();

    playClick();
    this._tryEliminate(arrow);
  }

  _tryEliminate(arrow) {
    this._setState(State.ANIMATING);

    const result = raycast(arrow.flightRay, this.board.arrows, arrow.id);

    if (result.hit) {
      playBlock();
      this.anim.flyAndReturn(arrow, result.point, () => {
        this._setState(State.PLAYING);
        this.steps++;
        this._updateHUD();
      });
    } else {
      playEliminate();
      this.anim.flyOut(arrow, () => {
        this.board.removeArrow(arrow.id);
        this.steps++;
        this._updateHUD();

        if (this.board.arrows.length === 0) {
          this.elapsedMs = performance.now() - this._startTime;
          this._setState(State.LEVEL_COMPLETE);
          this._unbindInput();
          playLevelComplete();
        } else {
          this._setState(State.PLAYING);
        }
      }, this.board.gridCols, this.board.gridRows);
    }
  }

  // ---- HUD ----

  _updateHUD() {
    if (this.hudEl) {
      const cfg = DIFFICULTY[this.difficulty];
      const label = cfg ? cfg.label : this.difficulty;
      const secs = Math.floor((performance.now() - this._startTime) / 1000);
      const min = Math.floor(secs / 60);
      const s = secs % 60;
      const timeStr = `${min}:${String(s).padStart(2, '0')}`;
      this.hudEl.textContent = `${label} · ${timeStr} · 剩余 ${this.board.arrows.length}/${this.totalArrows} · ${this.steps}步`;
    }
  }

  // ---- 输入 ----

  _bindInput() {
    this._unbindInput();
    this._inputDisposer = bindInput(this.canvas, (gp) => this._onClick(gp), this.renderer.layout);
  }

  _unbindInput() {
    if (this._inputDisposer) {
      this._inputDisposer.dispose();
      this._inputDisposer = null;
    }
  }

  // ---- 渲染循环 ----

  _startLoop() {
    if (this._rafId) cancelAnimationFrame(this._rafId);

    this._lastFrame = performance.now();
    const loop = (now) => {
      const dt = now - this._lastFrame;
      this._lastFrame = now;

      this.anim.update(dt);
      this.renderer.render();

      // 每秒更新一次 HUD 的计时
      if (this.state === State.PLAYING || this.state === State.ANIMATING) {
        const secs = Math.floor((now - this._startTime) / 1000);
        if (secs !== this._lastHudSec) {
          this._lastHudSec = secs;
          this._updateHUD();
        }
      }

      this._rafId = requestAnimationFrame(loop);
    };
    this._rafId = requestAnimationFrame(loop);
  }
}
