// ============================================================
// main.js — 入口：自动开局，过关自动升难度
// ============================================================

import { Game } from './game.js';

const canvas = document.getElementById('game-canvas');
const hudEl   = document.getElementById('hud');
const completeEl = document.getElementById('complete');
const completeText = document.getElementById('complete-text');
const btnReset = document.getElementById('btn-reset');

const game = new Game(canvas, hudEl);
window.__game = game;

// 难度递增顺序
const NEXT_DIFF = { easy: 'medium', medium: 'hard', hard: 'easy' };

// ---- 状态回调 ----
game.onStateChange = (state, data) => {
  switch (state) {
    case 'playing':
    case 'animating':
      hudEl.classList.remove('hidden');
      completeEl.classList.add('hidden');
      btnReset.classList.remove('hidden');
      break;
    case 'level_complete':
      completeEl.classList.remove('hidden');
      btnReset.classList.add('hidden');
      const elapsed = data.elapsed || 0;
      const secs = Math.floor(elapsed / 1000);
      const min = Math.floor(secs / 60);
      const s = secs % 60;
      completeText.textContent = `${data.steps} 步 · ${min}:${String(s).padStart(2, '0')}`;
      // 1.2 秒后自动进入下一难度
      setTimeout(() => {
        const next = NEXT_DIFF[game.difficulty];
        game.start(next);
      }, 1200);
      break;
  }
};

// ---- 按钮 ----
btnReset.addEventListener('click', () => game.reset());
document.getElementById('btn-next').addEventListener('click', () => {
  const next = NEXT_DIFF[game.difficulty];
  game.start(next);
});

// ---- 直接开局 ----
game.start('easy');
