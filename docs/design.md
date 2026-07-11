# Arrow Pop — 游戏设计文档

## 1. 游戏概述

### 1.1 名称

Arrow Pop（箭头消除 / Arrow Elimination）

### 1.2 一句话描述

在隐形网格棋盘上，找出正确的箭头消除顺序：每个箭头沿自身指向飞出，被其他箭头身体阻挡则弹回，畅通则飞出消除。AI 逆序构造法保证每次生成的关卡必然有解。

### 1.3 目标平台

浏览器（HTML5 Canvas），桌面 + 移动端均可运行。

---

## 2. 游戏规则

### 2.1 棋盘

- 隐形网格，尺寸 M×N（默认 8×8，即 9×9 个交叉点）
- **网格线不显示**，交叉点以淡色小点呈现（可配置隐藏）
- 所有折线严格沿着网格边对齐（横 / 竖）

### 2.2 箭矢（Arrow）

每条箭矢由两部分组成：

| 部分 | 说明 |
|---|---|
| **身体（Body）** | 一条折线（Polyline），顶点在网格交叉点上，仅含水平和垂直段 |
| **箭头（Head）** | 位于折线的某一端点，指向方向 = 最后一段的延伸方向（向外） |

约束：
- 不同箭矢的折线之间**不能重叠、不相交**（即两条折线不能共用任何一段网格边，也不能在非顶点处交叉）
- 箭矢之间共享顶点也不行（除非是端点恰好相邻，但线段不能共用）

### 2.3 点击与消除

1. 玩家点击某个箭头头部
2. 箭头沿其指向方向沿直线飞行（沿网格线方向）
3. 飞行过程中：
   - **无阻挡**：飞出棋盘边界 → 该箭矢被消除（身体 + 头部消失），播放飞出动画
   - **被阻挡**：飞行路径碰到任意其他箭矢的身体（折线的任意一段）→ 箭头弹回原位，不消除

### 2.4 胜利条件

棋盘上所有箭矢被消除。

### 2.5 本质

这是一个**拓扑排序 / 消除顺序**解谜游戏。箭矢之间存在隐式的"阻挡→依赖"关系：

> 若箭矢 A 的身体在箭矢 B 的飞行路径上，则 B 必须等 A 被消除后才能被消除。即 B 依赖 A 先消除。

复杂度取决于依赖图的层数和分叉数量。

---

## 3. 系统架构

```
┌─────────────────────────────────────────────────┐
│                   Game (game.js)                 │
│  状态机: MENU → PLAYING → LEVEL_COMPLETE        │
│  协调 Board / Renderer / Input / Generator       │
└───────┬───────┬────────┬────────┬───────────────┘
        │       │        │        │
   ┌────▼──┐ ┌──▼───┐ ┌──▼───┐ ┌──▼──────────┐
   │ Board │ │Render│ │Input │ │LevelGenerator│
   │board. │ │rend- │ │input │ │generator.js  │
   │js     │ │erer. │ │.js   │ │              │
   └───┬───┘ │js    │ └──────┘ └──────────────┘
       │     └──┬───┘
   ┌───▼───┐ ┌──▼───────┐
   │Poly-  │ │Collision │
   │line   │ │Detector  │
   │poly-  │ │collision.│
   │line.js│ │js        │
   └───────┘ └──────────┘
```

### 3.1 核心模块

| 模块 | 文件 | 职责 |
|---|---|---|
| **坐标与网格** | `js/models/point.js` | GridPoint 类型、棋盘尺寸定义 |
| **折线模型** | `js/models/polyline.js` | ArrowPolyline 类：顶点序列 + 箭头方向 + 碰撞检测辅助方法 |
| **棋盘管理** | `js/models/board.js` | Board 类：箭矢集合、添加/移除/查询 |
| **碰撞检测** | `js/engine/collision.js` | 射线 vs 线段求交、射线 vs 折线求交 |
| **渲染器** | `js/engine/renderer.js` | Canvas 渲染：棋盘底纹、折线、箭头头部、动画 |
| **动画系统** | `js/engine/animation.js` | 动画控制器：飞出、弹回、消除 |
| **输入处理** | `js/engine/input.js` | 鼠标/触屏点击 → 坐标转换 → 箭头命中检测 |
| **关卡生成** | `js/ai/generator.js` | AI 逆序构造法生成关卡 |
| **游戏主控** | `js/game.js` | 状态机、流程控制、胜负判定 |
| **入口** | `js/main.js` | 初始化 Canvas、启动游戏 |

---

## 4. 数据模型

### 4.1 坐标系统

```
GridPoint = { col: number, row: number }
// col ∈ [0, COLS], row ∈ [0, ROWS]
// 例如 8×8 网格: COLS=8, ROWS=8, 交叉点共 9×9 = 81 个
```

**像素映射**：`pixelX = padding + col * cellSize`，`pixelY = padding + row * cellSize`

默认配置：
- `gridCols = 8, gridRows = 8`
- `cellSize = 50px`
- `padding = 30px`

### 4.2 方向枚举

```
Direction = 'up' | 'down' | 'left' | 'right'

方向向量:
  'up'    → { dc:  0, dr: -1 }
  'down'  → { dc:  0, dr: +1 }
  'left'  → { dc: -1, dr:  0 }
  'right' → { dc: +1, dr:  0 }
```

### 4.3 ArrowPolyline（箭矢折线）

```typescript
class ArrowPolyline {
  id: string;                        // 唯一标识
  vertices: GridPoint[];             // 折线顶点序列，长度 ≥ 2
  arrowHeadIndex: number;            // 箭头在 vertices 中的索引（0 或 vertices.length-1）
  arrowDirection: Direction;         // 箭头指向（朝外）

  // 派生属性
  get segments(): Segment[];         // 相邻顶点组成的线段列表
  get arrowHeadPosition(): GridPoint; // 箭头所在顶点
  get flightRay(): Ray;              // 飞行射线：起点 = arrowHeadPosition，方向 = arrowDirection

  // 辅助方法
  hasVertex(point: GridPoint): boolean;     // 判断某点是否在折线顶点上
  hasSegment(a, b: GridPoint): boolean;     // 判断某段是否在折线上
  intersectsSegment(seg: Segment): boolean; // 判断某段是否与折线相交
}
```

### 4.4 Board（棋盘）

```typescript
class Board {
  gridCols: number;
  gridRows: number;
  arrows: ArrowPolyline[];

  // 棋盘操作
  addArrow(arrow: ArrowPolyline): boolean;  // 添加箭矢（需检查合法性）
  removeArrow(id: string): void;            // 移除箭矢
  getArrowById(id: string): ArrowPolyline | null;
  getArrowAt(point: GridPoint): ArrowPolyline | null;  // 查询某点上的箭矢

  // 查询
  isOnBoard(point: GridPoint): boolean;     // 点是否在棋盘范围内
  isOccupied(segment: Segment): boolean;    // 线段是否被占用
  getAllSegments(): Segment[];              // 获取所有箭矢的所有线段

  // 合法性检查
  canPlace(arrow: ArrowPolyline, threshold: number): boolean;
  // 新箭矢不与其他箭矢重叠的容忍度阈值
}
```

### 4.5 碰撞检测数据结构

```typescript
interface Segment {
  a: GridPoint;  // 起点
  b: GridPoint;  // 终点
}
// 保证线段为水平或垂直

interface Ray {
  origin: GridPoint;       // 起点
  direction: Direction;    // 方向
}

interface HitResult {
  hit: boolean;
  point?: GridPoint;       // 交点
  arrowId?: string;        // 被撞到的箭矢 ID
  distance?: number;       // 从射线原点到交点的网格步数
}
```

---

## 5. 核心算法

### 5.1 碰撞检测：射线 vs 折线

```
function raycast(ray, allArrows, excludeId):
    hits = []
    for each arrow in allArrows:
        if arrow.id == excludeId: continue
        for each segment in arrow.segments:
            hit = raySegmentIntersection(ray, segment)
            if hit:
                hits.push({ arrowId: arrow.id, point: hit.point, distance: hit.distance })
    if hits is empty: return { hit: false }
    sort hits by distance ascending
    return { hit: true, ...hits[0] }  // 返回最近的交点
```

#### 射线 vs 水平/垂直线段求交

由于射线和线段都在网格线上，求交逻辑高度简化：

- 水平射线（`direction = 'left'` 或 `'right'`）只能与垂直线段相交（`a.col == b.col`）
- 垂直射线（`direction = 'up'` 或 `'down'`）只能与水平线段相交（`a.row == b.row`）
- 交点必须在射线前进方向上（不能回头）
- **排除射线出发点恰好在线段上的情况**（射线从端点发出，该端点是箭矢自身的顶点，不能把自己算作碰撞）

```javascript
function raySegmentIntersection(ray, seg):
    // 水平射线
    if ray.direction is horizontal:
        if seg is horizontal: return null    // 平行，不相交
        // seg 是垂直的：a.col == b.col
        if not ray.isOnRow(seg.a.row): return null  // 不在同一行
        if not isBetween(seg.a.row, seg.b.row, ray.origin.row): return null
        // 检查交点是否在射线前进方向
        if ray.direction == 'right' and seg.a.col <= ray.origin.col: return null
        if ray.direction == 'left'  and seg.a.col >= ray.origin.col: return null
        // 排除射线起点在线段上的情况
        if seg.a.col == ray.origin.col and ray.origin.row == seg's range: return null
        return { point: (seg.a.col, ray.origin.row), distance: |seg.a.col - ray.origin.col| }

    // 垂直射线（对称处理）
    ...
```

### 5.2 消除判定流程

```
function tryEliminate(arrowId):
    arrow = board.getArrowById(arrowId)
    hits = raycast(arrow.flightRay, board.arrows, arrowId)
    if hits.hit:
        animateBlocked(arrow, hits.point)   // 箭头飞到碰撞点 → 弹回
        return false
    else:
        animateElimination(arrow)            // 箭头飞出 → 消失
        board.removeArrow(arrowId)
        if board.arrows is empty:
            onLevelComplete()
        return true
```

### 5.3 动画时间线

| 动画阶段 | 时长 | 描述 |
|---|---|---|
| 飞出 | 200ms | 箭头沿飞行方向匀速移动 |
| 碰撞弹回 | 300ms | 飞到碰撞点 → 短暂停顿 50ms → 弹回原位，缓动 |
| 消除飞出 | 250ms | 箭头加速飞出棋盘边界 → 淡出 |
| 身体淡出 | 200ms | 折线身体同步淡出消失 |

动画期间锁定输入，防止重复点击。

---

## 6. AI 关卡生成（逆序构造法）

### 6.1 核心思想

**正向消除 = 逆向生成**。

关卡生成按**消除顺序的逆序**进行：先生成最后被消除的箭矢，再生成倒数第二个，以此类推。每次生成新箭矢时，保证它在新箭矢 + 已生成箭矢构成的棋盘上是"无阻挡"的——“无阻挡”意味着该箭矢的飞行方向上不能有其他箭矢的碰撞。

生成完成后，**正向消除一定有解**。

### 6.2 算法

```
function generateLevel(gridCols, gridRows, arrowCount, maxRetries):
    for retry in 1..maxRetries:
        board = new Board(gridCols, gridRows)
        arrows = []

        for i in 1..arrowCount:
            arrow = generateUnblockedArrow(board)
            if arrow == null: break (retry)
            board.addArrow(arrow)
            arrows.push(arrow)

        if arrows.length == arrowCount:
            return { board, eliminationOrder: reverse(arrows) }

    return null  // 达到最大重试次数

function generateUnblockedArrow(board):
    for attempt in 1..50:
        // 1. 随机生成一条合法的折线
        polyline = randomPolyline(board)
        if polyline == null: continue

        // 2. 确定箭头方向和位置
        arrow = createArrow(polyline, direction)

        // 3. 检查：在当前棋盘上（含已放置箭矢），该箭头是否无阻挡？
        hits = raycast(arrow.flightRay, board.arrows, null)
        if hits.hit: continue   // 有阻挡，重试

        return arrow
    return null
```

### 6.3 随机折线生成

```
function randomPolyline(board):
    // 1. 随机选择起点（未被占用的顶点）
    start = randomFreePoint(board)
    if start == null: return null

    vertices = [start]
    current = start
    lastDirection = null

    // 2. 随机生成 2~6 段
    targetSegments = randomInt(2, 6)

    for i in 1..targetSegments:
        // 选择一个不同于上一次的方向（避免折返）
        directions = shuffle(['up','down','left','right'])
        // 过滤掉 lastDirection 的反方向
        for each dir in directions:
            if dir == opposite(lastDirection): continue
            length = randomInt(1, Math.min(4, maxLengthToEdge(current, dir)))
            next = current + dir * length
            segment = { a: current, b: next }

            // 检查线段是否合法（不越界、不重叠）
            if board.isOccupied(segment): continue
            if crossesExistingArrows(segment, board.arrows): continue

            // 可以走
            vertices.push(next)
            current = next
            lastDirection = dir
            break

        if no valid direction found: break

    if vertices.length < 2: return null
    return vertices  // 返回顶点序列
```

### 6.4 难度分级

| 难度 | 箭头数量 | 折线段数范围 | 最大重试 | 说明 |
|---|---|---|---|---|
| Easy | 3 | 2~3 | 50 | 依赖链简单，多为线性 |
| Medium | 5 | 3~5 | 100 | 有分支依赖，需要试错 |
| Hard | 8 | 4~7 | 200 | 复杂依赖图，多箭头互相交织 |
| Expert | 12 | 5~8 | 400 | 密集布局 |

---

## 7. 界面设计

### 7.1 布局

```
┌──────────────────────────────────────────┐
│              Arrow Pop                    │
│              ┌─────────────┐              │
│              │             │              │
│              │   Canvas    │              │
│              │   (棋盘)     │              │
│              │             │              │
│              └─────────────┘              │
│        剩余: 5 箭头    步数: 3            │
│      [重新开始]      [生成新关卡]          │
└──────────────────────────────────────────┘
```

### 7.2 视觉风格

- 整体：暗色背景（`#1a1a2e`），模仿夜空
- 棋盘区域：略亮的暗色底（`#16213e`），网格交叉点用淡灰色小圆点
- 折线：粗线条（5px），颜色按箭矢编号循环（多彩调色板）
- 箭头：三角形头部，颜色与折线一致
- 选中/悬停：高亮 + 微放大
- 消除动画：粒子爆散效果
- 弹回动画：轻微晃动 + 缩回

### 7.3 状态

| 状态 | 界面 |
|---|---|
| **菜单** | 标题 + 难度选择 + "开始游戏" |
| **游戏中** | 棋盘 + HUD（剩余数、步数）+ 操作按钮 |
| **完成** | 胜利弹窗 + 步数统计 + "再来一局" |

---

## 8. 文件结构

```
ai-arrow/
├── index.html                 # 入口 HTML
├── css/
│   └── style.css              # 全局样式
├── js/
│   ├── main.js                # 入口：初始化 Canvas，启动游戏
│   ├── game.js                # 游戏状态机与流程控制
│   ├── models/
│   │   ├── point.js           # GridPoint 类型 + 方向常量 + 工具函数
│   │   ├── polyline.js        # ArrowPolyline 类
│   │   └── board.js           # Board 类
│   ├── engine/
│   │   ├── collision.js       # 碰撞检测（射线 vs 线段）
│   │   ├── renderer.js        # Canvas 渲染
│   │   ├── animation.js       # 动画控制器
│   │   └── input.js           # 输入处理
│   └── ai/
│       └── generator.js       # AI 关卡生成器
└── docs/
    └── design.md              # 本设计文档
```

---

## 9. 实施计划

### 第一阶段：核心模型 + 碰撞检测
1. `point.js` — 坐标系统、方向定义、工具函数
2. `polyline.js` — ArrowPolyline 类
3. `board.js` — Board 类
4. `collision.js` — 碰撞检测

### 第二阶段：渲染 + 输入
5. `renderer.js` — Canvas 渲染（静态棋盘、折线、箭头）
6. `input.js` — 点击检测与坐标映射

### 第三阶段：游戏流程
7. `game.js` — 状态机 + 消除逻辑
8. `animation.js` — 动画系统

### 第四阶段：AI 关卡生成
9. `generator.js` — 逆序构造法

### 第五阶段：组装 + 测试
10. `main.js` + `index.html` + `style.css` — 入口整合
11. 测试完整流程

---

## 10. 未决问题 / 未来扩展

- [ ] 提示系统：玩家卡住时高亮下一步可消除的箭头
- [ ] 撤销功能：允许撤销最后一步（无动画，直接恢复状态）
- [ ] 步数评分：根据最少步数 vs 实际步数打分
- [ ] 移动端适配：Canvas 自适应，触屏手势支持
- [ ] 音效：飞出、碰撞、消除音效
- [ ] 分享：导出/导入关卡的种子字符串
