# CadCanvas

基于 [Leafer UI](https://www.leaferjs.com/) 的 TypeScript CAD 实体渲染器。`CadCanvas` 使用 CAD 的 Y 轴向上坐标系，把二维线框实体渲染到可缩放、可平移的矢量画布中。每种实体都有独立的类，可以直接对实体执行平移、旋转、缩放和镜像，并在画布中响应悬停、选择、双击、右键、框选和拖动；还可以把多个实体组合为一个操作单元，或定义为可复用的 CAD 块并插入、变换和分解实例。画布同时提供命名 CAD 图层、图层可见/锁定状态、ACI 索引色以及 ByLayer/ByBlock 颜色继承，并支持带业务属性的版本化 JSON 文档导入导出。

项目同时包含可发布的类库入口（`src/index.ts`）、完整的交互式演示页，以及可自定义批量数量和实体交互的性能测试页。

## 特性

- **实体类型**：直线、折线、圆、圆弧、椭圆。
- **独立实体类**：`CadLine`、`CadPolyline`、`CadCircle`、`CadArc`、`CadEllipse` 封装各自的数据与变形逻辑，方法支持链式调用。
- **原生级变形**：平移、绕任意点旋转、等比缩放和沿任意轴镜像都会直接变换实体几何；圆弧镜像后仍保持正确的逆时针扫掠方向。
- **实体交互**：支持悬停、单击选择、`Shift`/`Ctrl`/`Cmd` 多选、空白处取消选择、双击、右键菜单和拖动。编组和块实例的成员会一起悬停、选择和拖动。拖动使用指针捕获，`Escape` 可取消并还原几何；命中检测同时考虑轮廓容差和实体的闭合填充。
- **框选**：在空白处拖动时，从左向右绘制实线窗口并选中被完全包围的实体，从右向左绘制虚线交叉框并选中接触到的实体。按住 `Shift`/`Ctrl`/`Cmd` 累加选择，按住 `Alt` 减去选择；命中一个成员时会自动扩展到整个编组或块实例。画布会为编组和块实例绘制不同颜色的虚线包围框。
- **组合与 CAD 块**：`group()` / `ungroup()` 管理轻量编组；`createBlock()` 把几何快照复制为按基点归零的命名块定义，`insertBlock()` 在插入点按旋转、缩放、颜色和图层参数实例化，支持多个独立实例；`explodeBlock()` 原地释放成员，几何不变、成员恢复单独选择，ByBlock 颜色会固化为最终颜色。
- **CAD 图层**：实体默认属于 `'0'` 层；可通过 `layers`、`addLayer()`、`updateLayer()`、`removeLayer()` 管理命名图层。隐藏图层不绘制、不参与命中/框选/适应视图；锁定图层仍显示但不可交互；图层状态或颜色变化会重建对应渲染，且隐藏/锁定会使相关实体退出选择与悬停。
- **ACI 颜色**：实体和图层可使用 ACI 1–255、`#rgb`/`#rrggbb` 或 RGB 对象；实体额外支持 ACI `0`（ByBlock）和 `256`（ByLayer）。`aciToRgb()`、`rgbToAci()`、`resolveCadColor()` 等转换函数随包导出。
- **CAD 坐标系**：`[x, y]` 为 CAD 单位，Y 轴向上；屏幕 Y 轴向内翻转只发生在渲染边界。
- **分层样式**：`defaultStyle` → 实体 `style`（若未显式给出 `style.stroke`，可用实体 `color` 解析出的颜色覆盖）→ 画布级 `stateStyles` → 实体级 `hoverStyle`/`selectedStyle`/`draggingStyle` 逐字段合并；线宽以 CSS 像素计，缩放时保持清晰。
- **类型化事件**：通过构造选项 `on` 或 `canvas.on()` 订阅 `hover`、`hoverEnd`、`click`、`doubleClick`、`dragStart`、`drag`、`dragEnd`、`contextMenu`、`boxSelect` 和 `selectionChange`；拖动事件的 `affectedIds` 会列出一起移动的全部成员。
- **性能测试页**：访问 `/perf.html`（演示页顶栏有入口），新增与删除的批量数量可分别设置为 1–50,000，并提供 1k、5k、10k、25k、50k 快捷预设；悬停、单击、双击、拖动、框选和右键交互可逐项开启，实时显示实体总数、`CadCanvas.render()` 耗时与生成/采样耗时。
- **视口操作**：滚轮以光标为中心缩放，`Space` + 拖拽或按住鼠标中键拖拽平移；缩放范围 1%–25600%。
- **响应式**：通过 `ResizeObserver` 同步容器尺寸与位图尺寸，缩放和平移后保持视口中心。
- **数据安全**：输入实体会在构造和 `render()` 时整体校验并深拷贝；构造失败不会留下半成品，`render()` 校验失败时保留原内容，`getEntities()` 和图层查询返回深拷贝。
- **JSON 文档与自定义属性**：`exportDocument()` / `exportToJson()` 导出格式版本、画布、图层、块定义与实例、全部实体以及独立的自定义属性；CAD 颜色统一导出为小写六位 `#rrggbb` 字符串或 ACI 索引数字。`importJson()` / `importDocument()` 先完整校验再原子替换，失败不会改动当前文档。业务属性只保存在 `properties` 中，不会混入内置 CAD 字段。
- **UUID 标识**：`CadCanvas`、`CadLayer` 和所有 `CadEntity` 都有 `id`，缺省时自动生成 UUID v4。图层和画布显式传入的 id 必须是 UUID；实体为兼容旧图纸仍接受调用方显式给出的任意非空字符串 id。`resetIds()` 为实例重新标识，`clone(..., { resetId: true })` 让副本使用新标识，默认克隆保留原标识。
- **按需渲染**：单个实体可通过 `visible: false` 隐藏，整个图层可通过 `visible: false` 隐藏；隐藏实体和隐藏图层都不会进入渲染、命中或 `fitToView()` 的包围盒。
- **Bun 工具链**：开发、构建、预览、类型检查、测试、lint 和格式化全部由 Bun 1.5 驱动（`Bun.serve`、`Bun.build`、`bun check`、`bun test`、`bun lint`、`bun fmt`），无需 Vite、Vitest 或 oxlint；仅在发布到 npm 时保留官方 `npm publish` 以满足 Trusted Publishing 的 OIDC 要求。
- **Git hooks**：`.githooks/` 中版本化的 `pre-commit`、`commit-msg`、`pre-push` 由 `bun install` 的 `prepare` 自动启用，不依赖 Husky 等额外工具。

## 快速开始

环境要求：**Bun 1.5 或更新版本**。仓库的脚本、测试和构建均以 Bun 为唯一运行时。

```bash
bun install
bun run dev
```

`bun install` 还会通过 `prepare` 自动把当前仓库的 `core.hooksPath` 设为 `.githooks`，从而启用 Git hooks；如果不需要 hooks，可运行 `git config --unset core.hooksPath` 并删除或改名 `prepare` 脚本。

在终端输出的本地地址（默认 `http://localhost:5173`；可用 `PORT=xxxx bun run dev` 覆盖）查看演示页，访问 `/perf.html`（或点击顶栏“性能测试”）打开性能测试页。演示页包含 7 个演示图层（画布还会自动补齐默认 `'0'` 层）、22 个初始实体，支持图层显示/隐藏、锁定隔离、ACI 色切换、实体交互、框选、组合、块定义/插入/分解、样式切换、变形面板、工具栏缩放、适应视图以及实时 CAD 坐标读数。

在项目中使用：

```bash
npm install @lucilor/cad-canvas@beta
# 或
bun add @lucilor/cad-canvas@beta
```

> 类库入口面向浏览器端 ESM 环境（Leafer UI 的 Web 运行时依赖 DOM/Canvas），不支持直接在 Node.js 中导入。

```ts
import { CadCanvas, CadCircle, CadLine, CadPolyline } from '@lucilor/cad-canvas'

const host = document.getElementById('drawing')
if (!host) throw new Error('缺少绘图容器')

const frame = new CadPolyline({
  points: [
    [80, 80],
    [920, 80],
    [920, 720],
    [80, 720],
  ],
  closed: true,
  style: { stroke: '#93c5fd', strokeWidth: 1.5 },
})

const bore = new CadCircle({
  center: [500, 400],
  radius: 120,
  style: { stroke: '#67e8f9', strokeWidth: 2 },
})

const centerline = new CadLine({
  start: [80, 400],
  end: [920, 400],
  style: { stroke: '#64748b', opacity: 0.7 },
})

const entities = [frame, centerline, bore]

const canvas = new CadCanvas(host, {
  entities,
  background: '#0b111a',
  defaultStyle: { stroke: '#67e8f9', strokeWidth: 1.25, lineJoin: 'round' },
})

canvas.fitToView()

// 原地变形后重新提交当前实体集合，即可在画布上看到结果
bore.translate(24, 0).rotate(15).scale(1.08)
canvas.render(entities)

// 不再需要时释放 Leafer 实例、监听器与内部 DOM
// canvas.destroy()
```

容器需要有明确的宽高（例如 `width: 100%; height: 480px`）。`CadCanvas` 会在容器内创建一个 `width/height: 100%` 的宿主节点，并以容器的 `clientWidth/clientHeight` 作为画布尺寸。

`render()` 会读取实体当时的几何快照并深拷贝，因此后续原地变形需要再次调用 `canvas.render(entities)`。`canvas.getEntities()` 返回当前实体的类实例深拷贝，可安全地继续变形并通过 `render()` 提交。画布上的指针拖动修改的是内部实体副本；可以在 `dragEnd` 事件里读取 `event.entity` / `event.delta`，或调用 `getEntities()` 把最新几何同步到自己的数据。

## 实体类

每个实体类在构造时接收对应的几何字段（省略 `type`），例如 `new CadCircle({ center, radius, style })`。`type`、`visible`、`style`、交互开关、状态样式和组织元数据由基类统一管理。可选的 `id` 省略时自动生成 UUID v4；显式 `id` 须为非空字符串，旧图纸中的 `profile:stepped` 等标识原样保留。自定义 `properties` 是该实体专属的 JSON 对象。

| 类            | `type`       | 几何字段                                     | 说明                                                                                  |
| ------------- | ------------ | -------------------------------------------- | ------------------------------------------------------------------------------------- |
| `CadLine`     | `'line'`     | `start`, `end`                               | 两点间的直线段                                                                        |
| `CadPolyline` | `'polyline'` | `points`, `closed?`                          | 至少两个点；`closed: true` 时闭合                                                     |
| `CadCircle`   | `'circle'`   | `center`, `radius`                           | 圆                                                                                    |
| `CadArc`      | `'arc'`      | `center`, `radius`, `startAngle`, `endAngle` | 角度为度，自 CAD +X 轴逆时针；从 `startAngle` 逆时针扫到 `endAngle`，起止相同表示整圆 |
| `CadEllipse`  | `'ellipse'`  | `center`, `radiusX`, `radiusY`, `rotation?`  | `rotation` 为度，在 CAD 坐标系中逆时针                                                |

所有坐标、半径都以 CAD 单位表示。`radius`、`radiusX`、`radiusY` 必须大于 0，否则会抛出 `CadEntityError`。构造字段分别由 `CadLineProps`、`CadPolylineProps`、`CadCircleProps`、`CadArcProps` 和 `CadEllipseProps` 描述。

```ts
type CadPoint = [x: number, y: number]
type CadMirrorAxis = 'x' | 'y' | { point: CadPoint; angle: number }

abstract class CadEntity {
  readonly id: string
  readonly type: CadEntityType
  readonly element: Line | Ellipse
  properties: CadDocumentProperties
  visible: boolean
  layer: string
  color?: CadColor
  style?: CadStyle
  interactive: boolean
  draggable: boolean
  hoverStyle?: CadStyle
  selectedStyle?: CadStyle
  draggingStyle?: CadStyle
  resetIds(): this
  clone(options?: CadCloneOptions): CadEntity
  toObject(): CadEntityData
  translate(dx: number, dy: number): this
  rotate(angle: number, origin?: CadPoint): this
  scale(factor: number, origin?: CadPoint): this
  mirror(axis: CadMirrorAxis): this
  setTransform(
    transform?: IMatrixData,
    resize?: boolean,
    transition?: ITransition,
    boundsType?: IBoundsType,
  ): void
  getTransform(relative?: ILocationType | ILeaf | CadEntity): IMatrixData
  transform(
    transform?: IMatrixData,
    resize?: boolean,
    transition?: ITransition,
    boundsType?: IBoundsType,
  ): void
  getBounds(
    type?: IBoundsType,
    relative?: ILocationType | ILeaf | CadEntity,
  ): IBoundsData
  getLayoutBounds(
    type?: IBoundsType,
    relative?: ILocationType | ILeaf | CadEntity,
    unscale?: boolean,
  ): ILayoutBoundsData
  getLayoutPoints(
    type?: IBoundsType,
    relative?: ILocationType | ILeaf | CadEntity,
  ): IPointData[]
}
```

- `element` 是表示该实体几何的原生 Leafer `Line` 或 `Ellipse` 元素，几何字段与它保持同步。`getTransform`、`getBounds`、`getLayoutBounds`、`getLayoutPoints` 直接转发给 `element`，签名、默认值与语义和 Leafer UI 相同：边界查询默认 `type = 'box'`、`relative = 'world'`；`relative` 除 Leafer 的 `ILocationType | ILeaf` 外也可传另一个 `CadEntity`。`setTransform`、`transform` 保留相同的参数签名，但会校验矩阵并立即写回几何字段，结果可随 `toObject()` 导出并随 `clone()` 保留；详见[变形操作](#变形操作)。
- `clone(options?)` 返回同类型类实例的深拷贝，默认保留原 `id`；传 `{ resetId: true }` 时只为副本生成新 UUID，源对象不变。`resetIds()` 原地替换当前实例的 UUID 并返回 `this`；画布事件给出的活实体也可直接重置，画布会同步块成员引用、选择、悬停和拖动所用的 id，而 `getEntities()` 的副本重置后不会影响画布。`toObject()` 返回包含当前 `id` 和自定义属性的普通 `CadEntityData` 对象，适合序列化或传给几何辅助函数。
- `properties` 是独立的普通 JSON 对象，可修改其中的业务数据；空对象在 `toObject()` / JSON 输出中省略，读取实例时始终为对象。传入、克隆、读取和导出都会深拷贝并校验其内容，非法运行期值会在下一次需要验证的操作中抛错。
- `interactive` 默认为 `true`；设为 `false` 后实体忽略指针命中（不参与悬停、点击、双击、右键或拖动）。`draggable` 默认为 `true`；设为 `false` 后仍可被选择，但不能拖动。
- `layer` 默认为 `'0'`，必须是已存在的图层名；`color` 是可选 CAD 颜色，省略时不参与 CAD 颜色解析（继续使用样式中的 `stroke`）。
- `groupId`、`blockInstanceId`、`blockName` 是编组/块归属元数据，由 `group()`、`insertBlock()` 等画布方法维护，也会随 `clone()` / `createCadEntity()` 复制；块定义在存储时会扁平化组织关系，不保留这些字段。通常应通过画布 API 而不是直接修改这些字段来组织实体。
- `visible` 默认为 `true`。隐藏实体仍可用代码选择，但不会被拾取、命中、框选或计入 `fitToView()`；它的选择/悬停/拖动样式也不会绘制。
- 类实例的几何字段可直接读取，例如 `line.start`、`polyline.points`、`ellipse.rotation`；`CadEllipse.rotation` 始终归一化到 `(-90, 90]`。
- 数据接口 `CadLineData`、`CadPolylineData`、`CadCircleData`、`CadArcData`、`CadEllipseData` 和联合类型 `CadEntityData` 仍可表示纯数据；旧名称 `CadLineEntity` 等保留为对应 `*Data` 类型的别名。
- `createCadEntity(input)` 与 `createCadEntities(input)` 接受类实例或纯数据（可混用）并返回校验过的深拷贝，交互元数据同样会被复制。`CadCanvas` 内部使用它们，因此 `entities` 选项和 `render()` 都同时接受类实例与纯数据。

### 变形操作

```ts
const arc = new CadArc({
  center: [100, 100],
  radius: 60,
  startAngle: 20,
  endAngle: 160,
})

arc.translate(24, 0).rotate(15, [100, 100]).scale(1.12)
const copy = arc.clone().mirror({ point: [100, 100], angle: 30 })
```

- **原地 + 链式**：`translate` / `rotate` / `scale` / `mirror` 直接修改当前实体并返回 `this`，因此可以任意顺序串联。所有变形都不会自动重绘画布；修改后调用 `canvas.render(entities)`。
- **`translate(dx, dy)`**：沿 CAD 坐标轴平移。
- **`rotate(angle, origin = [0, 0])`**：绕 `origin` 逆时针旋转 `angle` 度。线段与折线旋转端点，圆与圆弧旋转圆心，圆弧角度同步增加，椭圆增加自身旋转角。
- **`scale(factor, origin = [0, 0])`**：绕 `origin` 等比缩放，`factor` 必须为 `(0, 1_000_000]` 内的有限数。圆的半径、椭圆的半径轴按比例缩放，圆弧角度不变。
- **`mirror(axis)`**：`'x'` 表示沿 X 轴反射（翻转 Y），`'y'` 表示沿 Y 轴反射（翻转 X）；`{ point, angle }` 表示沿经过 `point`、方向角为 `angle` 度的直线反射。圆弧镜像时会重排起止角以保持正确的逆时针扫掠几何，整圆保持整圆；椭圆旋转角重新归一化。
- **`setTransform(matrix, …)` / `transform(matrix, …)`**：Leafer 风格的矩阵入口，两者都把 `{ a, b, c, d, e, f }` 指定的仿射变换立即写回几何字段并同步 `element`；后续查询、`toObject()`、`clone()` 和普通变形都会基于变换后的几何。线段和折线支持任意有限仿射矩阵；圆和圆弧仅支持等比缩放、旋转、反射及其组合，非等比、错切或退化矩阵抛 `RangeError`；椭圆支持任意非退化仿射矩阵，结果以新的半径轴和归一化旋转角表示。省略 `matrix` 时不做任何事；矩阵字段缺失或非有限、或结果超出坐标/半径限制时抛 `RangeError`，且失败不会修改实体。为兼容 Leafer 签名而保留的 `resize`、`transition`、`boundsType` 参数不产生额外效果。
- **错误处理**：普通变形参数类型错误抛 `TypeError`；矩阵无效或字段非有限、普通变形数值非有限、缩放系数不在允许范围、圆/圆弧遇到非等比/错切/退化矩阵，或坐标/半径超出限制时抛 `RangeError`；单次调用失败不会留下部分修改。

### 样式

```ts
interface CadStyle {
  stroke?: string // 轮廓颜色，默认 '#1f2937'
  fill?: string // 闭合图形的填充色，默认不填充
  strokeWidth?: number // CSS 像素，默认 1
  lineCap?: 'butt' | 'round' | 'square' // 默认 'butt'
  lineJoin?: 'miter' | 'round' | 'bevel' // 默认 'miter'
  opacity?: number // 0..1，默认 1
}
```

`defaultStyle` 与实体 `style` 逐字段合并，实体字段优先。`fill` 可用于闭合折线、圆和椭圆；圆弧与开放折线只绘制轮廓。

交互状态样式分为画布级和实体级两层：

```ts
interface CadStateStyles {
  hover?: CadStyle
  selected?: CadStyle
  dragging?: CadStyle
}

const selectedArc = new CadArc({
  center: [0, 0],
  radius: 80,
  startAngle: 20,
  endAngle: 160,
  // 在画布级 selected 样式之后生效，可针对单个实体强调
  selectedStyle: { stroke: '#ffffff', strokeWidth: 3 },
})

const canvas = new CadCanvas(host, {
  entities: [selectedArc],
  stateStyles: {
    hover: { stroke: '#d9f7ff', strokeWidth: 2.8 },
    selected: { stroke: '#ffffff', strokeWidth: 3.2 },
    dragging: { stroke: '#ffe08a', fill: '#2c3444', strokeWidth: 3.6 },
  },
})
```

完整合并顺序为：`defaultStyle` → `entity.style` → 悬停层的 `stateStyles.hover` → `entity.hoverStyle` → 选中层的 `stateStyles.selected` → `entity.selectedStyle` → 拖动层的 `stateStyles.dragging` → `entity.draggingStyle`。状态可以同时生效（例如悬停在一个已选中的实体上），后面的层按字段覆盖前面的层；因此拖动样式优先级最高。所有层都是可选的，未提供的字段沿用上一层。

### CAD 图层与颜色

图层表与实体列表相互独立：每个实体通过 `layer` 引用图层名（默认 `'0'`）。创建画布时可通过 `layers` 提供初始图层表；未显式提供 `'0'` 时，会自动补一个 ACI 7 的默认层。图层不会由 `render()` 自动创建，实体引用未知图层会抛 `RangeError`。

```ts
import {
  CadCanvas,
  CAD_COLOR_BY_BLOCK,
  aciToRgb,
  rgbToAci,
} from '@lucilor/cad-canvas'

const canvas = new CadCanvas(host, {
  layers: [
    { name: '0', color: 7 },
    { name: 'WALLS', color: 2 },
    { name: 'CENTER', color: '#64748b', locked: true },
  ],
  entities: [
    { type: 'line', start: [0, 0], end: [500, 0], layer: 'WALLS' },
    { type: 'line', start: [0, 0], end: [0, 260], layer: 'CENTER' },
  ],
})

canvas.getLayer('WALLS')?.color // 2
canvas.updateLayer('WALLS', { visible: false }) // 隐藏图层
canvas.updateLayer('CENTER', { locked: false }) // 解除锁定
canvas.addLayer({ name: 'DIM', color: { r: 255, g: 128, b: 0 } })
canvas.removeLayer('DIM') // 仅在没有任何实体或块定义引用时允许
```

- `CadLayerData` 为 `{ id?, name, color?, visible?, locked? }`；省略 `id` 时自动生成 UUID v4。`CadLayer` 实例的 `name`、`color`、`visible`、`locked` 都是只读字段，`id` 可通过 `resetIds()` 替换。`clone(update?, { resetId? }?)` 默认保留 `id`，传 `{ resetId: true }` 可为副本生成新 UUID；`toObject()` 返回包含 `id` 的校验后独立副本。
- **`getLayers()` / `getLayer(name)` / `addLayer(layer)` / `updateLayer(name, update)` / `removeLayer(name)`**：查询、添加、原子更新或删除图层。`updateLayer` 可局部更新 `color`、`visible`、`locked`；未知图层、重名图层、删除仍被实体或任何块定义引用的图层都会抛 `RangeError`。`'0'` 层不能删除。
- **隐藏层**（`visible: false`）：图层中的实体不绘制、不参与命中、框选或 `fitToView()`。**锁定层**（`locked: true`）：实体照常绘制，但不能被悬停、点击、框选或拖动。更新图层后，位于隐藏或锁定层的实体立即退出选择与悬停（如有变化会触发 `selectionChange`）；重新显示或解锁不会自动恢复选择。
- **图层颜色**必须是具体颜色：ACI `1..255`、`#rgb`/`#rrggbb` 字符串或 `{ r, g, b }` 对象；不能是 ByLayer/ByBlock。省略时默认 ACI 7。图层颜色变化会重建渲染；若实体自身的 `style.stroke` 或状态样式显式指定了描边色，仍然优先使用显式描边。
- **实体 CAD 颜色** `color` 可接受 ACI `0..256` 或任意上述颜色输入（数字 `0` 为 ByBlock，`256` 为 ByLayer）。省略 `color` 表示只沿用样式链，不启用 CAD 颜色；设置后，若实体没有显式 `style.stroke`，解析出的 CAD 颜色会覆盖画布 `defaultStyle.stroke`，之后仍按状态样式顺序叠加。
- **解析规则**：普通 ACI 或 RGB 直接生效；ByLayer（`256`/`'ByLayer'`）解析为实体自己所在图层的颜色；ByBlock（`0`/`'ByBlock'`）解析为所属块实例的引用色。非块实体或在块外使用 ByBlock 时回退到 ACI 7（白色）。
- **颜色工具与类型**：`CadColor` 是规范化后的 ACI 数字或冻结的 `{ r, g, b }`；`CadColorInput` 额外接受 `#rgb`/`#rrggbb`、`'ByLayer'`/`'ByBlock'` 字符串（大小写不敏感）。`parseCadColor`、`parseLayerColor` 会校验并规范化；`resolveCadColor(color, { layerColor, blockColor })` 解析继承色；`serializeCadColor` 将任意颜色输入转换为导出格式（ACI 索引数字或小写 `#rrggbb`，返回类型为 `CadSerializedColor`）；`CAD_ACI_RGB`、`aciToRgb`、`rgbToAci`、`rgbToHex` 和常量 `CAD_COLOR_BY_BLOCK`、`CAD_COLOR_BY_LAYER`、`CAD_DEFAULT_ACI_COLOR` 可用于外部转换。`rgbToAci` 使用欧氏 RGB 距离匹配最近的调色板项，重复 RGB 返回最小 ACI 索引。

## API

```ts
new CadCanvas(container: HTMLElement, options?: CadCanvasOptions)

interface CadCanvasOptions {
  id?: string // 画布 UUID；省略时自动生成
  documentProperties?: CadDocumentProperties // 自定义文档属性，与内置字段隔离
  entities?: readonly CadEntityInput[]
  layers?: readonly CadLayerData[] // 初始图层表；'0' 层会自动补齐
  blocks?: readonly CadBlockDefinition[] // 初始块定义（几何为块内局部坐标）
  groups?: readonly CadGroupInput[] // 初始编组
  blockInstances?: readonly CadBlockInstanceInput[] // 初始插入的块实例
  background?: string // CSS 颜色，默认 '#ffffff'
  defaultStyle?: Partial<CadStyle>
  viewport?: Partial<CadViewport>
  stateStyles?: CadStateStyles
  interaction?: boolean | CadInteractionOptions
  on?: CadCanvasEventHandlers
}

type CadEntityInput = CadEntity | CadEntityData
type CadJsonPrimitive = string | number | boolean | null
type CadJsonValue = CadJsonPrimitive | CadJsonObject | CadJsonValue[]
interface CadJsonObject { [key: string]: CadJsonValue }
type CadDocumentProperties = CadJsonObject
interface CadCloneOptions { resetId?: boolean }

interface CadViewport {
  center: [x: number, y: number] // 画布中心显示的 CAD 坐标
  zoom: number // 每 CAD 单位对应的 CSS 像素
}
```

- **默认视口**：省略 `viewport` 时，构造完成后会自动调用 `fitToView(32)`。
- **显式视口**：传入 `viewport` 时，缺少的字段回退到 `center: [0, 0]`、`zoom: 1`，不会自动适应。`zoom` 必须是大于 0 的有限数，超出范围时会被限制到 `[0.01, 256]`。
- **`render(entities)`**：接受类实例、纯数据或二者混合的数组，校验并深拷贝后整体替换实体，保留当前视口与图层表。实体引用未知图层等校验失败时抛错，原有内容保持不变。
- **`id` / `resetIds()`**：每个画布有稳定 UUID；`canvas.resetIds()` 一次更换画布自身、全部图层、全部活动实体、全部块定义内实体的 id，并同步块成员引用、选择、悬停和拖动状态。组 id、块定义名、块实例 id、图层名、属性和监听器保持不变；若原先有选择，会发出一次从旧 id 集合到新 id 集合的 `selectionChange`。`clone(container, { resetId: true })` 对新画布应用同样的整套重标识，默认则保留所有 id、属性和组织关系。
- **`getDocumentProperties()` / `setDocumentProperties(properties)`**：读取或替换文档级自定义 JSON 对象；读写都深拷贝。`properties` 只接受有限数字、字符串、布尔、`null`、普通对象和数组，拒绝函数、`undefined`、`NaN`/`Infinity`、`BigInt`、循环引用和非普通对象。
- **`exportDocument()` / `exportToJson()`**：返回完整文档的独立快照或缩进 JSON 文本，包含 `canvasId`、`properties`、完整图层表、块定义、块实例引用、全部实体（含隐藏层实体），以及实体 `properties`。快照可自由修改，不会影响画布。所有内置 CAD `color` 字段（图层、块实例、活动实体及块定义内的局部实体）在导出时统一为小写六位 `#rrggbb` 字符串（如 `#000000`）或 ACI 索引数字（`0..256`，`'ByLayer'` 转为 `256`）；内部颜色对象、三元短写、大写十六进制和颜色关键字不会出现在导出结果中。`style`/`*Style` 中的 CSS 描边与填充字符串不在此转换范围内。
- **`importDocument(document, { resetId? })` / `importJson(text, { resetId? })`**：严格校验格式和版本后原子替换文档，拒绝旧式裸实体数组、未知字段和悬空引用。省略的可选 `canvasId`、图层 `id`、块局部实体 `id` 和实体 `id` 会各生成一次 UUID；显式 UUID 和旧实体的非空字符串 id 会保留。默认沿用文件中的 `canvasId`；`resetId: true` 会在安装前为整份文档换新身份并重映射成员引用。背景、默认样式、状态样式、交互设置、监听器和宿主元素保持不变；旧选择、悬停和手势被清除，按现约取消进行中的拖动，若此前有选择则触发一次 `selectionChange`，成功后调用 `fitToView()` 重新适配（空图或全隐藏时保留原视口）。输入解析或校验失败时，连画布 UUID、视口和选择状态在内的现有文档都不会改变。导入 `JSON` 文本允许 UTF-8 BOM。
- **`getEntities()`**：返回当前实体类实例的深拷贝（含 `layer`、`color`），可继续调用变形方法；不会返回画布内部的实时引用。
- **`getLayers()` / `getLayer(name)` / `addLayer(layer)` / `updateLayer(name, update)` / `removeLayer(name)`**：读取或维护命名图层；详见“CAD 图层与颜色”。
- **`setDefaultStyle(style)` / `getDefaultStyle()`**：替换或读取默认样式；设置后会重新渲染当前实体。
- **`setStateStyles(styles)` / `getStateStyles()`**：替换或读取画布级交互状态样式；入参与返回值都会防御性复制。
- **`getInteractionOptions()` / `setInteractionOptions(options)`**：读取当前完整的交互开关，或运行时局部更新；更新会先取消正在进行的拖动/框选。
- **`getSelectedIds()` / `setSelectedIds(ids)` / `clearSelection()`**：读取按选择顺序排列的 id，或编程设置/清空选择。选中任一成员时会自动扩展到整个编组或块实例；未知 id 抛 `RangeError`。编程设置和组织操作引起的选择变化也会触发 `selectionChange`，其 `originalEvent` 为 `null`。
- **`on(type, listener)` / `off(type, listener)`**：订阅或移除交互事件；`on()` 返回取消订阅函数。`off()` 在 `destroy()` 之后仍可安全调用。
- **`getViewport()` / `setViewport(viewport)`**：读取实时视口（包含用户平移、缩放的结果），或跳转到指定视口。
- **`fitToView(padding = 32)`**：按可见实体的 CAD 包围盒等比适配，`padding` 为画布边缘的内边距（CSS 像素）；没有可见实体时保持当前视口不变。
- **`cadToScreen(point)`**：把 `[x, y]` 映射为相对画布左上角的 `{ x, y }` CSS 像素。
- **`screenToCad(point)`**：把 `{ x, y }` CSS 像素映射为 `[x, y]` CAD 坐标。
- **`destroy()`**：幂等销毁 Leafer 实例、尺寸观察者和内部 DOM；销毁后再调用状态或绘制方法会抛错（`off()` 仍可安全调用）。

### JSON 文档与自定义属性

`properties` 是独立于 CAD 内置字段的数据层：文档的 `properties` 保存图纸级业务数据，实体（包括块定义内的局部实体）的 `properties` 保存各自的业务数据；`properties` 的键名不会成为实体或图层的 CAD 字段。内置的 `id`、`layer`、`color`、`visible`、`style`、`type`、几何字段等仍由类库校验和序列化。

```ts
canvas.setDocumentProperties({
  drawingNumber: 'A-102',
  revision: { version: 3, approved: false, note: null },
})

canvas.render([
  {
    type: 'circle',
    layer: '0',
    properties: { partCode: 'P-01', tolerances: [0.1, -0.1] },
    center: [0, 0],
    radius: 25,
  },
])

const json = canvas.exportToJson()
const backup = canvas.exportDocument()
const copy = canvas.clone(otherContainer, { resetId: true })
// 在另一个画布或稍后恢复；importJson 也接受 file.text() 读到的文本
anotherCanvas.importJson(json)
```

```ts
interface CadDocument {
  format: 'cad-canvas' // CAD_DOCUMENT_FORMAT
  version: 1 // CAD_DOCUMENT_VERSION；当前只支持 1
  canvasId: string
  properties: CadDocumentProperties // 缺省为 {}
  layers: CadLayerOutputData[] // 至少包含 '0' 层，name 和 id 均不能重复
  blocks: CadBlockDefinition[] // 块内实体使用局部坐标；新生成的 id 为 UUID
  blockInstances: CadDocumentBlockInstance[] // color 为 ACI 数字或小写 #rrggbb；entityIds 必须与实体的块归属一致
  entities: CadEntityData[] // 全部实体，包含隐藏实体
}
```

`normalizeCadDocument(input)`、`parseCadDocument(text)`、`serializeCadDocument(document)`、`CAD_DOCUMENT_FORMAT`、`CAD_DOCUMENT_VERSION`、`CadDocumentError` 以及 `CadDocument`、`CadDocumentBlockInstance`、`CadDocumentProperties`、`CadJsonValue` 等类型均从包入口导出。`normalizeCadDocument` 验证不可信对象、生成缺失 UUID，并将颜色规范化为导出格式；`serializeCadDocument` 输出固定字段顺序、两空格缩进、末尾换行的 UTF-8 JSON 文本。解析和校验仍接受原有颜色输入（ACI 数字、`#rgb`/`#rrggbb`、颜色关键字及 `{ r, g, b }` 对象），规范化后的文本只包含 ACI 索引或小写 `#rrggbb`。解析、类型、版本、属性和引用校验问题统一抛 `CadDocumentError`，其 `code` 为 `INVALID_JSON`、`UNSUPPORTED_FORMAT`、`UNSUPPORTED_VERSION` 或 `INVALID_DOCUMENT`，`path` 定位出错字段，可选 `cause` 保留底层错误。JSON 文件始终只作为数据，未知字段不会被收进 `properties`。导出格式不含视口、主题样式和交互配置，也不含画布的 DOM 或监听器；这些运行环境设置由目标画布保留。块实例和编组的组织标识不是实体 UUID，重置或导入迁移时保持原值。

视口交互说明：

- 滚轮以光标所在位置为锚点缩放，缩放后光标下的 CAD 坐标保持不变。
- 按住 `Space` 拖拽或按住鼠标中键拖拽可平移画布；平移不会改变缩放值。
- 容器尺寸变化时保留视口中心与当前缩放。如果希望尺寸变化后重新适配，请自行再次调用 `fitToView()`。

### 交互与事件

交互默认启用，且与视口导航共存：`Space` + 拖拽或中键拖拽始终优先用于平移画布，不会触发实体拖动或框选。`interaction: false` 会关闭全部指针交互（悬停、点击、双击、拖动、右键、框选），但仍可编程设置选择与样式。

```ts
interface CadInteractionOptions {
  hover?: boolean // 默认 true
  click?: boolean // 默认 true
  doubleClick?: boolean // 默认 true
  drag?: boolean // 默认 true
  contextMenu?: boolean // 默认 true
  boxSelect?: boolean // 在空白处拖拽框选，默认 true
  hitTolerance?: number // 轮廓额外命中容差，CSS 像素，默认 6
  dragThreshold?: number // 开始拖动的指针移动阈值，CSS 像素，默认 4
}
```

命中检测按实体列表的逆序查找最上层实体，只考虑 `visible !== false`、`interactive !== false`、所在图层可见且未锁定的实体。默认命中几何轮廓（线端与圆弧末端也计入容差），当实体的基础样式（`defaultStyle` + `style`）给出了可见 `fill` 时，闭合折线、圆和椭圆的内部也可以命中；容差会按当前缩放换算为 CAD 单位。命中后，悬停、点击、拖动与框选都会通过 `groupId` / `blockInstanceId` 扩展到整个编组或块实例。

- **悬停**：指针进入实体时，命中实体及其编组/块实例成员一起应用悬停样式并触发 `hover`；切换到另一个实体或离开画布时，旧实体触发 `hoverEnd`。多个成员同时悬停时只触发一次事件，`affectedIds` 会包含全部成员。
- **单击**：先触发 `click`，未调用 `preventDefault()` 时执行默认选择：普通单击只选中命中的实体单元（编组或块实例会整体选中），`Shift`/`Ctrl`/`Cmd` + 单击切换整个单元的选中状态，点击空白处清空选择；`selectionChange` 在状态实际变化后触发。
- **双击**：在实体上触发 `doubleClick`，不附带内置的复位行为；演示页用它把所选对象还原为初始几何，同时保留编组/块归属。
- **拖动**：在可拖动实体上按住主键并移动超过 `dragThreshold` 后开始。`dragStart` 的 `preventDefault()` 可以取消本次拖动；否则命中实体及同组/同块实例成员一起随指针平移并触发 `drag`，`delta` 是相对拖动起点的累计 CAD 位移，`affectedIds` 是全部被移动的实体 id。普通拖动只选中当前实体的单元，带修饰键拖动会把它加入现有选择。松开后触发 `dragEnd`（`delta` 为最终位移）；按 `Escape`、触发 `pointercancel`、丢失指针捕获或窗口失焦会取消并还原本次所有几何，`canceled: true` 且 `delta: [0, 0]`。编组或块实例的所有成员都必须 `interactive` 且 `draggable` 才能整体拖动；否则命中时不会开始拖动。`draggable: false` 的独立实体仍可点击/选择，但不会开始拖动。
- **右键**：在实体上触发 `contextMenu` 并阻止原生菜单；在空白处不拦截原生菜单。`button`/`buttons` 与修饰键状态会随事件提供。
- **框选**：在空白处按住主键并移动超过 `dragThreshold` 后激活。指针从左向右移动是 `window`（窗口）模式，用实线矩形选中被完全包围的实体；从右向左是 `crossing`（交叉）模式，用虚线矩形选中与矩形接触（相交或位于其内）的实体。`Shift`/`Ctrl`/`Cmd` 会把匹配结果加入当前选择，`Alt` 会从中移除匹配项（`Alt` 优先）；匹配结果会自动扩展到完整编组/块实例。松开后触发 `boxSelect`；`Escape`、`pointercancel`、丢失指针捕获或窗口失焦会取消框选并保持原选择，不触发 `boxSelect`。`interaction.boxSelect: false` 可关闭此功能。
- **`hover` 与 `click` 的关系**：关闭 `hover` 只影响悬停样式和悬停事件，不关闭命中检测，实体仍可点击。关闭 `click` 会同时关闭默认选择（包括空白处清空选择），但拖动仍可单独启用。

```ts
const options: CadInteractionOptions = {
  hitTolerance: 8,
  dragThreshold: 4,
  doubleClick: true,
  contextMenu: true,
}

const canvas = new CadCanvas(host, {
  entities,
  interaction: options,
  on: {
    hover: ({ entityId }) => setHint(`悬停：${entityId}`),
    click: ({ entityId }) => console.log('click', entityId),
    doubleClick: ({ entityId }) => console.log('double click', entityId),
    dragEnd: ({ entityId, delta, canceled }) => {
      console.log('drag end', entityId, delta, canceled)
    },
    selectionChange: ({ selectedIds }) => console.log('selected', selectedIds),
  },
})

const unsubscribe = canvas.on('dragStart', (event) => {
  if (event.entityId === 'locked-frame') event.preventDefault()
})
unsubscribe()
```

`canvas.on()` 支持以下事件：

| 事件                    | 负载                        | 说明                                                                                                                          |
| ----------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `hover` / `hoverEnd`    | `CadEntityInteractionEvent` | 进入实体 / 离开实体；`hoverEnd` 的 `entity` 是离开的那个实体                                                                  |
| `click` / `doubleClick` | `CadEntityInteractionEvent` | 单击与双击；`click` 可用 `preventDefault()` 阻止默认选择                                                                      |
| `dragStart`             | `CadEntityInteractionEvent` | 越过阈值、开始平移前触发；可用 `preventDefault()` 阻止拖动                                                                    |
| `drag`                  | `CadEntityInteractionEvent` | 每次拖动更新触发，`entity` 为实时内部实例                                                                                     |
| `dragEnd`               | `CadEntityInteractionEvent` | 正常结束或取消；用 `canceled` 区分                                                                                            |
| `contextMenu`           | `CadEntityInteractionEvent` | 右键命中实体                                                                                                                  |
| `boxSelect`             | `CadBoxSelectEvent`         | 框选完成；包含 `mode`、CAD 坐标 `bounds`、扩展后的 `entityIds`、`selectedIds`、`addedIds`、`removedIds`、修饰键与起止屏幕坐标 |
| `selectionChange`       | `CadSelectionChangeEvent`   | `{ selectedIds, addedIds, removedIds, originalEvent }`                                                                        |

`CadEntityInteractionEvent` 除了 `type` 和 `entity`/`entityId`，还提供随单元扩展的 `affectedIds`、CAD 坐标 `point`、`startPoint`、累计位移 `delta`，相对画布左上角的 CSS 像素 `screenPoint`，鼠标 `button`/`buttons`、修饰键状态 `altKey`/`ctrlKey`/`metaKey`/`shiftKey`、`originalEvent` 与 `canceled`。`entity` 是画布内部的实时类实例，调用其 `translate()` 等方法会修改画布内几何；如需给外部状态做快照，请使用 `getEntities()` 或复制 `event.delta`。调用正在进行中的 `render()` 会先取消活动拖动（触发 `canceled: true` 的 `dragEnd`），再整体替换实体，并保留仍存在的选中 id，移除已消失实体的选中与悬停状态。

### 组合与 CAD 块

组合把一个或多个现有实体绑定为一个交互单元；块定义则保存一套相对基点（`basePoint`）的局部几何，可以按任意插入点、旋转、缩放和颜色/图层选项复用。两者都不引入新的几何类型，成员仍然是原来的独立实体；实体的 `layer` 与 `color` 会随块定义和实例一起保存。

```ts
// 编组：返回 groupId；两个成员之后会作为整体悬停、选择、拖动和框选
const [profile, rotated] = canvas.getEntities()
const groupId = canvas.group([profile!.id, rotated!.id])

const definition = canvas.createBlock(
  'WIDGET',
  [profile!.id, rotated!.id],
  [780, 380],
)
const instance = canvas.insertBlock('WIDGET', [1130, 210], {
  rotation: 15,
  scale: 0.9,
  instanceId: 'widget-a',
  layer: 'WIDGETS',
  color: CAD_COLOR_BY_BLOCK,
})

canvas.explodeBlock(instance.id) // 释放成员：保留几何与实体 id，ByBlock 颜色固化
canvas.removeBlock('WIDGET') // 仅在没有任何实例引用该定义后允许
```

- **`group(entityIds, { id? })` / `ungroup(groupId)` / `getGroups()`**：`group` 至少需要两个尚未编组、也不属于块实例的现有实体；省略 `id` 时自动生成 `group-1`、`group-2`……并返回组 id。成员共享 `groupId`；`ungroup` 清除这些 `groupId` 并返回成员 id。选中任一成员、悬停、框选命中或开始拖动时都会扩展到整个组。
- **`createBlock(name, entityIds, basePoint)` / `getBlocks()` / `getBlock(name)` / `removeBlock(name)`**：`createBlock` 复制当前实体的几何、`layer` 与 `color` 到新定义，以 `basePoint` 为局部坐标原点（定义内的坐标是相对基点的 CAD 坐标），并清除组/块归属；源实体不受影响。名称必须非空且唯一；返回值为防御性副本。`getBlocks()` 返回所有定义，`getBlock()` 在定义不存在时返回 `undefined`，`removeBlock()` 对不存在或仍有实例使用的定义抛 `RangeError`。
- **`insertBlock(blockName, point, { rotation?, scale?, instanceId?, color?, layer? })` / `getBlockInstances()` / `getBlockInstance(id)` / `explodeBlock(id)`**：`insertBlock` 把定义的局部几何先平移使基点落于 `point`，再绕 `point` 逆时针旋转 `rotation` 度并按 `scale` 等比缩放（默认 `0` 度、`1` 倍），新成员实体追加到实体列表，返回 `{ id, blockName, entityIds, layer, color }`。自动实例 id 仍为 `block-1`、`block-2`……；成员实体 id 与块定义复制出的局部实体 id 默认分别为独立的新 UUID，不再由实例 id 拼接，实例的 `entityIds` 记录实际成员引用。显式传入的旧实体 id 仍可保留，插入不会自动选中新实例或改变视口。
- **块颜色与图层**：`insertBlock(..., { color })` 设置块引用色，省略时为 ByLayer（`256`，按引用层解析）；成员可使用 ByBlock（`0`）继承该引用色。`layer` 指定插入层时，所有副本成员都迁入该层，`instance.layer` 也记录它；省略时引用层为 `'0'`，每个成员仍保留定义中的原图层。插入引用的图层必须已存在，未知图层会抛 `RangeError`。每个实例成员带有 `blockInstanceId` 与 `blockName`；`explodeBlock` 会把成员最终的 ByBlock 颜色固化为解析后的具体 RGB/ACI 颜色，再清除这些归属字段（几何与成员 id 不变）并返回成员 id，之后成员可单独选择或重新编组，外观保持不变。
- **初始数据**：`new CadCanvas(host, { layers, entities, blocks, groups, blockInstances })` 可一次传入初始图层、定义、初始编组与初始插入实例（`blockInstances` 项同样接受 `color`/`layer`）；处理顺序为 `layers` → `blocks` → `groups` → `blockInstances`。也可以在矩形选框、选择或拖动期间调用组织 API：选择/悬停状态会同步扩展到新的单元，`selectionChange` 会在实际变化时以 `originalEvent: null` 触发。
- 编组或块实例的所有成员必须 `interactive` 且 `draggable`、所在图层可见且未锁定，才能整体拖动；`visible: false` 的成员或位于隐藏/锁定图层的成员不会出现在命中与框选结果中，但如果所在单元被其他成员触发选择，`selectedIds` 仍保留这些 id。`render(newEntities)` 不会删除图层或块定义；只要新实体仍带相同的 `groupId` / `blockInstanceId` / `blockName`，单元归属就会继续生效。

### 校验与错误

构造参数或实体数据不合法时会同步抛错，方便尽早发现数据问题：

- `CadEntityError`（`error.entityId` 可定位具体实体）：未知的实体类型、重复或无效的 `id`、未知字段、非法 `properties`、点数不足的折线、非正半径/半径轴、非法角度或可见性等。
- `CadDocumentError`：`parseCadDocument` / `normalizeCadDocument` / 文档导入的语法、格式/版本、结构、属性、id 和引用错误，带可定位的 `path` 与错误码。
- `TypeError`：宿主或选项类型错误、非法的点/颜色格式/样式/视口参数、变形参数类型错误等。
- `RangeError`：视口缩放不是正数、`padding` 为负数或尺寸非法，ACI 索引或 RGB 通道越界，图层重名或未知/仍被使用，或变形时的非有限数值、缩放系数越界、坐标越界等。

构建后 `console` 中也可以看到具体错误信息。

## 本地演示

```bash
bun run dev        # Bun 全栈开发服务器（HTML 入口自动打包 + HMR，默认 :5173）
bun run build:demo # Bun.build 多页生产构建，输出到 dist-demo/
bun run preview    # Bun.serve 预览 dist-demo/（默认 :4173）
```

`bun run dev` 由 `scripts/dev.ts` 使用 `Bun.serve({ development: true })` 直接托管 `index.html` 和 `perf.html`，源文件改动后自动热更新。`bun run preview` 需要先执行 `bun run build:demo`；同样支持 `PORT` 环境变量，并以 `dist-demo/` 为根目录、拒绝路径穿越。

演示页（`index.html` + `src/main.tsx` + `src/demo/` + `src/index.css`）使用 React 19 与 Tailwind CSS v4 实现：`App.tsx` 负责整体布局，各面板拆分为独立组件，`useCadDemo.ts` 负责挂载 `CadCanvas` 并桥接其事件，`model.ts` 保存纯函数展示模型；样式全部采用 Tailwind 工具类（主题变量与基础层在 `src/index.css` 中定义，跨组件复用的类名集中在 `src/demo/styles.ts`）。Bun 开发服务器与 `build:demo` 都通过 `bun-plugin-tailwind` 直接编译 Tailwind，无需额外的 CSS 构建步骤。性能测试页仍保持纯 DOM 实现，使用重命名后的 `src/perf-base.css` 与 `src/perf.css`。演示页展示：

- 初始场景来自 `src/demo-data.ts` 的 7 个演示图层（含初始为空的“块实例”层；画布还会自动提供默认 `'0'` 层）、22 个初始实体；此后画布是场景、图层、实体 id 和块引用的唯一事实来源；
- 图层独立显示/隐藏与“全部隐藏/显示”；点击图层左侧色块循环切换 ACI 颜色，点击锁头在显示与锁定之间切换；演示默认锁定“图纸边框”图层；对象选择器可以选择任意实体，自动解除其图层的隐藏/锁定并选中它；
- ByLayer 实体跟随图层颜色变化；插入到“块实例”层的块副本默认使用 ByBlock 颜色，可用色块统一改色，分解后仍保留最终颜色；
- 直接操作画布中的实体：悬停高亮、单击选择、`Shift` + 单击多选、双击还原所选单元（保留编组/块归属）、按住拖动平移实体、拖动中按 `Escape` 取消、右键查看坐标；
- 空白处按住拖动框选：从左向右为窗口选择、从右向左为交叉选择，`Shift` 追加、`Alt` 减去，`Escape` 取消预览；
- 编组与 CAD 块面板：把选中实体组合/取消组合；用所选实体创建命名块定义、选择定义并插入副本（演示页默认附带 15° 旋转与 0.9 缩放）、分解块实例；块成员可整体拖动或重置；
- 实体样式切换：`霓虹`、`蓝图`、`高对比` 三套基础样式，选中、悬停、拖动状态使用独立的强调样式；
- 交互与变形面板：选择任意一种实体类，执行平移、旋转、放大或镜像，并可将所选对象重置为初始几何；
- 工具栏的放大、缩小、适应视图（快捷键 `+`/`-`/`F`）；
- 标题栏的“导出 JSON”“导入 JSON”：导出下载当前完整画布（含 id、业务属性、图层、块和组织结构）；导入只读取本地 `.json` 文件，先解析校验，成功后才询问是否替换。取消或失败不会调用导入，错误显示在可访问的状态区域，可重新选择同一文件；文件不会上传或写入浏览器本地存储；
- 光标下的实时 CAD 坐标，以及当前缩放百分比；桌面、平板（820px）、手机（390px、320px）下的响应式布局。

画布底部的交互提示条会显示最近的悬停、单击、选择、框选、编组、块与拖动状态；`Space` + 拖拽或中键拖拽在实体上同样只平移视图，不会拖动实体或开始框选。

### 性能测试页

性能测试页（`perf.html` + `src/perf.ts` + `src/perf.css`）用于快速观察大量随机实体下的纯渲染耗时：

- **自定义批量数量**：“新增”和“删除”各自提供整数输入框，默认 `10,000`，支持 `1–50,000`；任一非法值会在输入框下方显示错误并禁用对应按钮，合法值会立即同步更新按钮、空态提示与测试口径文案。快捷预设 `1k / 5k / 10k / 25k / 50k` 会同时设置两个数量。数量解析函数 `parsePerfBatchCount(raw)` 随页面的纯数据模块导出。
- **随机新增**：按当前新增数量批量生成实体，覆盖直线、折线、圆、圆弧和椭圆五种类型，随机几何与霓虹色系描边。
- **随机删除**：按当前删除数量从当前实体中无放回随机抽取并移除，不修改未被抽中的实体；当前实体数量不足时按钮禁用。
- **实体交互选项**：悬停、单击、双击、拖动、框选、右键六个开关默认全部关闭，只保留视口平移与缩放；运行时通过 `canvas.setInteractionOptions()` 逐项切换，并对已存在和新加入的实体同时生效。开启悬停会实时高亮命中的实体；开启单击/框选后取消对应选项会清空当前选择；指针事件和状态重绘不计入 `CadCanvas.render()` 的纯渲染计时。“全关”会一次性关闭六个开关。
- **清空**：清空场景并把视口恢复到初始中心与 50% 缩放。首次新增（以及清空后的首次新增）会自动 `fitToView(44)`；之后继续新增保持当前视图。
- **指标面板**：显示实体总数、操作次数、最近一次 `CadCanvas.render()` 耗时、随机生成/采样耗时、端到端耗时，以及浏览器支持时的 JS 堆占用（内存数据仅作参考）。
- **计时口径**：`Canvas.render()` 只统计实体校验、克隆并提交给 Leafer 重建的同步耗时；随机生成/采样只统计随机数据构造或抽样耗时；端到端耗时还包含视图适配和属性读取。具体数值取决于设备、浏览器与当前场景规模。

随机生成、删除与数量解析逻辑位于 `src/perf-data.ts`，导出 `createRandomPerfEntities()`、`removeRandomPerfEntities()`、`createSeededRandom()` 和 `parsePerfBatchCount()`，不依赖 DOM，可由单元测试直接覆盖。

## 脚本与构建

需要 Bun 1.5+，配置位于 `bunfig.toml`（`bun test` 预加载 `tests/setup.ts`，`bun fmt` 使用 80 列、无分号、单引号）。

```bash
bun run dev          # Bun.serve 开发服务器 + HTML 入口打包/HMR
bun run typecheck    # bun check（TypeScript 项目引用检查）
bun run test         # bun test（几何、视口、校验、实体类、变形、样式、颜色/图层与相交/交互辅助）
bun run lint         # Bun 内置 linter（bun lint --no-script）
bun run format       # bun fmt src tests scripts
bun run format:check # bun fmt --check src tests scripts
bun run build        # bun check + Bun.build 类库（ESM/source map）+ tsc 类型声明
bun run build:lib    # 仅 Bun.build 类库脚本
bun run build:types  # 仅生成类型声明
bun run build:demo   # Bun.build 多页演示构建（输出到 dist-demo/）
bun run preview      # Bun.serve 静态预览 dist-demo/
bun run hooks:install # 启用 .githooks/（bun install 会通过 prepare 自动执行）
bun run hooks:check   # Git pre-commit 使用：格式检查 + lint + 类型检查
bun run hooks:verify  # Git pre-push 使用：hooks:check + 测试 + 类库/演示构建
bun run prepack      # lint + 完整类库构建（打包前自动执行）
```

类库会输出到 `dist/`，入口为 `dist/index.js`，类型入口为 `dist/index.d.ts`；`package.json` 的 `files` 仅包含 `dist/`。类库由 `scripts/build-lib.ts` 调用 `Bun.build` 生成（关闭 tree-shaking 以保留 Leafer 插件的副作用导入），声明文件由 `tsc -p tsconfig.lib.json` 生成。演示页与性能测试页以 HTML 为入口由 `scripts/build-demo.ts` 一次性构建，资源带 hash 并拆分共享 chunk。

类库构建将 Leafer 相关导入标记为 external，不会打进产物。运行时依赖为以下固定版本（均为 `2.3.5`）：

- `leafer-ui`
- `@leafer-in/viewport`（视口平移/缩放）
- `@leafer-in/scale-fixed`（缩放时保持线宽）

### Git hooks

仓库使用 Git 原生的 `core.hooksPath`，hook 文件位于 `.githooks/` 并随仓库版本化。安装依赖时根 `prepare` 会调用 `bun run hooks:install` 设置本地配置；也可以手动执行。安装脚本在不是 Git 工作树（例如从 npm tarball 解包）时会安静跳过。

Windows 原生环境同样可用：需要安装 Bun for Windows 并确保 `bun` 在 PATH 中，Git for Windows 会用自带的 `sh` 执行 hooks。仓库的 `.gitattributes` 强制使用 LF 换行，避免 shell hook 的 shebang 在 Windows 检出时被转换成 CRLF。在 WSL 中开发时，则应在当前 Linux 发行版内安装 Bun。

| Hook         | 执行的检查                        | 说明                                                                                                                                                                             |
| ------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pre-commit` | `bun run hooks:check`             | `bun fmt --check src tests scripts`、`bun lint --no-script`、`bun check`                                                                                                         |
| `commit-msg` | `scripts/check-commit-message.ts` | 要求 Conventional Commits 标题，如 `feat(canvas): add layer visibility controls`；允许 `feat!:`、`fix(scope)!:` 以及 Merge、Revert、`fixup!`、`squash!`、`amend!` 自动生成的消息 |
| `pre-push`   | `bun run hooks:verify`            | 先重复 pre-commit 检查，再运行 `bun test`、`bun run build` 和 `bun run build:demo`                                                                                               |

提交信息允许的 `type` 为 `build`、`chore`、`ci`、`docs`、`feat`、`fix`、`perf`、`refactor`、`revert`、`style`、`test`。紧急情况下可以临时使用 `git commit --no-verify` 或 `git push --no-verify` 跳过本地检查；推送到 GitHub 后，发布工作流仍会执行对应的格式、类型、测试、lint 和构建检查。

## 发布

包名为 `@lucilor/cad-canvas`，当前版本 `0.1.0-beta.1`（beta）。推送到 npm 由 [`.github/workflows/publish.yml`](.github/workflows/publish.yml) 自动完成：推送 `v*` 标签后，workflow 会校验标签与 `package.json` 版本一致，依次运行格式化检查、类型检查、测试、lint、类库与演示构建，再用 `bun pm pack --dry-run` 检查包内容，最后通过 npm Trusted Publishing（OIDC）执行带 provenance 的 `npm publish`。工作流的 Bun 步骤使用 Bun 1.5.0；由于 `bun publish` 暂不支持 npm Trusted Publishing，只有最后一步发布保留 Node.js 24 与 `npm publish`。

当前 beta 版本使用 `beta` dist-tag（`npm install @lucilor/cad-canvas@beta`）；正式版本自动发布到 `latest`，beta 不会覆盖 `latest`。

预览 npm 包内容：

```bash
bun pm pack --dry-run
```

发布新版本：

```bash
# 1. 更新 package.json 的 version 并提交
# 2. 创建与 version 一致的标签并推送
git tag v0.1.0-beta.1
git push origin main --follow-tags
```

工作流使用 GitHub Actions 与 npm 之间的 Trusted Publishing 信任关系，仓库中不需要保存 npm Token。`.github/workflows/publish.yml` 是 npm 侧登记的 workflow 文件名；如果重命名该文件，需要同步更新 npm 的 Trusted Publisher 设置。许可证为 MIT。

## 项目结构

```text
.githooks/
  pre-commit          # 格式、lint、类型检查
  commit-msg          # Conventional Commits 标题校验
  pre-push            # 完整验证：pre-commit 检查 + 测试 + 构建
bunfig.toml           # bun test 预加载与 bun fmt 配置
index.html            # 演示页入口
perf.html             # 性能测试页入口
scripts/
  check-commit-message.ts # commit-msg 校验器（可测试的纯函数 + CLI）
  install-hooks.ts    # 设置 core.hooksPath=.githooks 并补齐执行权限
  dev.ts              # Bun.serve 开发服务器（HTML 入口打包 + HMR）
  build-lib.ts        # Bun.build 类库构建脚本
  build-demo.ts       # Bun.build 演示与性能页多页构建脚本
  preview.ts          # dist-demo/ 静态预览服务器
src/
  index.ts            # 类库公开入口
  cad/
    CadCanvas.ts      # 画布生命周期、渲染、视口、交互状态机与事件
    document.ts       # 版本化文档的严格解析、校验、规范化与序列化
    ids.ts            # UUID 校验、生成与克隆选项读取
    json.ts           # 自定义属性 JSON 校验与防御性深拷贝
    CadLayer.ts       # CAD 图层值对象（仅 id 可通过 resetIds 更新）
    color.ts          # ACI 解析/转换、RGB、ByLayer/ByBlock 与颜色解析
    aci-colors.ts     # 256 项标准 ACI 调色板
    entities/         # CadEntity 基类与五种实体类、实体工厂
    transforms.ts     # 仿射矩阵、镜像轴解析与变形数值校验
    geometry.ts       # CAD 路径构造、Y 轴翻转、圆弧/椭圆采样、包围盒
    hit-test.ts       # 轮廓/填充命中检测
    selection.ts      # 框选/交叉选择、编组单元扩展与选择差量
    blocks.ts         # 块定义创建、块实例插入/分解与坐标变换
    interaction.ts    # 状态样式合并、默认选择规则与选择差量
    viewport.ts       # 适配算法与坐标变换
    validators.ts     # 构造参数与实体校验
    errors.ts         # CadEntityError 与 CadDocumentError
    types.ts          # 公开类型
  demo-data.ts        # 演示实体与图层定义
  main.tsx            # 演示页 React 挂载入口
  index.css           # Tailwind CSS v4 入口、主题变量与基础层
  demo/
    App.tsx           # 演示页整体布局
    TopBar.tsx        # 顶栏与导航
    Sidebar.tsx       # 侧栏容器
    LayerPanel.tsx    # 图层列表
    TransformPanel.tsx # 变形、样式与对象选择
    OrganizationPanel.tsx # 框选、编组与块
    DataPanel.tsx     # JSON 导入导出
    Snippet.tsx       # 用法示例
    Stage.tsx         # 画布宿主、工具栏与状态提示
    model.ts          # 纯函数展示模型
    useCadDemo.ts     # CadCanvas 生命周期与事件桥接
    styles.ts         # 复用的 Tailwind 类名
    icons.tsx         # 内联 SVG 图标
  perf-base.css       # 性能测试页基础样式
  perf-data.ts        # 性能测试用的随机实体生成与抽样函数
  perf.ts             # 性能测试页交互与指标面板
  perf.css            # 性能测试页样式
tests/
  setup.ts            # bun test 预加载：Leafer 无 DOM 测试适配
```

## 当前范围

CadCanvas 聚焦于二维 CAD 实体的矢量渲染、几何变形、指针交互与视口内核，不解析 DXF/DWG，也不包含标注、文本、样条曲线或实体捕捉。交互能力覆盖轮廓/填充拾取、窗口/交叉框选、编组、CAD 块的保存/插入/分解、图层显示/锁定、ACI 颜色与 ByLayer/ByBlock 继承、悬停/选中/拖动样式、平面拖动及取消、版本化 JSON 文档导入导出与自定义业务属性；暂不包含嵌套块、块属性、块内编辑、控制点或旋转手柄、吸附、键盘微移和撤销栈。`getEntities()` 只返回实体列表；需要持久化图层表、块定义、块实例和文档属性时应使用 `exportToJson()` / `exportDocument()`，演示页顶部提供“导出 JSON”和“导入 JSON”按钮。`render()` 不会隐式创建图层，图层表通过 `layers` / `addLayer()` 或完整文档导入维护。图层状态目前提供 `visible` 与 `locked`，不包含冻结、线型、打印样式等扩展 CAD 属性。性能测试页的随机增删计时用于观察当前浏览器与设备上的渲染表现，不代表跨设备的吞吐承诺。
