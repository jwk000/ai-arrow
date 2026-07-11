// ============================================================
// generator.js — 蛇形全覆盖关卡生成器
// ============================================================
// 贪心蛇形填充所有网格点 → 后验可解性

import { Dir, ALL_DIRS, OPPOSITE, DIR_VECTOR, point, ptEqual, move, stepsToEdge } from '../models/point.js';
import { ArrowPolyline } from '../models/polyline.js';
import { Board, segmentsOverlapOrCross } from '../models/board.js';
import { raycast } from '../engine/collision.js';

const MAX_TURNS = 3; // 最多转折次数（= max 4 段直边）

/**
 * 生成全覆盖关卡：所有网格点被折线覆盖，保证有解。
 *
 * @param {number} cols
 * @param {number} rows
 * @param {object} cfg — { maxRetries }，其余参数由全覆盖算法自动决定
 * @returns {{ board: Board, eliminationOrder: ArrowPolyline[] } | null}
 */
export function generateLevel(cols, rows, cfg) {
  const MAX_ATTEMPTS = cfg.maxRetries || 50;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const board = new Board(cols, rows);
    const covered = new Set();     // "col,row" strings
    const totalPoints = (cols + 1) * (rows + 1);

    // —— 阶段 1：蛇形覆盖所有点 ——
    while (covered.size < totalPoints) {
      const start = _randomUncovered(covered, cols, rows);
      if (!start) break;

      const snake = _longestSnake(start, board, covered, cols, rows);
      if (!snake.vertices || snake.vertices.length < 2) break;

      // 确定箭头方向（最后一段方向）
      const verts = snake.vertices;
      const headIdx = verts.length - 1;
      const arrowDir = _dirBetween(verts[headIdx - 1], verts[headIdx]);

      const arrow = new ArrowPolyline(verts, headIdx, arrowDir);
      if (!board.canPlaceArrow(arrow)) continue;

      board.addArrow(arrow);
      _markCovered(arrow, covered);
    }

    if (covered.size < totalPoints) continue; // 未全覆盖

    // —— 阶段 2：验证可解性 ——
    const order = _findEliminationOrder(board);
    if (order) {
      return { board, eliminationOrder: order };
    }
  }

  return null;
}

// ================================================================
// 阶段 1：贪心蛇形覆盖
// ================================================================

/**
 * 从未覆盖点中随机选一点。
 */
function _randomUncovered(covered, cols, rows) {
  const all = [];
  for (let c = 0; c <= cols; c++) {
    for (let r = 0; r <= rows; r++) {
      if (!covered.has(`${c},${r}`)) all.push(point(c, r));
    }
  }
  if (all.length === 0) return null;
  return all[_randInt(0, all.length - 1)];
}

/**
 * 从 start 出发，在棋盘空白区域中找一条最长路径（最多 MAX_TURNS 转折）。
 * 优先覆盖更多未覆盖点。
 */
function _longestSnake(start, board, covered, cols, rows) {
  // 候选路径列表（BFS/贪心）
  const candidates = [];

  for (const initDir of _shuffle([...ALL_DIRS])) {
    const path = _greedyWalk(start, initDir, board, covered, cols, rows);
    if (path.length >= 2 && !_snakeSelfCross(path)) {
      const score = _pathScore(path, covered);
      candidates.push({ path, score, dir: initDir });
    }
  }

  // 也尝试先走一小步再拐弯（避免一开始就卡住）
  for (const d1 of _shuffle([...ALL_DIRS])) {
    const max1 = Math.min(3, stepsToEdge(start, d1, cols, rows));
    for (let len1 = 1; len1 <= max1; len1++) {
      const m1 = move(start, d1, len1);
      if (!_inBounds(m1, cols, rows)) continue;
      if (_segBlocked({ a: start, b: m1 }, board)) continue;
      if (board.isPointOccupied(m1)) continue;

      for (const d2 of _shuffle([...ALL_DIRS])) {
        if (d2 === OPPOSITE[d1] || d2 === d1) continue;
        const path = _greedyWalkFrom(m1, d1, d2, board, covered, cols, rows, [start, m1]);
        if (path.length >= 2 && !_snakeSelfCross(path)) {
          const score = _pathScore(path, covered);
          candidates.push({ path, score, dir: null });
        }
      }
    }
  }

  if (candidates.length === 0) return { vertices: [] };

  // 选覆盖新点最多的
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];

  return { vertices: best.path };
}

/**
 * 贪心行走：从 start 沿 initDir 出发，每次拐弯选覆盖新点最多的方向。
 */
function _greedyWalk(start, initDir, board, covered, cols, rows) {
  const path = [start];
  let cur = start;
  let dir = initDir;
  let turns = 0;

  while (turns <= MAX_TURNS) {
    const maxSteps = stepsToEdge(cur, dir, cols, rows);
    let bestLen = 0;
    for (let len = maxSteps; len >= 1; len--) {
      const next = move(cur, dir, len);
      if (!_inBounds(next, cols, rows)) continue;
      const seg = { a: cur, b: next };
      if (_segBlocked(seg, board)) continue;
      if (board.isPointOccupied(next)) continue;
      // 不与自己旧段相交
      if (_segsCrossAny(seg, path)) continue;

      bestLen = len;
      break;
    }

    if (bestLen === 0) break;

    const next = move(cur, dir, bestLen);
    path.push(next);
    cur = next;

    if (turns >= MAX_TURNS) break;

    let bestDir = null;
    let bestScore = -1;
    for (const nd of _shuffle([...ALL_DIRS])) {
      if (nd === dir || nd === OPPOSITE[dir]) continue;
      const score = _reachableScore(cur, nd, board, covered, cols, rows);
      if (score > bestScore) {
        bestScore = score;
        bestDir = nd;
      }
    }

    if (!bestDir) break;
    dir = bestDir;
    turns++;
  }

  return path;
}

/**
 * 贪心行走变体：已走了一段，从 cur 继续。
 */
function _greedyWalkFrom(cur, prevDir, initDir, board, covered, cols, rows, prefix) {
  const path = [...prefix];
  let dir = initDir;
  let turns = 1; // 已经拐过一次

  while (turns <= MAX_TURNS) {
    const maxSteps = stepsToEdge(cur, dir, cols, rows);
    let bestLen = 0;
    for (let len = maxSteps; len >= 1; len--) {
      const next = move(cur, dir, len);
      if (!_inBounds(next, cols, rows)) continue;
      const seg = { a: cur, b: next };
      if (_segBlocked(seg, board)) continue;
      if (board.isPointOccupied(next)) continue;
      if (_segsCrossAny(seg, path)) continue;
      bestLen = len;
      break;
    }
    if (bestLen === 0) break;

    const next = move(cur, dir, bestLen);
    path.push(next);
    cur = next;

    if (turns >= MAX_TURNS) break;

    let bestDir = null, bestScore = -1;
    for (const nd of _shuffle([...ALL_DIRS])) {
      if (nd === dir || nd === OPPOSITE[dir]) continue;
      const score = _reachableScore(cur, nd, board, covered, cols, rows);
      if (score > bestScore) { bestScore = score; bestDir = nd; }
    }
    if (!bestDir) break;
    dir = bestDir;
    turns++;
  }

  return path;
}

// ---- 辅助 ----

function _inBounds(p, cols, rows) {
  return p.col >= 0 && p.col <= cols && p.row >= 0 && p.row <= rows;
}

function _segBlocked(seg, board) {
  let normA = seg.a, normB = seg.b;
  if (seg.a.col === seg.b.col) {
    if (seg.a.row > seg.b.row) { normA = seg.b; normB = seg.a; }
  } else {
    if (seg.a.col > seg.b.col) { normA = seg.b; normB = seg.a; }
  }
  for (const arrow of board.arrows) {
    for (const es of arrow.segments) {
      if (segmentsOverlapOrCross({ a: normA, b: normB }, es)) return true;
    }
  }
  return false;
}

/** 估算从 p 沿 dir 可覆盖多少未覆盖新点 */
function _reachableScore(p, dir, board, covered, cols, rows) {
  const maxSteps = stepsToEdge(p, dir, cols, rows);
  let score = 0;
  for (let s = 1; s <= Math.min(maxSteps, 20); s++) {
    const np = move(p, dir, s);
    if (!_inBounds(np, cols, rows)) break;
    const seg = { a: move(p, dir, s - 1), b: np };
    if (_segBlocked(seg, board)) break;
    if (board.isPointOccupied(np)) break;
    if (!covered.has(`${np.col},${np.row}`)) score++;
  }
  return score;
}

function _pathScore(path, covered) {
  let s = 0;
  for (const p of path) {
    if (!covered.has(`${p.col},${p.row}`)) s++;
  }
  return s;
}

function _markCovered(arrow, covered) {
  for (const seg of arrow.segments) {
    const a = seg.a, b = seg.b;
    const dc = Math.sign(b.col - a.col);
    const dr = Math.sign(b.row - a.row);
    let cur = point(a.col, a.row);
    covered.add(`${cur.col},${cur.row}`);
    while (!ptEqual(cur, b)) {
      cur = point(cur.col + dc, cur.row + dr);
      covered.add(`${cur.col},${cur.row}`);
    }
  }
}

function _dirBetween(a, b) {
  if (a.col < b.col) return Dir.RIGHT;
  if (a.col > b.col) return Dir.LEFT;
  if (a.row < b.row) return Dir.DOWN;
  return Dir.UP;
}

/**
 * 新线段 seg 是否与 path（顶点序列）的任意非相邻段相交？
 * 跳过与 path 最后一段的比较（因为它们是连续的，在拐点共享顶点）。
 */
function _segsCrossAny(seg, path) {
  if (path.length < 2) return false;
  // 将 seg 标准化
  let sa = seg.a, sb = seg.b;
  if (sa.col === sb.col) {
    if (sa.row > sb.row) [sa, sb] = [sb, sa];
  } else {
    if (sa.col > sb.col) [sa, sb] = [sb, sa];
  }

  // 跳过最后一段（与当前段在 cur 点相邻）
  const skipLast = (path.length >= 2);

  for (let i = 0; i < path.length - 1; i++) {
    if (skipLast && i === path.length - 2) continue; // 跳过相邻段
    const pa = path[i], pb = path[i + 1];
    if (segmentsOverlapOrCross({ a: sa, b: sb }, { a: pa, b: pb })) {
      return true;
    }
  }
  return false;
}

/** 完整路径自交检查：任意非相邻段是否交叉 */
function _snakeSelfCross(path) {
  for (let i = 0; i < path.length - 1; i++) {
    const seg = { a: path[i], b: path[i + 1] };
    let sa = seg.a, sb = seg.b;
    if (sa.col === sb.col) {
      if (sa.row > sb.row) [sa, sb] = [sb, sa];
    } else {
      if (sa.col > sb.col) [sa, sb] = [sb, sa];
    }
    for (let j = i + 2; j < path.length - 1; j++) {
      const pa = path[j], pb = path[j + 1];
      if (segmentsOverlapOrCross({ a: sa, b: sb }, { a: pa, b: pb })) {
        return true;
      }
    }
  }
  return false;
}

// ================================================================
// 阶段 2：可解性验证（模拟消除）
// ================================================================

/**
 * 尝试找到一个合法的消除顺序（任意顺序均可）。
 * 返回消除顺序数组，或 null（无解）。
 */
function _findEliminationOrder(board) {
  const sim = board.clone();
  const order = [];

  while (sim.arrows.length > 0) {
    // 找到一个无阻挡的箭头
    let found = false;
    for (const arrow of sim.arrows) {
      const hit = raycast(arrow.flightRay, sim.arrows, arrow.id);
      if (!hit.hit) {
        order.push(sim.arrows.find(a => a.id === arrow.id));
        sim.removeArrow(arrow.id);
        found = true;
        break;
      }
    }
    if (!found) return null; // 卡住，无解
  }

  return order;
}

// ================================================================
// 通用工具
// ================================================================

function _randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function _shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = _randInt(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
