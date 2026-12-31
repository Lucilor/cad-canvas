# CadCanvas

基于 [Leafer UI](https://www.leaferjs.com/) 的 TypeScript CAD 实体渲染器。`CadCanvas` 使用 CAD 的 Y 轴向上坐标系，把二维线框实体渲染到可缩放、可平移的矢量画布中。每种实体都有独立的类，可以直接对实体执行平移、旋转、缩放和镜像，并在画布中响应悬停、选择、双击、右键、框选和夹点编辑；还可以把多个实体组合为一个操作单元，或定义为可复用的 CAD 块并插入、变换和分解实例。画布同时提供命名 CAD 图层、图层可见/锁定状态、ACI 索引色以及 ByLayer/ByBlock 颜色继承，并支持文档、图层和实体携带独立业务属性的版本化 JSON 文档导入导出。

项目同时包含可发布的类库入口（`src/index.ts`）、完整的交互式演示页，以及可自定义批量数量和实体交互的性能测试页。

## 特性

- **实体类型**：直线、折线、样条曲线、圆、圆弧、椭圆、复合标注、多行文本。
- **独立实体类**：`CadLine`、`CadPolyline`、`CadSpline`、`CadCircle`、`CadArc`、`CadEllipse`、`CadDimension`、`CadMText` 封装各自的数据与变形逻辑，方法支持链式调用。
- **原生级变形**：平移、绕任意点旋转、等比缩放和沿任意轴镜像都会直接变换实体几何；圆弧镜像后仍保持正确的逆时针扫掠方向。
- **实体交互与夹点编辑**：支持悬停、单击选择、单选/多选模式、`Shift`/`Ctrl`/`Cmd` 切换选择、空白处取消选择、双击和右键菜单数据请求。多选模式下新点选的实体或框选结果会累加到已选实体，而不是替换它们。先选中实体，再拖动夹点：独立线段端点夹点拉伸、中点夹点平移，折线用顶点与边中点、样条用插值节点与包围盒中心平移、圆用圆心与象限点、圆弧用圆心平移加起点/弧中点/终点三点重算（整圆用象限点）、椭圆用中心与局部轴端、多行文字用插入点与宽度、标注用定义点与尺寸线偏移或弧半径；编组和块实例只有一个位于合并包围盒中心的整体平移夹点。编辑使用指针捕获，`Escape` 可取消并还原几何；命中检测同时考虑轮廓容差和实体的闭合填充。
- **绘图辅助**：`F3` 开启或关闭对象捕捉，`F8` 开启或关闭正交；两者默认关闭，可跨手势保持并可在夹点拖动中切换。正交下整体平移以起始夹点为基准沿 CAD X/Y 主轴约束落点，拉伸端点也沿穿过起始夹点的水平或垂直轴约束。拖动夹点时按住 `Shift` 临时正交，松开即恢复为 `F8` 的持久设置；不需要移动指针即可重新约束当前几何。精确捕捉优先于正交，未捕捉时才走正交约束；对象捕捉只参考静止的可见几何，排除正在拖动的单元，支持端点、交点、中点、圆心、象限点、插入点、节点和标注点。
- **框选**：在空白处拖动时，从左向右绘制实线窗口并选中被完全包围的实体，从右向左绘制虚线交叉框并选中接触到的实体。框选时按住 `Shift`/`Ctrl`/`Cmd` 累加选择，按住 `Alt` 减去选择；多选模式下无需修饰键，框选结果默认累加到已选实体。命中一个成员时会自动扩展到整个编组或块实例。夹点拖动期间的 `Shift` 只用于临时正交。画布会为编组和块实例绘制不同颜色的虚线包围框。
- **实体 CRUD 与内部剪贴板**：`getEntity()` / `addEntity()` / `addEntities()` / `updateEntity()` / `removeEntity()` / `removeEntities()` 提供带校验的增删改查；`copyEntities()` / `pasteEntities()` / `hasClipboard()` / `clearClipboard()` 提供画布自带的内部剪贴板，复制与粘贴会保留并重建编组、块实例关系。
- **数据驱动的可扩展右键菜单**：CadCanvas 不创建菜单 DOM，也不注入菜单样式；在实体或画布空白处右键时派发 `contextMenuRequest`，返回包含内置条目、自定义按钮和启用菜单的动作的完整 `{ context, items }` 数据。内置条目包含复制、粘贴、删除、组合、取消组合、选择整个组合、分解块实例、选择全部和取消选中全部，并提供标签、图标、快捷键提示、可用状态和多级子菜单；`items` 中保留顶层和子菜单的分隔线，隐藏条件与空子菜单在每次请求时求值。界面、样式、定位、焦点和键盘交互完全由外部实现；没有可见条目时返回空数组且不阻止浏览器原生菜单。`registerContextMenuButton()` / `unregisterContextMenuButton()` 或构造选项 `contextMenuButtons` 可注册自定义按钮；外部界面通过 `canvas.invokeContextMenuAction(id, context)` 或 `invokeCadContextMenuAction()` 执行动作。演示页使用 React 自绘菜单。
- **动作配置与快捷键**：`actions` / `registerAction()` 用函数定义动作，可选开启键盘快捷键与右键菜单项；同一份动作逻辑可从快捷键和菜单两个入口触发，菜单项会自动显示规范化的快捷键（如 `Shift+H`、`Ctrl+Shift+Z`）。`contextMenu` 可传 `true` 或与注册右键菜单相同的显示配置对象（文案、图标、可用/显示条件等）。画布还自动注册六个可直接从键盘调用的内置动作：复制、粘贴、删除、组合/取消组合、选择全部和取消选中全部；其 id 与快捷键规范由包导出，可通过 `getActions()` 查询。
- **组合与 CAD 块**：`group()` / `ungroup()` 管理轻量编组；`createBlock()` 把几何快照复制为按基点归零的命名块定义，`insertBlock()` 在插入点按旋转、缩放、颜色和图层参数实例化，支持多个独立实例；`explodeBlock()` 原地释放成员，几何不变、成员恢复单独选择，ByBlock 颜色会固化为最终颜色。
- **CAD 图层**：实体默认属于 `'0'` 层；可通过 `layers`、`addLayer()`、`updateLayer()`、`renameLayer()`、`removeLayer()` 管理命名图层，重命名会同步迁移实体、块引用和剪贴板快照（`'0'` 层除外）。隐藏图层不绘制、不参与命中/框选/适应视图；锁定图层仍显示但不可交互；图层状态或颜色变化会重建对应渲染，且隐藏/锁定会使相关实体退出选择与悬停。图层可携带独立于内置字段的 JSON `properties` 业务属性。
- **ACI 颜色**：实体和图层可使用 ACI 1–255、`#rgb`/`#rrggbb` 或 RGB 对象；实体额外支持 ACI `0`（ByBlock）和 `256`（ByLayer）。`aciToRgb()`、`rgbToAci()`、`resolveCadColor()` 等转换函数随包导出。
- **背景自适应颜色**：`autoInvertColor` 默认为 `false`（关闭），设为 `true` 或传入 `{ referenceColor?, threshold? }` 可启用并配置。最终解析出的描边/填充颜色（包括 CAD 颜色、默认样式、实体样式、状态样式以及标注文本与箭头等组件）与参考颜色的 WCAG 对比度低于阈值（默认 1.2）时，会自动翻转为 RGB 补色；若补色仍然过近（例如中灰色背景）则改用黑或白。参考颜色默认为画布背景 `background`，可用 `referenceColor` 指定其他不透明 CSS 颜色。`getAutoInvertColor()` / `setAutoInvertColor(value)` 可在运行时读取或更新。
- **CAD 坐标系**：`[x, y]` 为 CAD 单位，Y 轴向上；屏幕 Y 轴向内翻转只发生在渲染边界。
- **分层样式**：`defaultStyle` → 实体 `style`（若未显式给出 `style.stroke`，可用实体 `color` 解析出的颜色覆盖）→ 画布级 `stateStyles` → 实体级 `hoverStyle`/`selectedStyle`/`draggingStyle` 逐字段合并；线宽以 CSS 像素计，缩放时保持清晰。
- **自定义实体渲染**：`entityRenderer` 回调可基于实体几何和 `properties` 返回自己的 Leafer UI 节点，例如在每根线上方绘制 `properties.name`。回调会取得已经过默认样式、CAD 颜色、状态样式和背景自适应处理的 `style`；返回 `undefined`/`null` 保留内置视图，返回节点或节点数组则替换显示。还可将节点包装为 `{ node, interaction? }`，按实际绘制区域登记自定义命中并配置悬停、点击、夹点拖动等能力：线上文字等部件可扩大拾取区域；若它覆盖了所选 CAD 几何的夹点位置，其 `drag` 等开关还会覆盖该夹点的交互策略。自定义装饰不改变夹点位置、框选和适应视图所用的 CAD 几何，并可通过 `setEntityRenderer()` 在运行时替换或恢复内置渲染。
- **类型化事件与自定义派发**：通过构造选项 `on` 或 `canvas.on()` / `once()` 订阅指针交互、选择、实体变更、视口、文档、图层、块、剪贴板、样式、交互设置、绘图辅助模式、动作、自定义按钮变化和右键菜单请求；`off()` 移除监听器，`emit()` 可派发应用自定义事件。所有内置操作完成后都会派发对应事件，拖动事件的 `affectedIds` 会列出一起移动的全部成员。
- **性能测试页**：访问 `/perf.html`（演示页顶栏有入口），新增与删除的批量数量可分别设置为 1–50,000，并提供 1k、5k、10k、25k、50k 快捷预设；悬停、单击、双击、拖动、框选和右键交互可逐项开启，实时显示实体总数、`CadCanvas.render()` 耗时与生成/采样耗时。
- **视口操作**：滚轮以光标为中心缩放，按住鼠标中键拖拽平移；`interaction.zoom` 和 `interaction.pan` 可分别关闭缩放与平移（默认均开启），缩放范围 1%–25600%。
- **响应式**：通过 `ResizeObserver` 同步容器尺寸与位图尺寸，缩放和平移后保持视口中心。
- **数据安全**：输入实体会在构造和 `render()` 时整体校验并深拷贝；构造失败不会留下半成品，`render()` 校验失败时保留原内容，`getEntities()` 和图层查询返回深拷贝。
- **JSON 文档与自定义属性**：`exportDocument()` / `exportToJson()` 导出格式版本、画布、图层、块定义与实例、全部实体以及文档、图层和实体的独立自定义属性；CAD 颜色统一导出为小写六位 `#rrggbb` 字符串或 ACI 索引数字。`importJson()` / `importDocument()` 先完整校验再原子替换，失败不会改动当前文档。业务属性只保存在 `properties` 中，不会混入内置 CAD 字段。
- **标识**：`CadCanvas`、`CadLayer` 和所有 `CadEntity` 都有 `id`，缺省时自动生成 UUID v4。画布、图层、实体、块实例和文档中的 `canvasId` 接受调用方显式传入的任意非空字符串，并原样保留。`resetIds()` 为实例重新生成 UUID 标识，`clone(..., { resetId: true })` 让副本使用新标识，默认克隆保留原标识。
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

在终端输出的本地地址（默认 `http://localhost:5173`；可用 `PORT=xxxx bun run dev` 覆盖）查看演示页，访问 `/perf.html`（或点击顶栏“性能测试”）打开性能测试页。演示页包含 9 个演示图层（画布还会自动补齐默认 `'0'` 层）、23 个初始实体，支持图层显示/隐藏、锁定隔离、ACI 色切换、实体交互、框选、组合、块定义/插入/分解、样式切换、变形面板、工具栏缩放、适应视图以及实时 CAD 坐标读数。

演示页右上角的 **界面设置** 可单独隐藏顶部菜单栏、属性面板、底部状态栏和各个画布内模块，也能仅恢复默认布局。**查看 → 恢复默认设置** 会同时恢复语言、配色、布局、线宽显示和绘图辅助等偏好；顶部菜单栏隐藏时，也可从右上角的 **界面设置** 执行同一操作。该命令不修改图纸内容或标注样式。偏好保存在当前浏览器。实时坐标、缩放控件、对象捕捉和正交模式开关位于底部状态栏；操作提示等由独立的 Canvas 层绘制。这些界面元素不随图纸缩放或平移，也不会写入导出的 JSON 或 PNG。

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

| 类             | `type`        | 几何字段                                     | 说明                                                                                  |
| -------------- | ------------- | -------------------------------------------- | ------------------------------------------------------------------------------------- |
| `CadLine`      | `'line'`      | `start`, `end`                               | 两点间的直线段                                                                        |
| `CadPolyline`  | `'polyline'`  | `points`, `closed?`                          | 至少两个点；`closed: true` 时闭合                                                     |
| `CadSpline`    | `'spline'`    | `points`, `closed?`                          | 至少两个点；均匀 Catmull-Rom 三次曲线经过每个点，`closed: true` 时平滑闭合             |
| `CadCircle`    | `'circle'`    | `center`, `radius`                           | 圆                                                                                    |
| `CadArc`       | `'arc'`       | `center`, `radius`, `startAngle`, `endAngle` | 角度为度，自 CAD +X 轴逆时针；从 `startAngle` 逆时针扫到 `endAngle`，起止相同表示整圆 |
| `CadEllipse`   | `'ellipse'`   | `center`, `radiusX`, `radiusY`, `rotation?`  | `rotation` 为度，在 CAD 坐标系中逆时针                                                |
| `CadMText`     | `'mtext'`     | `position`, `text`, `height`, `width?`       | 纯文本 MTEXT；支持 `\n` 换行、宽度换行、九点锚点、旋转、字体和行高                    |
| `CadDimension` | `'dimension'` | `dimensionType`, 几何定义点/线位置           | 统一复合标注；`dimensionType` 支持 `linear`、`aligned` 和 `angular`                   |

所有坐标、半径和文本尺寸都以 CAD 单位表示。`radius`、`radiusX`、`radiusY`、`height`、`width` 和 `lineHeight` 必须大于 0，否则会抛出 `CadEntityError`。构造字段分别由 `CadLineProps`、`CadPolylineProps`、`CadSplineProps`、`CadCircleProps`、`CadArcProps`、`CadEllipseProps`、`CadMTextProps` 和 `CadDimensionProps` 描述。

```ts
const note = new CadMText({
  position: [100, 80],
  text: '机床基础\n设计验收',
  height: 4,
  width: 36,
  rotation: 30,
  align: 'middle-center',
  fontFamily: 'sans-serif',
  lineHeight: 1.2,
  color: 'ByLayer',
})
```

MTEXT 的 `position` 是九点对齐锚点；`align` 可选 `top-left`、`top-center`、`top-right`、`middle-left`、`middle-center`、`middle-right`、`bottom-left`、`bottom-center` 和 `bottom-right`，默认 `top-left`。`width` 是换行宽度，省略时不自动换行；显式 `\n` 始终换行。`lineHeight` 是字高倍数，默认 `1.2`。首版只处理普通文本和换行，不解释 DXF 的富文本或格式转义。文本填充优先采用 `style.fill`，否则采用解析后的 CAD `color` / `style.stroke`。`text` 允许为空或仅含空白字符；空文本仍保留一个行高的占位边界，并在校验时通过 `console.warn` 给出警告。

标注使用一个实体 ID 和交互单位；尺寸线/弧线、两条尺寸界线、箭头和文字是内部子元素，不会额外写入文档。线性标注测量其旋转测量基准上的投影距离，对齐标注测量两定义点距离，角度标注显示两射线的较小夹角。

```ts
const length = new CadDimension({
  dimensionType: 'linear',
  start: [100, 100],
  end: [300, 100],
  dimensionLinePoint: [100, 60],
  axis: 'horizontal',
  dimOverride: {
    dimblk: '',
    dimasz: 6,
    dimtxt: 8,
  },
})

const aligned = new CadDimension({
  dimensionType: 'aligned',
  start: [100, 100],
  end: [240, 180],
  dimensionLinePoint: [80, 210],
})

const angle = new CadDimension({
  dimensionType: 'angular',
  center: [400, 200],
  start: [500, 200],
  end: [400, 300],
  radius: 60,
  textOverride: '90°',
})
```

`textOverride` 可覆盖自动生成的数值，`textPosition` 可指定文字中心的 CAD 坐标，`textRotation` 可指定文字的绝对方向（从 CAD 坐标系的 +X 轴逆时针计，单位为度）。这三者都不是样式属性。线性标注的 `rotation` 描述测量基准旋转，便于在旋转或镜像后保持其线性语义；`axis: 'vertical'` 在该旋转基础上再偏转 90°。

### 标注样式管理

内置工作台的「绘图辅助 → 标注样式…」可新建、复制、修改样式，将样式设为当前，或将其应用到选中的可编辑标注。样式更新后会同步影响引用它的标注。样式 API 和图纸 JSON 使用 [CAD DIMSTYLE 属性名](https://ezdxf.readthedocs.io/en/stable/tables/dimstyle_table_entry.html#dimstyle)，工作台标签显示对应的变量名：

| 样式属性 | 含义 |
| --- | --- |
| `dimblk` | 两端共用的箭头。当前支持 `''`（闭合实心）、`OPEN`（开放）、`OBLIQUE`（沿用现有短线渲染）。 |
| `dimasz` | 箭头大小。 |
| `dimtxt` | 文字高度。 |
| `dimexo` | 尺寸界线从测量点起的偏移。 |
| `dimexe` | 尺寸界线超出尺寸线的长度。 |
| `dimgap` | 文字间距。CadCanvas 保留原来的带符号文字中心偏移算法，并不模拟完整的 CAD 文字排布。 |
| `dimscale` | 标注样式的整体比例，为有限正数，默认 `1`。缩放箭头大小、字高、尺寸界线偏移与超出量以及文字间距；不影响测量值。 |

命名样式和实体的样式替代只支持上表的标注样式变量。实体用 `dimensionStyleId` 引用命名样式、用 `dimOverride`（`CadDimensionOverride`）保存替代值：例如 `dimOverride.dimtxt` 优先于样式的 `dimtxt`，有效的 `dimscale` 同时缩放继承和替代的长度。

选中标注后，可在「属性 → 常规」的「标注样式」下拉框中查看或切换它引用的样式。切换或选择「无命名样式」只影响该标注，不会改变绘图时使用的当前样式，也不会清除 `dimOverride`。从这里打开编辑器，可选择编辑命名样式本身（影响引用它的标注），或仅编辑当前实体的样式替代。替代字段留空时继承命名样式；没有命名样式时使用绘图默认值。

```ts
const detail = canvas.addDimensionStyle({
  name: '详图标注',
  dimblk: 'OPEN',
  dimasz: 3,
  dimtxt: 5,
  dimexo: 1,
})
canvas.setActiveDimensionStyle(detail.id) // 影响随后在工作台绘制的标注
canvas.applyDimensionStyle(canvas.getSelectedIds(), detail.id)
canvas.updateDimensionStyle(detail.id, { dimtxt: 6 })
```

- `getDimensionStyles()`、`getDimensionStyle(id)` 返回与画布独立的副本。`updateDimensionStyle(id, patch)` 按顶层字段更新；传入 `undefined` 可清除该字段、恢复默认值。样式名称不区分大小写，重命名不会改变其 ID。
- `removeDimensionStyle(id)` 不能删除当前样式、仍被引用的样式，或内置的 `Standard`；`Standard` 不能重命名，但可以调整属性。其 ID 可通过 `CAD_STANDARD_DIMENSION_STYLE_ID` 获取。
- 程序创建标注时可显式传入 `dimensionStyleId` 继承样式；省略时仅应用实体自己的 `dimOverride` 和默认值。`getResolvedData()` 的 `dimOverride` 提供已合并、已缩放的样式字段；`toObject()` 只输出实体自身的覆盖值。样式定义、当前样式和实体的样式引用、覆盖值都随图纸 JSON 保存。读取标注实体、命名样式和 `dimOverride` 时忽略不支持的额外字段，不转换旧设置；仍校验支持的字段及标注子类型的几何约束。

先选中独立标注，文字中心会显示拖动夹点。用鼠标单击该夹点开始移动，再单击放置，只改变文字位置，不会改变尺寸线、尺寸界线、箭头或测量值。拖动支持对象捕捉与正交，按 `Escape` 可还原。新位置以 CAD 坐标写入 `textPosition` 并随文档保存；设置 `dimension.textPosition = undefined` 可恢复自动排布。编组与块实例仍然只支持整体夹点拖动。

```ts
type CadPoint = [x: number, y: number]
type CadMirrorAxis = 'x' | 'y' | { point: CadPoint; angle: number }

abstract class CadEntity {
  readonly id: string
  readonly type: CadEntityType
  readonly element: Line | Ellipse | Text | Group | Path
  properties: CadDocumentProperties
  visible: boolean
  layer: string
  color?: CadColor
  style?: CadStyle
  interaction?: CadInteractionConfig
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

- `element` 是表示该实体几何的原生 Leafer `Line`、`Path`、`Ellipse`、`Text` 或 `Group` 元素，几何字段与它保持同步；`CadSpline` 使用包含三次贝塞尔路径的 `Path`，`CadDimension` 使用包含尺寸线、尺寸界线、箭头和文字的 `Group`。`getTransform`、`getBounds`、`getLayoutBounds`、`getLayoutPoints` 直接转发给 `element`，签名、默认值与语义和 Leafer UI 相同：边界查询默认 `type = 'box'`、`relative = 'world'`；`relative` 除 Leafer 的 `ILocationType | ILeaf` 外也可传另一个 `CadEntity`。`setTransform`、`transform` 保留相同的参数签名，但会校验矩阵并立即写回几何字段，结果可随 `toObject()` 导出并随 `clone()` 保留；详见[变形操作](#变形操作)。
- `clone(options?)` 返回同类型类实例的深拷贝，默认保留原 `id`；传 `{ resetId: true }` 时只为副本生成新 UUID，源对象不变。`resetIds()` 原地替换当前实例的 UUID 并返回 `this`；画布事件给出的活实体也可直接重置，画布会同步块成员引用、选择、悬停和拖动所用的 id，而 `getEntities()` 的副本重置后不会影响画布。`toObject()` 返回包含当前 `id` 和自定义属性的普通 `CadEntityData` 对象，适合序列化或传给几何辅助函数。
- `properties` 是独立的普通 JSON 对象，可修改其中的业务数据；空对象在 `toObject()` / JSON 输出中省略，读取实例时始终为对象。传入、克隆、读取和导出都会深拷贝并校验其内容，非法运行期值会在下一次需要验证的操作中抛错。
- `interaction` 默认开启全部交互；可传 `false` 整体关闭，或传 `CadInteractionOptions` 精细配置。`interaction: false` 的实体不参与悬停、点击、双击、右键、拖动和框选；`interaction: { drag: false }` 的实体仍可被点击选择，只是不能拖动。能力开关、阈值及冲突优先级见[交互与事件](#交互与事件)。
- `layer` 默认为 `'0'`，必须是已存在的图层名；`color` 是可选 CAD 颜色，省略时不参与 CAD 颜色解析（继续使用样式中的 `stroke`）。
- `groupId`、`blockInstanceId`、`blockName` 是编组/块归属元数据，由 `group()`、`insertBlock()` 等画布方法维护，也会随 `clone()` / `createCadEntity()` 复制；块定义在存储时会扁平化组织关系，不保留这些字段。通常应通过画布 API 而不是直接修改这些字段来组织实体。
- `visible` 默认为 `true`。隐藏实体仍可用代码选择，但不会被拾取、命中、框选或计入 `fitToView()`；它的选择/悬停/拖动样式也不会绘制。
- 类实例的几何字段可直接读取，例如 `line.start`、`polyline.points`、`ellipse.rotation`、`mtext.text`；`CadEllipse.rotation` 始终归一化到 `(-90, 90]`，MTEXT 镜像会变换锚点和文字方向但不会反转字形。
- 数据接口 `CadLineData`、`CadPolylineData`、`CadSplineData`、`CadCircleData`、`CadArcData`、`CadEllipseData`、`CadMTextData`、`CadLinearDimensionData`、`CadAlignedDimensionData`、`CadAngularDimensionData` 和联合类型 `CadEntityData` 仍可表示纯数据；旧名称 `CadLineEntity` 等保留为对应 `*Data` 类型的别名，`CadDimensionData`/`CadDimensionEntity` 表示三类标注数据联合。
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
- **`rotate(angle, origin = [0, 0])`**：绕 `origin` 逆时针旋转 `angle` 度。线段、折线与样条旋转端点，圆与圆弧旋转圆心，圆弧角度同步增加，椭圆增加自身旋转角。
- **`scale(factor, origin = [0, 0])`**：绕 `origin` 等比缩放，`factor` 必须为 `(0, 1_000_000]` 内的有限数。圆的半径、椭圆的半径轴按比例缩放，圆弧角度不变；标注会更新 `dimOverride.dimscale` 来同步缩放箭头、字高、文字间距和尺寸界线偏移/超出量，不会改写这些长度的原始字段。
- **`mirror(axis)`**：`'x'` 表示沿 X 轴反射（翻转 Y），`'y'` 表示沿 Y 轴反射（翻转 X）；`{ point, angle }` 表示沿经过 `point`、方向角为 `angle` 度的直线反射。圆弧镜像时会重排起止角以保持正确的逆时针扫掠几何，整圆保持整圆；椭圆旋转角重新归一化。
- **`setTransform(matrix, …)` / `transform(matrix, …)`**：Leafer 风格的矩阵入口，两者都把 `{ a, b, c, d, e, f }` 指定的仿射变换立即写回几何字段并同步 `element`；后续查询、`toObject()`、`clone()` 和普通变形都会基于变换后的几何。线段、折线和样条支持任意有限仿射矩阵；圆和圆弧仅支持等比缩放、旋转、反射及其组合，非等比、错切或退化矩阵抛 `RangeError`；椭圆支持任意非退化仿射矩阵，结果以新的半径轴和归一化旋转角表示。省略 `matrix` 时不做任何事；矩阵字段缺失或非有限、或结果超出坐标/半径限制时抛 `RangeError`，且失败不会修改实体。为兼容 Leafer 签名而保留的 `resize`、`transition`、`boundsType` 参数不产生额外效果。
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

`defaultStyle` 与实体 `style` 逐字段合并，实体字段优先。`fill` 可用于闭合折线、闭合样条、圆和椭圆；圆弧与开放曲线只绘制轮廓。标注沿用通用的实体与图层颜色及交互状态渲染，不再单独设置部件渲染风格；标注专用外观由 DIMSTYLE 变量控制，例如用 `dimtxt` 指定字高。

交互状态样式分为画布级和实体级两层：

```ts
interface CadStateStyle extends CadStyle {
  color?: string // CSS 颜色简写，同时指定 stroke 和 fill
}

interface CadStateStyles {
  hover?: CadStateStyle
  selected?: CadStateStyle
  dragging?: CadStateStyle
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

画布级 `stateStyles` 的每一层还可以用 `color` 作为简写，等价于同时指定 `stroke` 和 `fill`；如果同一层还显式提供了 `stroke` 或 `fill`，则以显式字段为准。

### 自定义渲染

通过构造选项 `entityRenderer`，可以用实体自身的几何或 `properties` 决定它在画布中的 Leafer UI 显示。渲染器每次重绘都会收到 `CadEntityRenderContext`，其中 `defaultView` 是按当前样式准备好的内置视图，`style` 是包含交互状态和自动颜色翻转的最终解析样式：

```ts
import { CadCanvas, CadLine } from '@lucilor/cad-canvas'
import { Text } from 'leafer-ui'

const line = new CadLine({
  start: [0, 0],
  end: [500, 0],
  properties: { name: '主梁' }, // 自定义业务属性放在 properties 中
})

const canvas = new CadCanvas(host, {
  entities: [line],
  entityRenderer: ({ entity, defaultView, style }) => {
    if (!(entity instanceof CadLine)) return defaultView

    const [startX, startY] = entity.start
    const [endX, endY] = entity.end
    return [
      defaultView,
      {
        node: new Text({
          text: String(entity.properties?.name ?? ''),
          x: (startX + endX) / 2,
          y: (startY + endY) / 2 + 12,
          // CAD 的 Y 向上，Leafer Text 的局部 Y 向下；翻转后文字保持正立
          scaleY: -1,
          around: 'center',
          fill: style.stroke,
        }),
        // 为文字区域登记自定义交互；夹点仍位于 CAD 线段的端点和中点
        interaction: { drag: true },
      },
    ]
  },
})
```

```ts
interface CadEntityRenderContext {
  entity: CadEntity // 当前实体实例，只读使用；修改画布实体请走 CRUD API
  defaultView: IUI // 已按当前样式处理的 Leafer 内置视图
  style: CadResolvedStyle // { stroke, fill, strokeWidth, lineCap, lineJoin, opacity }
  canvas: CadCanvas // 当前画布
}

interface CadEntityRenderPart {
  readonly node: IUI
  readonly interaction?: CadInteractionConfig // 省略时仅显示；false 仍会阻挡下层命中
}
type CadEntityRenderEntry = IUI | CadEntityRenderPart
type CadEntityRenderResult =
  | CadEntityRenderEntry
  | readonly CadEntityRenderEntry[]
  | null
  | undefined
  | void
type CadEntityRenderer = (context: CadEntityRenderContext) => CadEntityRenderResult
```

- **返回值**：返回 `IUI` 节点时会替换内置视图；返回多个节点时，它们会被放进一个以实体 `id` 命名的组。数组可以混用裸 `IUI` 与 `{ node, interaction? }`。返回 `undefined` 或 `null` 保留 `defaultView`；返回空数组 `[]` 表示只绘制几何参考、不显示任何节点。所有顶层节点以及包装组仍会设为 `hittable: false`，画布不会把指针事件交给 Leafer 的默认交互系统。
- **节点所有权与重绘**：每次回调都应创建新节点，或直接返回本次的 `defaultView`；不要把同一个 Leafer 节点实例缓存后反复返回或跨实体复用。回调会在构造、`render()`、增删改实体、样式或选择状态变化等需要重建实体显示时再次调用。隐藏实体和隐藏图层不调用渲染器；克隆画布会保留渲染器函数。
- **样式**：`style` 已经合并默认样式、实体样式、CAD 颜色、状态样式和 `autoInvertColor`。例如选中实体时，渲染器会收到 `stateStyles.selected` / `selectedStyle` 覆盖后的颜色与线宽，可据此重绘标签或装饰。
- **交互与几何**：裸 `IUI` 仍是纯显示节点，不登记自定义命中区域；CAD 几何的拾取、填充拾取、框选和 `fitToView()` 规则不变。只有 `{ node, interaction }` 中显式提供了 `interaction`（包括空对象 `{}`）的节点，才会把该 `node`（及其子节点）实际可被 Leafer 命中的路径/字形登记为自定义命中目标。命中按实际绘制区域而不是整个包围盒扩大；透明间隙不会被视为命中了该节点。即使渲染器返回 `[]`，实体仍按原 CAD 几何可被选中；需要让自定义闭合形状在内部可拾取时，请设置实际生效的 `style.fill`（或状态样式填充）。
- **自定义命中与能力**：自定义部件使用与画布、实体相同的 `CadInteractionOptions`。`{ node, interaction: {} }` 或 `{ node, interaction: true }` 会登记命中并按省略字段启用各项能力；`{ node, interaction: false }` 也登记为命中阻挡层，但该部件不会悬停、点击或拖动，也不会穿透到下层实体。部件的布尔开关优先于所属实体的配置，数字阈值优先于实体，再回退到画布；画布的布尔开关仍是最高优先级主开关。夹点编辑的拖动能力也按这一规则求值：夹点由 CAD 几何决定，若自定义部件的实际命中区域覆盖夹点位置，该部件的 `drag` 配置即可启用或禁用这个夹点（例如实体 `drag: false`、覆盖夹点的文字部件 `drag: true`）。在普通实体主体上按住拖动不会移动实体；实体级 `drag` 开关控制其夹点是否可拖动。自定义部件也不会将任意屏幕位置变成夹点。已有选择、框选和坐标换算规则不变；编组或块实例的平移夹点仍要求每个成员都允许拖动。
- **运行时切换与校验**：`canvas.getEntityRenderer()` 返回当前函数（未设置时为 `undefined`）；`canvas.setEntityRenderer(renderer)` 替换并立即重绘，`canvas.setEntityRenderer(undefined)` 恢复全部内置视图。传入非函数会抛 `TypeError`；回调抛出错误，或返回非 Leafer UI 节点、格式错误的 `interaction`/未知配置项时也会抛 `TypeError`，并保留上一个完成渲染的场景（在 `setEntityRenderer()` 中还会保留原渲染器与命中区域）。构造阶段的回调错误会清理已创建的宿主 DOM 后再抛出。
- **持久化**：渲染器是运行时配置，不写入 `exportDocument()` / `exportToJson()`；实体名称等业务数据仍应放在 `properties` 中，这样导入导出后配合重新传入的 `entityRenderer` 即可恢复显示。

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
    {
      name: 'WALLS',
      color: 2,
      properties: { discipline: 'structural' },
    },
    { name: 'CENTER', color: '#64748b', locked: true },
  ],
  entities: [
    { type: 'line', start: [0, 0], end: [500, 0], layer: 'WALLS' },
    { type: 'line', start: [0, 0], end: [0, 260], layer: 'CENTER' },
  ],
})

canvas.getLayer('WALLS')?.color // 2
canvas.getLayer('WALLS')?.properties.discipline // 'structural'
canvas.updateLayer('WALLS', { properties: { discipline: 'architecture' } })
canvas.updateLayer('WALLS', { visible: false }) // 隐藏图层
canvas.updateLayer('CENTER', { locked: false }) // 解除锁定
canvas.addLayer({ name: 'DIM', color: { r: 255, g: 128, b: 0 } })
canvas.removeLayer('DIM') // 仅在没有任何实体或块定义引用时允许
canvas.renameLayer('WALLS', 'WALLS-STR') // 也可用 updateLayer('CENTER', { name: 'AXIS' })
```

- `CadLayerData` 为 `{ id?, name, properties?, color?, visible?, locked? }`；省略 `id` 时自动生成 UUID v4，显式 `id` 可为任意非空字符串并原样保留。`CadLayer` 实例的 `name`、`properties`、`color`、`visible`、`locked` 都是只读字段，`id` 可通过 `resetIds()` 替换。`properties` 是缺省为 `{}` 的独立 JSON 对象；构造、克隆、`toObject()`、查询和导出都会深拷贝并校验，非法值抛 `TypeError`，空对象在 `toObject()` / JSON 输出中省略。`clone(update?, { resetId? }?)` 默认保留 `id`，传 `{ resetId: true }` 可为副本生成新 UUID；`update` 可包含 `name`（自动 trim，空名称抛 `RangeError`）；`toObject()` 返回包含 `id` 的校验后独立副本。
- **`getLayers()` / `getLayer(name)` / `addLayer(layer)` / `updateLayer(name, update)` / `renameLayer(name, newName)` / `removeLayer(name)`**：查询、添加、原子更新、重命名或删除图层。`updateLayer` 可局部更新 `name`、`properties`、`color`、`visible`、`locked`；`properties` 按整体替换（传 `{}` 可清空，省略则保持不变），不会影响图层内置字段；未知图层、重名图层、删除仍被实体或任何块定义引用的图层都会抛 `RangeError`。重命名（`renameLayer()` 或 `updateLayer()` 的 `name` 字段）会保留图层及其定义顺序，并同步迁移已绘制实体的 `layer`、块定义中的成员图层、块实例引用及剪贴板快照；`'0'` 层不能重命名或删除。新名称为非字符串抛 `TypeError`，空白名称抛 `RangeError`。
- **隐藏层**（`visible: false`）：图层中的实体不绘制、不参与命中、框选或 `fitToView()`。**锁定层**（`locked: true`）：实体照常绘制，但不能被悬停、点击、框选或拖动。更新图层后，位于隐藏或锁定层的实体立即退出选择与悬停（如有变化会触发 `selectionChange`）；重新显示或解锁不会自动恢复选择。
- **图层颜色**必须是具体颜色：ACI `1..255`、`#rgb`/`#rrggbb` 字符串或 `{ r, g, b }` 对象；不能是 ByLayer/ByBlock。省略时默认 ACI 7。图层颜色变化会重建渲染；若实体自身的 `style.stroke` 或状态样式显式指定了描边色，仍然优先使用显式描边。
- **实体 CAD 颜色** `color` 可接受 ACI `0..256` 或任意上述颜色输入（数字 `0` 为 ByBlock，`256` 为 ByLayer）。省略 `color` 表示只沿用样式链，不启用 CAD 颜色；设置后，若实体没有显式 `style.stroke`，解析出的 CAD 颜色会覆盖画布 `defaultStyle.stroke`，之后仍按状态样式顺序叠加。
- **解析规则**：普通 ACI 或 RGB 直接生效；ByLayer（`256`/`'ByLayer'`）解析为实体自己所在图层的颜色；ByBlock（`0`/`'ByBlock'`）解析为所属块实例的引用色。非块实体或在块外使用 ByBlock 时回退到 ACI 7（白色）。
- **背景自适应翻转**：构造选项 `autoInvertColor` 默认为 `false`（关闭）；设为 `true` 可启用，也可传入 `CadAutoInvertColorOptions` 详细配置。每个实体最终生效的 `stroke` 和 `fill`（包括状态样式以及标注的各子组件）会与参考颜色比较 WCAG 对比度；低于阈值时自动翻转：先取 RGB 补色（`#ffffff` ↔ `#000000`），若补色对比度仍不足则选择与参考颜色对比度更高的黑或白。`referenceColor` 可指定其他不透明 CSS 颜色作为参考（省略时使用画布 `background`）；`threshold` 是大于等于 1 的有限数（默认 `CAD_COLOR_CONTRAST_THRESHOLD`，即 1.2）。对象的空字段分别回退到上述默认值，传入非法参考颜色或阈值会抛出 `TypeError`。无法解析的 CSS 颜色、`none`、`transparent` 和带透明度的实体颜色保持原样。该配置在 `clone()` 中保留，并可通过 `getAutoInvertColor()` / `setAutoInvertColor(value)` 读写和重新渲染。
- **颜色工具与类型**：`CadColor` 是规范化后的 ACI 数字或冻结的 `{ r, g, b }`；`CadColorInput` 额外接受 `#rgb`/`#rrggbb`、`'ByLayer'`/`'ByBlock'` 字符串（大小写不敏感）。`parseCadColor`、`parseLayerColor` 会校验并规范化；`resolveCadColor(color, { layerColor, blockColor })` 解析继承色；`serializeCadColor` 将任意颜色输入转换为导出格式（ACI 索引数字或小写 `#rrggbb`，返回类型为 `CadSerializedColor`）；`CAD_ACI_RGB`、`aciToRgb`、`rgbToAci`、`rgbToHex` 和常量 `CAD_COLOR_BY_BLOCK`、`CAD_COLOR_BY_LAYER`、`CAD_DEFAULT_ACI_COLOR` 可用于外部转换。`rgbToAci` 使用欧氏 RGB 距离匹配最近的调色板项，重复 RGB 返回最小 ACI 索引。CSS 颜色解析（`parseCssColor`）、WCAG 对比度（`getColorContrast`）、RGB 补色（`invertRgbColor`）以及背景自适应调整均基于 [`color`](https://www.npmjs.com/package/color) 库；ACI 调色板与 ByLayer/ByBlock 继承属于 CAD 专用逻辑，仍在本地处理。

## 内置工作台：菜单栏、工具栏、实体详情与状态栏

`ui: true` 启用包内置的工作台。界面使用 [Web Awesome](https://webawesome.com/) 组件，主题由库在工作台范围内加载，不需要 React 或额外导入样式。省略 `ui` 或设为 `false` 时，维持纯画布行为。顶部菜单、工具栏、右侧属性栏与底部状态栏使用 [Leafer HTML 元素](https://github.com/leaferjs/ai-docs/blob/cd9ef87bf0e0a1b2abfc66799ea919c9ee964dc7/plugin/in/html/HTML.md) 挂载在独立的屏幕坐标层，不随图纸缩放或移动，不会出现在图片或文档导出里。

工具栏位于菜单栏下方，默认显示，可在「查看 → 工具栏」切换，包含「绘图」「修改」「注释」三个分组。视图与绘图辅助命令仍可从菜单栏或状态栏使用。「修改」分组提供移动、复制、旋转、镜像、修剪和延伸。编辑菜单中的剪贴板复制与粘贴保持独立。

移动和复制先选对象，再指定基点和目标点；复制可以连续放置，按 `Enter` 结束。旋转以指定基点为中心，可取方向点或输入角度；镜像取轴上两点，再决定是否保留源对象。修剪和延伸先选边界并按 `Enter`（未选则采用所有可见边界），再点击对象要修改的一侧。支持直线、折线和圆弧作为目标，并支持修剪闭合多段线和圆；块内实体不能单独修剪或延伸。按 `Esc` 退出当前命令，已完成的连续操作会保留。

点击绘图或注释工具后，按画布上的提示取点。多段线可连续取点，选取至少两个顶点后按 `Enter` 或「完成」。文字先输入内容再指定插入点，引线依次指定箭头、折点与终点（保存为带箭头线段的多段线）。

「标注」下拉菜单支持线性、对齐（默认）和角度标注。线性和对齐标注依次指定两个测量点与尺寸线位置；线性标注根据尺寸线位置自动选方向，放在测量点上方或下方时测量水平距离，放在左侧或右侧时测量垂直距离。若两个测量点本身水平或垂直排列，则直接沿该方向标注。角度标注依次指定顶点、两条边上各一点，再指定标注圆弧位置。

命令面板会随当前步骤显示可输入的参数，并自动聚焦第一个输入框。取点时可单击画布，也可输入图纸绝对坐标 `X`、`Y` 后按 `Enter` 确认；移动和复制也可用距离，旋转角度以度为单位。连续绘制多段线或复制时，留空参数再按 `Enter` 即可结束。

圆和圆弧的下拉箭头可切换构造方式。圆支持圆心＋半径、圆心＋直径、两点、三点、相切＋相切＋半径和三相切；相切工具可拾取直线、多段线线段、圆或圆弧，按其延长直线或完整圆计算。圆弧支持三点、起点／圆心／端点的不同组合，以及角度、弦长、切线方向、半径和连续构造。「连续」沿最近绘制的直线、开放多段线或圆弧的末端切线继续绘制。

取点时会显示实时预览，并支持对象捕捉；多段线绘制中也可捕捉已落点的线段。直线、多段线、引线及非角度标注的测量边支持正交约束。新绘制的闭合图形默认只有轮廓，不改变已有实体的填充。完成后会选中新实体，按 `Esc` 或「取消」则退出且不添加实体。

```ts
import { CadCanvas, CAD_WORKBENCH_MENU_IDS } from '@lucilor/cad-canvas'

const canvas = new CadCanvas(host, {
  ui: {
    locale: 'zh-CN',
    commonColors: [7, 1, '#2f80ed', { r: 18, g: 160, b: 115 }],
    modules: {
      menu: { enabled: true },
      toolbar: { enabled: true, visible: true },
      inspector: { enabled: true, visible: false },
      statusBar: { enabled: true, visible: true },
    },
    menus: [{
      id: 'project',
      label: ({ locale }) => locale === 'zh-CN' ? '项目' : 'Project',
      items: [{
        id: 'project.clear-selection',
        label: ({ locale }) => locale === 'zh-CN' ? '取消选择' : 'Clear selection',
        disabled: ({ selectedIds }) => selectedIds.length === 0,
        action: ({ canvas }) => { canvas.setSelectedIds([]) },
      }],
    }],
    menuOverrides: {
      [CAD_WORKBENCH_MENU_IDS.fit]: {
        label: ({ locale }) => locale === 'zh-CN' ? '适应图纸（留边 64 px）' : 'Fit drawing (64 px margin)',
        action: ({ canvas }) => { canvas.fitToView(64) },
      },
      [CAD_WORKBENCH_MENU_IDS.exportPng]: false,
    },
    inspectorFields: [{
      id: 'project.note',
      render({ entity, editable, update, locale }) {
        const label = document.createElement('label')
        label.textContent = locale === 'zh-CN' ? '备注 ' : 'Note '
        const input = document.createElement('input')
        const note = entity.properties.note
        input.value = typeof note === 'string' ? note : ''
        input.disabled = !editable
        input.addEventListener('change', () => {
          update((data) => ({ ...data, properties: { ...data.properties, note: input.value } }))
        })
        label.append(input)
        return label
      },
    }],
  },
})

canvas.workbench?.setModuleVisible('inspector', false)
canvas.workbench?.setLocale('en')
```

- 内置分组 ID 为 `file`、`edit`、`view`、`drafting`。用相同分组 ID 追加操作，或创建新分组。`items` 支持动作、`{ type: 'separator' }` 分隔线和 `{ type: 'submenu', id, label, items }` 级联子菜单，例如「查看 → 缩放」。动作和子菜单可用 `icon` 指定内置图标。`CAD_WORKBENCH_MENU_IDS` 包含内置条目 ID；`menuOverrides` 可以更换标签、启用条件或动作回调，也可设为 `false` 隐藏条目。覆盖只作用于顶部菜单，不会改写同类操作的快捷键或右键菜单。
- 属性栏包含「图纸属性」「实体属性」「图层属性」三个标签页，首次默认打开图纸属性，之后恢复上次打开的标签页。表单分组默认展开；点击标题可独立折叠或展开，也可使用当前标签页上方的「全部展开」和「全部折叠」图标。这两种操作的状态都会保存，刷新后恢复。图纸页显示只读的画布 ID 和可见图形包围盒宽 × 高，以及可编辑的名字（存入 `document.properties.name`）。图层页可编辑名称、颜色、可见性和锁定状态；图层 ID 和默认图层 `0` 的名称只读。单选实体时会定位到它所在的图层。
- 属性栏默认停靠在右侧。点击标题栏的 `⇤` 或 `⇥` 可停靠在左侧或右侧；拖动标题可使面板浮动，拖动右下角可调整宽高。手柄支持方向键（按住 `Shift` 可加大步长），点击手柄也可打开方向按钮。停靠侧会随画布设置保存；可用 `canvas.workbench?.dockInspector('left')` 编程切换，或用 `resetInspectorLayout()` 恢复默认的右侧停靠。
- 内置文本字段按 Enter 或失去焦点时保存；下拉选择和复选框在值改变时保存。不再根据图纸或图层的自定义数据自动生成字段，也不再显示图层 JSON 编辑框；自定义数据仍保留在 CAD 文档中。
- 点击实体或图层的颜色字段可打开选择器，按「常用颜色」「索引颜色（ACI 1–255）」「真彩颜色（RGB）」选择，再点「应用」保存。实体还可选择「默认」「随图层」「随块」。`ui.commonColors` 可替换常用色板，接受 ACI 编号、`#RGB` / `#RRGGBB` 或 `{ r, g, b }`；传 `[]` 可清空常用色板，不影响另外两种模式。相同外观的 ACI 和 RGB 会保留各自的数据类型。
- 实体属性页在单选时直接显示属性；多选时在顶部显示选中数量，按选择顺序列出默认折叠的实体。可同时展开多个实体，并分别编辑。自定义 `render` 返回原生 HTML 元素，或返回 `null` 不显示。`update` 基于当前实体快照写回，并检查对应实体是否仍被选中。扩展状态不属于 CAD 数据时，可调用 `canvas.workbench?.refreshInspector()` 刷新表单。
- 底部状态栏依次显示指针 CAD 坐标、单选/多选开关、可见图纸大小、适应视图与缩放控件。图纸大小是与 `fitToView()` 一致的可见实体几何包围盒宽 × 高，以图纸单位而非屏幕像素表示；无可见实体时显示占位符。
- `ui.modules` 为 `menu`、`inspector`、`statusBar` 分别设置 `enabled`（是否启用）和 `visible`（初始是否显示），两者默认均为 `true`。旧的布尔写法只设置初始显示状态，`false` 等同于 `{ visible: false }`。已启用的属性栏和底部状态栏可在「查看」菜单中勾选或取消；`enabled: false` 的模块不挂载，也不提供对应选项。
- `isModuleEnabled()` 查询模块是否启用，`isModuleVisible()` 查询当前是否显示。`setModuleVisible(module, visible)` 只改变已启用模块的显示状态；实际变化时触发 `ui.onModuleVisibilityChange(module, visible)`。模块显示状态默认按下文的画布设置保存。工作台随 `canvas.destroy()` 一同销毁。
- `ui.locale` 支持 `en`（包的默认值）和 `zh-CN`（简体中文）。可通过 `canvas.workbench?.getLocale()` 读取，或用 `setLocale()` 即时切换，不必重建画布。切换会重新渲染详情表单，请先提交需要保留的修改。自定义菜单标签和详情表单可从回调参数中读取 `locale`；图层名、实体文本等图纸数据不会被翻译。演示页默认使用简体中文，可在「界面设置 → 语言」中切换，并记住所选语言。

### 获取模块元素与添加属性表单

`getModuleElement(module)` 返回 `menu`、`inspector` 或 `statusBar` 的根元素。已启用但隐藏的模块仍可获取；未启用或已销毁时返回 `undefined`。

用 `addInspectorForm(tab, form)` 代替 `ui.documentInspectorFields`。`tab` 可选 `document`、`entity` 或 `layer`，`form` 是调用方创建的 `HTMLElement`（可为 `<form>` 或其他表单容器）。它会挂在内置字段下方，切换标签、切换语言或刷新内置属性时不会重建。调用方负责标签翻译、事件和数据保存。返回的函数可移除表单；属性栏未启用或已销毁时返回 `undefined`。

可传入第三个参数 `{ title: '审核' }`，将表单放在默认展开的折叠分组中。默认按标签页和标题恢复状态；标题会翻译、改名或同页有同名分组时，可为每个分组提供稳定且在标签页内唯一的 `sectionId`，例如 `{ title: '审核', sectionId: 'approval' }`。不传标题或标题为空白时直接挂载表单，不参与批量展开或折叠。

```ts
const canvas = new CadCanvas(host, { ui: true })
const menu = canvas.workbench?.getModuleElement('menu')

const form = document.createElement('form')
form.setAttribute('aria-label', '图纸审核')
form.addEventListener('submit', (event) => event.preventDefault())
const label = document.createElement('label')
const input = document.createElement('input')
input.type = 'checkbox'
input.name = 'approved'
input.checked = canvas.getDocumentProperties().approved === true
input.addEventListener('change', () => {
  canvas.setDocumentProperties({
    ...canvas.getDocumentProperties(),
    approved: input.checked,
  })
})
label.append(input, '已审核')
form.append(label)
const removeApprovalForm = canvas.workbench?.addInspectorForm('document', form)
// 不再需要时调用 removeApprovalForm?.()
```

### 工作台配色

用 `ui.theme` 指定初始配色。`colorScheme` 可选 `dark`（默认）或 `light`，`colors` 中只需填写要覆盖的颜色，其余使用所选方案的默认值。

菜单栏、下拉菜单、属性栏和底部状态栏默认共用 `colors.background` 和 `colors.highlight`。模块单独指定的颜色优先：例如设置 `background: '#1e3a8a'` 和 `inspectorBackground: '#172554'`，只有属性栏使用 `#172554`，其余模块使用 `#1e3a8a`。高亮可通过 `menuHighlight`、`inspectorHighlight` 和 `statusBarHighlight` 单独覆盖。表单输入框和错误提示仍可独立配色。

```ts
const canvas = new CadCanvas(host, {
  ui: {
    theme: {
      colorScheme: 'light',
      colors: {
        accent: '#6d28d9',
        menuBarBackground: '#ede9fe',
        inspectorBackground: '#faf8ff',
        statusBarBackground: '#ede9fe',
      },
    },
  },
})

canvas.workbench?.setTheme({ colorScheme: 'dark', colors: { accent: '#c4b5fd' } })
canvas.workbench?.setTheme() // 恢复默认配色
```

`CadWorkbenchColors` 支持菜单、属性栏、状态栏、表单、提示消息及文字、边框、强调色等颜色项。`getTheme()` 返回当前配置的副本；`setTheme()` 替换整套配置，不重建画布，也不改变图纸背景、实体颜色或导出内容。演示页的「界面设置」可切换深浅色、调整强调色，并记住选择。

### 画布设置持久化

画布默认把修改过的设置保存到宿主窗口的 `localStorage`：背景、颜色反转、默认和交互状态样式、线宽、交互开关、选择模式、绘图辅助，以及内置工作台的模块显示状态、语言、配色、属性栏位置与尺寸、上次打开的属性标签页和分组折叠状态。重建画布时，已保存的字段优先于构造选项；未保存的字段仍使用构造选项。`resetSettings()` 会恢复分组的默认状态（表单分组展开，多选实体条目折叠）。图纸内容、当前选中的实体和视口不属于这些设置。浏览器存储不可用或读取到无效数据时，画布仍可使用。

`canvas.resetSettings()` 恢复构造时配置的默认偏好，并清除该画布保存的偏好值。内置「查看 → 恢复默认设置」调用此方法，菜单条目 ID 为 `CAD_WORKBENCH_MENU_IDS.resetSettings`。

默认存储键依次使用构造时显式传入的画布 `id`、宿主元素的 `id`，两者都没有时使用共享键。页面中有多个画布且需要分别保存时，为它们设置不同的 `persistence.key`（或者不同的画布或宿主 `id`）。传 `persistence: false` 可关闭读写；`clone()` 不读取或写入设置存储。

```ts
import { CadCanvas, type CadCanvasSettings } from '@lucilor/cad-canvas'

const preferences = new Map<string, CadCanvasSettings>()
const canvas = new CadCanvas(host, {
  ui: true,
  persistence: {
    key: 'my-editor:canvas',
    storage: {
      load: (key) => preferences.get(key),
      save: (key, settings) => { preferences.set(key, settings) },
    },
  },
})
```

`storage` 是可选的同步适配器：`load(key)` 返回已解析的设置（没有时返回 `undefined` 或 `null`），`save(key, settings)` 接收可序列化的独立快照。只指定 `key` 时仍使用 `localStorage`。适配器的读写异常不会中断画布操作。

## API

```ts
new CadCanvas(container: HTMLElement, options?: CadCanvasOptions)

interface CadCanvasOptions {
  ui?: boolean | CadWorkbenchOptions // 可选内置工作台，默认关闭
  persistence?: false | CadCanvasPersistenceOptions // 默认使用 localStorage
  id?: string // 画布 id；任意非空字符串，省略时自动生成 UUID
  documentProperties?: CadDocumentProperties // 自定义文档属性，与内置字段隔离
  entities?: readonly CadEntityInput[]
  layers?: readonly CadLayerData[] // 初始图层表；'0' 层会自动补齐
  blocks?: readonly CadBlockDefinition[] // 初始块定义（几何为块内局部坐标）
  groups?: readonly CadGroupInput[] // 初始编组
  blockInstances?: readonly CadBlockInstanceInput[] // 初始插入的块实例
  background?: string // CSS 颜色，默认 '#ffffff'
  autoInvertColor?: boolean | CadAutoInvertColorOptions // 颜色过近时自动翻转，默认 false
  defaultStyle?: Partial<CadStyle>
  viewport?: Partial<CadViewport>
  stateStyles?: CadStateStyles
  entityRenderer?: CadEntityRenderer // 自定义每个实体的 Leafer UI 显示
  interaction?: boolean | CadInteractionOptions
  selectionMode?: CadSelectionMode // 'single'（默认）或 'multiple'
  on?: CadCanvasEventHandlers
  contextMenuButtons?: readonly CadContextMenuButton[] // 追加在内置菜单之后的自定义按钮
  actions?: readonly CadActionConfig[] // 动作配置；可选快捷键与右键菜单项
}

interface CadAutoInvertColorOptions {
  referenceColor?: string // 对比参考色，默认使用画布 background
  threshold?: number // WCAG 对比度阈值（>= 1），默认 1.2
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

type CadImageType = 'image/png' | 'image/jpeg' | 'image/webp'
type CadSelectionMode = 'single' | 'multiple'

interface CadImageExportOptions {
  pixelRatio?: number // 每个 CSS 像素对应的输出像素，默认 1
  background?: string | null // 不透明 CSS 颜色；null 表示透明；默认沿用画布背景
}

interface CadImageEncodeOptions extends CadImageExportOptions {
  type?: CadImageType // 默认 'image/png'
  quality?: number // JPEG/WebP 质量，0..1，默认使用浏览器默认值
}
```

- **默认视口**：省略 `viewport` 时，构造完成后会自动调用 `fitToView(32)`。
- **显式视口**：传入 `viewport` 时，缺少的字段回退到 `center: [0, 0]`、`zoom: 1`，不会自动适应。`zoom` 必须是大于 0 的有限数，超出范围时会被限制到 `[0.01, 256]`。
- **`render(entities)`**：接受类实例、纯数据或二者混合的数组，校验并深拷贝后整体替换实体，保留当前视口与图层表。实体引用未知图层等校验失败时抛错，原有内容保持不变。
- **`id` / `resetIds()`**：每个画布有稳定 id（省略时自动生成 UUID）；`canvas.resetIds()` 一次更换画布自身、全部图层、全部活动实体、全部块定义内实体的 id，并同步块成员引用、选择、悬停和拖动状态。组 id、块定义名、块实例 id、图层名、文档/图层/实体属性和监听器保持不变；若原先有选择，会发出一次从旧 id 集合到新 id 集合的 `selectionChange`。`clone(container, { resetId: true })` 对新画布应用同样的整套重标识，默认则保留所有 id、属性和组织关系。
- **`getDocumentProperties()` / `setDocumentProperties(properties)`**：读取或替换文档级自定义 JSON 对象；读写都深拷贝。成功设置后派发 `documentChange`（`reason: 'properties'`）。`properties` 只接受有限数字、字符串、布尔、`null`、普通对象和数组，拒绝函数、`undefined`、`NaN`/`Infinity`、`BigInt`、循环引用和非普通对象。
- **`exportDocument()` / `exportToJson()`**：返回完整文档的独立快照或缩进 JSON 文本，包含 `canvasId`、`properties`、完整图层表、块定义、块实例引用、全部实体（含隐藏层实体），以及图层和实体的 `properties`。快照可自由修改，不会影响画布。所有内置 CAD `color` 字段（图层、块实例、活动实体及块定义内的局部实体）在导出时统一为小写六位 `#rrggbb` 字符串（如 `#000000`）或 ACI 索引数字（`0..256`，`'ByLayer'` 转为 `256`）；内部颜色对象、三元短写、大写十六进制和颜色关键字不会出现在导出结果中。`style`/`*Style` 中的 CSS 描边与填充字符串不在此转换范围内。
- **`importDocument(document, { resetId? })` / `importJson(text, { resetId? })`**：校验格式和版本后原子替换文档，拒绝旧式裸实体数组和悬空引用。除标注实体、命名样式和 `dimOverride` 中会忽略不支持的额外字段外，其他位置的未知字段仍会被拒绝。省略的可选 `canvasId`、图层 `id`、块局部实体 `id` 和实体 `id` 会各生成一次 UUID；显式传入的任意非空字符串 id（包括 `canvasId`、图层和实体）会原样保留。默认沿用文件中的 `canvasId`；`resetId: true` 会在安装前为整份文档换新身份并重映射成员引用。背景、默认样式、状态样式、交互设置、监听器和宿主元素保持不变；旧选择、悬停和手势被清除，按现约取消进行中的拖动，若此前有选择则触发一次 `selectionChange`，成功后调用 `fitToView()` 重新适配（空图或全隐藏时保留原视口）。输入解析或校验失败时，连画布 id、视口和选择状态在内的现有文档都不会改变。导入 `JSON` 文本允许 UTF-8 BOM。
- **`getEntities()`**：返回当前实体类实例的深拷贝（含 `layer`、`color`），可继续调用变形方法；不会返回画布内部的实时引用。
- **`getEntity(id)` / `addEntity(entity)` / `addEntities(entities)`**：查询单个实体（不存在返回 `undefined`），或追加一个/一批已校验的实体。入参可为实体实例或纯数据，返回值是新增实体的独立副本；查询结果修改后需通过 `updateEntity()` 写回。新增会校验唯一 id、已知图层及编组/块元数据，整批校验失败时不会改动画布。详见“实体增删改查与剪贴板”。
- **`updateEntity(id, entity)` / `removeEntity(id)` / `removeEntities(ids)`**：按 id 原地替换完整实体数据（保留 id、列表位置与组织归属），或删除一个/一批实体。`removeEntity` 返回是否删除成功，`removeEntities` 返回实际删除的 id；批量删除中不存在的 id 会被忽略。详见“实体增删改查与剪贴板”。
- **`copyEntities(ids, anchor?)` / `pasteEntities(point)` / `hasClipboard()` / `clearClipboard()`**：读写画布内部的实体剪贴板。复制会扩展到完整编组/块实例并记录平移锚点，粘贴在指定 CAD 点生成带新 id 的副本并选中它们；具体语义见“实体增删改查与剪贴板”。
- **`registerContextMenuButton(button, options?)` / `unregisterContextMenuButton(id)`**：注册或注销右键菜单中的自定义按钮（含多级子菜单）；`registerContextMenuButton` 返回只移除本次注册的幂等函数。实际注册或注销后派发 `contextMenuButtonsChange`。详见“右键菜单”。
- **`getContextMenuData(context)` / `invokeContextMenuAction(id, context)`**：读取完整可序列化右键菜单数据（含分隔线，不修改 DOM），或按 id 执行菜单中的启用动作并返回是否执行。`getContextMenuData` 的结果也包含动作配置产生的菜单项；`invokeContextMenuAction` 每次调用都按当前可见性、禁用条件和自定义按钮注册表重新求值。详见“右键菜单”。
- **`registerAction(config)` / `unregisterAction(id)` / `getActions()`**：注册、注销或查询动作配置；`registerAction` 返回只移除本次注册的幂等函数。`action` 是动作函数，`shortcut` 和 `contextMenu: true`（或右键菜单配置对象）分别开启快捷键和右键菜单项。实际注册或注销后派发 `actionsChange`。详见“动作配置与快捷键”。
- **内置动作与快捷键**：每个新画布会自动注册 `copy`、`paste`、`delete`、`group`、`select-all`、`clear-selection` 六个内置动作，分别对应 `Ctrl+C`、`Ctrl+V`、`Delete`、`G`、`Ctrl+A`、`Esc`。`getActions()` 会包含它们（以及自定义动作）；`unregisterAction('copy')` 等可解除内置快捷键，但不会移除右键菜单数据中的默认按钮，外部 UI 仍可通过 `invokeContextMenuAction` 执行它们。包同时导出 `CAD_BUILT_IN_ACTION_IDS`、`CAD_BUILT_IN_ACTION_SHORTCUTS` 与类型 `CadBuiltInActionId`，便于查询内置 id 和规范化的快捷键文本。
- **`getLayers()` / `getLayer(name)` / `addLayer(layer)` / `updateLayer(name, update)` / `renameLayer(name, newName)` / `removeLayer(name)`**：读取、维护或重命名图层；详见“CAD 图层与颜色”。
- **`setDefaultStyle(style)` / `getDefaultStyle()`**：替换或读取默认样式；设置后会重新渲染当前实体并派发 `styleChange`。
- **`setStateStyles(styles)` / `getStateStyles()`**：替换或读取画布级交互状态样式；入参与返回值都会防御性复制，设置成功后派发 `styleChange`。
- **`getEntityRenderer()` / `setEntityRenderer(renderer?)`**：读取当前自定义实体渲染器，或在运行时替换并立即重绘；传 `undefined` 恢复内置视图，非法入参或替换失败不会丢失原渲染器与场景。详见“自定义渲染”。
- **`getInteractionOptions()` / `setInteractionOptions(options)`**：读取当前完整的交互开关（包括 `pan`、`zoom` 视口导航开关），或运行时局部更新；更新会先取消正在进行的拖动/框选，并立即同步平移/缩放开关，完成后派发 `interactionChange`。
- **`getObjectSnapEnabled()` / `setObjectSnapEnabled(enabled)` / `getOrthoEnabled()` / `setOrthoEnabled(enabled)`**：读取或设置对象捕捉与正交模式，两个模式默认均为关闭，切换是手势间的持久状态且不写入文档。设置值必须是布尔值；实际变化时派发 `draftingChange`，并立即按新模式重新约束活动夹点拖动。`getOrthoEnabled()` 只反映 `F8` 的持久设置，不包含拖动时临时按住的 `Shift`。销毁后这些方法会抛错。
- **`getDraftingOptions()` / `setDraftingOptions({ objectSnapEnabled?, orthoEnabled? })`**：一次性读取或更新两个绘图辅助状态；`getDraftingOptions()` 返回 `{ objectSnapEnabled, orthoEnabled }` 快照，`setDraftingOptions()` 省略的字段保持当前值，实际变化时派发 `draftingChange`（`originalEvent: null`）。传入非对象抛 `TypeError`。
- **`findObjectSnaps(entities, point, tolerance)`**：纯函数形式的对象捕捉查询，返回按距离稳定排序的 `{ point, kind }[]`。`entities` 接受可见、静止的实体或实体数据；`tolerance` 是 CAD 单位、必须为非负有限数。它不知道选择或拖动单元，画布在夹点拖动时会自动过滤掉受影响单元、隐藏实体与隐藏图层。
- **`getSelectedIds()` / `setSelectedIds(ids)` / `clearSelection()`**：读取按选择顺序排列的 id，或编程设置/清空选择。选中任一成员时会自动扩展到整个编组或块实例；未知 id 抛 `RangeError`。编程设置和组织操作引起的选择变化也会触发 `selectionChange`，其 `originalEvent` 为 `null`。
- **`getSelectionMode()` / `setSelectionMode(mode)`**：读取或切换指针选择模式，默认 `'single'`。`'multiple'` 下普通单击和框选会把新命中的实体单元加入当前选择，`Shift`/`Ctrl`/`Cmd` 仍切换单元、`Alt` 仍从框选中减选；切换模式不会改写当前选择。构造选项 `selectionMode` 与 `setSelectionMode()` 只接受 `'single'` 和 `'multiple'`，其他值抛 `TypeError`；实际变化时派发 `selectionModeChange`，同值设置不派发。该模式默认作为画布设置保存，不写入文档，克隆时按当前值复制。
- **`on(type, listener)` / `once(type, listener)` / `off(type, listener?)` / `emit(type, payload?)`**：订阅、一次性订阅、移除监听器或派发自定义事件。`on()` / `once()` 返回幂等的取消订阅函数；`off(type)` 移除该类型的全部监听器，省略 `listener` 时不会报错。`destroy()` 之后不能再订阅或派发，也不能调用状态或绘制方法（`off()` 仍可安全调用）。详见“事件 API 与自定义事件”。
- **`getViewport()` / `setViewport(viewport)`**：读取实时视口（包含用户平移、缩放的结果），或跳转到指定视口。
- **`fitToView(padding = 32)`**：按可见实体的 CAD 包围盒等比适配，`padding` 为画布边缘的内边距（CSS 像素）；没有可见实体时保持当前视口不变。
- **`cadToScreen(point)`**：把 `[x, y]` 映射为相对画布左上角的 `{ x, y }` CSS 像素。
- **`screenToCad(point)`**：把 `{ x, y }` CSS 像素映射为 `[x, y]` CAD 坐标。
- **`toCanvas(options?)`**：同步将当前视口绘制到一张新的原生 `HTMLCanvasElement` 并返回，便于继续合成或自行调用浏览器编码接口。详见“图像导出”。
- **`toDataURL(options?)`**：同步返回当前视口的 `data:<MIME>;base64,<数据>` 图像字符串，默认 PNG。详见“图像导出”。
- **`toBase64(options?)`**：同步返回当前视口的纯 base64 数据（不含 `data:` 前缀），默认 PNG。详见“图像导出”。
- **`destroy()`**：幂等销毁 Leafer 实例、尺寸观察者和内部 DOM；首次销毁会先同步派发一次 `destroy`，随后清空事件监听器。销毁后再调用状态或绘制方法会抛错（`off()` 仍可安全调用）。

### 图像导出

三个方法都同步导出**当前视口**，不读取或修改文档，也不派发文档或交互事件；输出尺寸为画布当前 CSS 宽高乘以 `pixelRatio`，包含当前平移和缩放后的可见内容。每次调用生成独立结果，互不复用；已经返回的 canvas 或字符串不会因后续导出或 `destroy()` 失效，`destroy()` 之后则不能再发起导出。

```ts
const imageCanvas = canvas.toCanvas()
imageCanvas.width // 默认 1 倍像素，例如 800 × 600

imageCanvas.getContext('2d') // 可用于继续叠图或调用 imageCanvas.toBlob()

const dataUrl = canvas.toDataURL({
  type: 'image/jpeg',
  quality: 0.9,
  pixelRatio: 2,
  background: '#ffffff',
})
const rawBase64 = canvas.toBase64({ type: 'image/webp', background: null })
```

- **格式与尺寸**：`pixelRatio` 必须是有限且大于 `0` 的数字，默认 `1`。`type` 仅接受 `'image/png'`、`'image/jpeg'`、`'image/webp'`，默认 `'image/png'`；`quality` 必须是 `0` 到 `1` 的有限数字，只对 JPEG/WebP 有意义，省略时由浏览器决定，PNG 始终无损。格式或质量参数非法抛 `TypeError`。
- **背景**：省略 `background` 时沿用画布自身的背景配置；传入不透明 CSS 颜色（如 `'#ffffff'`、`'rgb(255, 255, 255)'`）可仅覆盖本次导出的背景；传 `null` 则导出透明背景，透明区域在 PNG/WebP 中保留，JPEG 不支持透明。空字符串、透明色、带 alpha 的颜色及无效颜色均抛 `TypeError`。
- **干净的绘图快照**：导出只包含绘图内容，不包含编组/块选中框、框选预览等编辑覆盖层，也不应用悬停、选中、拖动的临时状态样式或实体自身对应的临时状态样式；不会改变当前选择、悬停、手势、视口、实体或自定义渲染器。导出结束会恢复原有实时显示，包括自定义渲染器产生的节点。
- **返回值与失败**：`toDataURL()` 返回以对应 `type` 开头的完整 data URL；`toBase64()` 去掉该前缀，只返回可交给图片数据或字节解码的负载。`toCanvas()` 返回新原生 canvas。渲染器、底层导出或浏览器编码失败会向调用方抛错，并恢复导出前的实时渲染；浏览器不支持所请求的格式时也会抛错，不会返回另一种格式。渲染期间不可重入调用其他导出方法。

### 实体增删改查与剪贴板

查询和新增返回的都是独立副本；在副本上调用 `translate()`、`setColor()` 等方法不会改动画布，需通过 `updateEntity()` 写回。`addEntity`、`addEntities` 与 `pasteEntities` 把新实体追加到实体列表末尾，配合 `entitiesChange` 即可驱动自己的实体列表界面。

```ts
const line = canvas.addEntity({
  type: 'line',
  layer: '0',
  start: [0, 0],
  end: [100, 0],
})

const editable = canvas.getEntity(line.id)!
editable.translate(20, 0)
canvas.updateEntity(line.id, editable) // 原地替换，保留 id、列表位置和组织归属

const removedIds = canvas.removeEntities([line.id, 'not-exist']) // ['<line.id>']
```

**增删改查**

- **`getEntity(id)`**：返回该实体的独立类实例，可继续调用变形或读属性方法；id 不存在时返回 `undefined`。
- **`addEntity(entity)` / `addEntities(entities)`**：接受实体实例或纯数据，校验并深拷贝后追加到画布，返回新增实体的独立副本（数组入参按相同顺序返回数组）。新增会检查实体字段、唯一 id、图层是否存在，以及 `groupId` / `blockInstanceId` / `blockName` 的组合是否合法；一个编组不能被拆散到不同批次创建，批次中新建的编组至少要有两个可用成员。任何校验失败都是原子失败，不会部分追加。
- **`updateEntity(id, entity)`**：要求传入**完整**实体数据（实例或纯数据），不是局部补丁；几何、样式、图层、`properties` 等按传入值整体替换。`entity.id` 可省略，此时沿用 `id`；显式提供时必须与 `id` 相同。更新保留原列表位置，并且不能通过此方法迁移或拆分已编组的实体或块实例成员：`groupId`、`blockInstanceId`、`blockName` 必须与当前值一致或省略。校验或实体构造失败时，原实体保持不变。
- **`removeEntity(id)` / `removeEntities(ids)`**：删除单个或多个实体，返回是否删除成功或实际删除的 id（按实体列表顺序）；不存在的 id 会被忽略。删除后若编组只剩一个成员，该编组自动解除；若块实例有成员被删除，存活成员会脱离该实例，原先的 ByBlock 颜色会固化为解析后的具体颜色，避免外观突变。仍在进行的拖动/框选会先被取消，选择与悬停随删除同步更新。
- 成功的增删改查会触发 `entitiesChange`（`addedIds` / `updatedIds` / `removedIds`）；一次完成且未被取消的拖动会以 `updatedIds` 派发一次 `entitiesChange`，其 `originalEvent` 为结束拖动的指针事件。删除后选择发生变化时还会触发 `selectionChange`。`render()` 是另一个整体替换入口，不产生 `entitiesChange`，但会清理已不存在的选中状态。

**内部剪贴板**

- **`copyEntities(ids, anchor = [0, 0])`**：把实体快照写入当前画布的内部剪贴板，返回按实体列表顺序排列的被复制 id。传入编组或块实例的任一成员会扩展到整个单元；未知 id 会被忽略，若没有任何有效实体则返回 `[]` 且不覆盖已有剪贴板。`anchor` 是复制锚点（CAD 坐标），粘贴时会用它计算位移。
- **`pasteEntities(point)`**：在 CAD 点 `point` 粘贴快照，几何平移 `point - anchor`；实体、编组和块实例都会获得新 id（继续使用自动的 `group-N` / `block-N` 计数），原有编组/块归属、图层和块定义引用一并重建。粘贴结果追加到列表末尾并成为当前选择，返回新实体 id；剪贴板为空时返回 `[]`，不会只粘贴一部分。
- **`hasClipboard()` / `clearClipboard()`**：查询或清空内部剪贴板。这是画布自己的内存剪贴板，不读写系统剪贴板，不包含在 `exportDocument()` / `exportToJson()` 的 JSON 中；`resetIds()`、`importDocument()` / `importJson()` 和 `destroy()` 也会清空它。

右键菜单的“复制”使用右键命中点的 CAD 坐标作为锚点，“粘贴”使用当前右键位置作为落点，因此默认会以鼠标位置为准偏移；需要精确落位时直接调用 `copyEntities()` / `pasteEntities()`。

### JSON 文档与自定义属性

`properties` 是独立于 CAD 内置字段的数据层：文档的 `properties` 保存图纸级业务数据，图层和实体（包括块定义内的局部实体）的 `properties` 保存各自的业务数据；`properties` 的键名不会成为图层或实体的 CAD 字段。内置的 `id`、`layer`、`color`、`visible`、`style`、`type`、几何字段等仍由类库校验和序列化。文档、图层和实体的 `properties` 都只接受有限数字、字符串、布尔、`null`、普通对象和数组，并拒绝函数、`undefined`、`NaN`/`Infinity`、`BigInt`、循环引用和非普通对象。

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
  dimensionStyles?: CadDimensionStyleData[] // 缺省包含内置 Standard
  activeDimensionStyleId?: string // 缺省为 'standard'
  layers: CadLayerOutputData[] // 至少包含 '0' 层，name 和 id 均不能重复；可带独立 properties
  blocks: CadBlockDefinition[] // 块内实体使用局部坐标；新生成的 id 为 UUID
  blockInstances: CadDocumentBlockInstance[] // color 为 ACI 数字或小写 #rrggbb；entityIds 必须与实体的块归属一致
  entities: CadEntityData[] // 全部实体，包含隐藏实体
}
```

`normalizeCadDocument(input)`、`parseCadDocument(text)`、`serializeCadDocument(document)`、`CAD_DOCUMENT_FORMAT`、`CAD_DOCUMENT_VERSION`、`CadDocumentError` 以及 `CadDocument`、`CadDocumentBlockInstance`、`CadDocumentProperties`、`CadJsonValue` 等类型均从包入口导出。`normalizeCadDocument` 验证不可信对象、为缺失 id 生成 UUID，并将颜色规范化为导出格式；`serializeCadDocument` 输出固定字段顺序、两空格缩进、末尾换行的 UTF-8 JSON 文本。解析和校验仍接受原有颜色输入（ACI 数字、`#rgb`/`#rrggbb`、颜色关键字及 `{ r, g, b }` 对象），规范化后的文本只包含 ACI 索引或小写 `#rrggbb`。解析、类型、版本、属性和引用校验问题统一抛 `CadDocumentError`，其 `code` 为 `INVALID_JSON`、`UNSUPPORTED_FORMAT`、`UNSUPPORTED_VERSION` 或 `INVALID_DOCUMENT`，`path` 定位出错字段，可选 `cause` 保留底层错误。JSON 文件始终只作为数据，未知字段不会被收进 `properties`。导出格式不含视口、主题样式和交互配置，也不含画布的 DOM 或监听器；这些运行环境设置由目标画布保留。块实例和编组的组织标识不是实体 id，重置或导入迁移时保持原值。

视口交互说明：

- 滚轮以光标所在位置为锚点缩放，缩放后光标下的 CAD 坐标保持不变；`interaction.zoom: false` 可关闭滚轮缩放，`setInteractionOptions({ zoom: true })` 可重新开启。
- 按住鼠标中键拖拽可平移画布，平移不会改变缩放值；`interaction.pan: false` 可关闭中键平移，`setInteractionOptions({ pan: true })` 可重新开启。
- 容器尺寸变化时保留视口中心与当前缩放。如果希望尺寸变化后重新适配，请自行再次调用 `fitToView()`。

### 操作历史

每个画布在内存中保留最近 50 步图纸修改。实体增删改、完成的夹点拖动、粘贴、编组、块和标注样式操作、图纸导入，以及属性面板提交的实体、图纸和图层修改都可撤销。选择、视口、绘图辅助开关和画布偏好不是历史步骤。无实际变化、校验失败或取消的拖动不会新增历史；撤销后执行新的修改会丢弃重做分支。

通过工作台「编辑 → 撤销 / 重做」、键盘快捷键，或 `canvas.undo()` / `canvas.redo()` 执行。菜单按系统显示：macOS 使用 `Cmd+Z` 撤销、`Cmd+Shift+Z` 重做；Windows 和 Linux 使用 `Ctrl+Z` 撤销、`Ctrl+Shift+Z` 或 `Ctrl+Y` 重做。API 返回是否实际回放；`canUndo()` / `canRedo()` 查询可用性，`clearHistory()` 清空记录而不修改图纸。可编辑输入控件保留自身的撤销快捷键。

```ts
canvas.on('historyChange', ({ action, operation, canUndo, canRedo }) => {
  // action: 'commit' | 'undo' | 'redo' | 'clear'
  console.log(action, operation, { canUndo, canRedo })
})

canvas.runOperation('move-selection', () => {
  for (const id of canvas.getSelectedIds()) {
    const entity = canvas.getEntity(id)
    if (entity) canvas.updateEntity(id, entity.translate(10, 0))
  }
})
```

`runOperation()` 将同步修改合为一步，保留外层操作名；它不回滚回调内已执行的修改。普通提交仍发出对应的业务事件，撤销和重做根据实际变化发出实体、图层、块或标注样式事件，以及 `documentChange`（`reason` 为 `undo` / `redo`），最后发出 `historyChange`。`operation` 标识原始操作（例如 `updateEntity`、`drag`、`inspector.update`、`inspector.updateDocument` 或 `inspector.updateLayer`），清空历史时为 `null`。

### 交互与事件

交互默认启用，且与视口导航共存：按住鼠标中键拖拽始终优先用于平移画布，不会触发实体拖动或框选。`interaction: false` 会关闭全部交互开关（悬停、点击、双击、拖动、右键、框选、平移和缩放），但仍可编程设置选择、样式和视口。

```ts
interface CadInteractionOptions {
  hover?: boolean // 默认 true
  click?: boolean // 默认 true
  doubleClick?: boolean // 默认 true
  drag?: boolean // 默认 true
  contextMenu?: boolean // 默认 true
  boxSelect?: boolean // 在空白处拖拽框选，默认 true
  pan?: boolean // 按住鼠标中键拖拽平移，默认 true
  zoom?: boolean // 滚轮缩放，默认 true
  hitTolerance?: number // 轮廓额外命中容差，CSS 像素，默认 6
  dragThreshold?: number // 框选和触控/笔拖动阈值，也限制鼠标点选夹点时的移动距离；默认 4 CSS 像素
}
```

同一套 `CadInteractionOptions` 可用于画布、实体和显式登记的自定义部件。画布对象是局部更新配置，省略字段保持默认或当前值；实体和部件的对象也是局部覆盖。对 `hover`、`click`、`doubleClick`、`drag`、`contextMenu`、`boxSelect`、`pan`、`zoom` 这些布尔能力，部件显式值优先于实体显式值，再回退到 `true`，最终与画布主开关取“且”：画布关闭的能力不能被实体或部件重新开启。`hitTolerance`、`dragThreshold` 按“部件 → 实体 → 画布”回退。实体或部件上的 `false` 会关闭该目标的全部布尔能力；数值仍回退到上一级，因此整体关闭后再次启用某项能力时可沿用原来的阈值。拖动开始后锁定的能力、命中策略与阈值只影响本次手势，运行期修改从下一次手势开始生效；绘图辅助模式不同，`F3`、`F8` 和临时 `Shift` 可在拖动中改变轴约束与捕捉结果。

命中检测按实体列表的逆序查找最上层实体，只考虑 `visible !== false`、`interaction !== false`、所在图层可见且未锁定的实体。默认命中几何轮廓（线端与圆弧末端也计入容差），当实体的基础样式（`defaultStyle` + `style`）给出了可见 `fill` 时，闭合折线、闭合样条、圆和椭圆的内部也可以命中；样条轮廓会按当前容差自适应细分为折线后检测。容差会按当前缩放换算为 CAD 单位。标注的尺寸线/弧、尺寸界线、箭头轮廓和文字框分别参与命中与 crossing 框选，但整个标注始终作为一个选择单位。命中后，悬停、点击、拖动与框选都会通过 `groupId` / `blockInstanceId` 扩展到整个编组或块实例。命中列表最上面的实体或自定义部件若关闭了某项能力，该项能力不会继续穿透到下层实体；自定义部件未显式提供 `interaction` 时仍只是显示节点。

- **悬停**：指针进入实体时，命中实体及其编组/块实例成员一起应用悬停样式并触发 `hover`；切换到另一个实体或离开画布时，旧实体触发 `hoverEnd`。多个成员同时悬停时只触发一次事件，`affectedIds` 会包含全部成员。
- **单击**：先触发 `click`，未调用 `preventDefault()` 时执行默认选择：单选模式（默认）下普通单击只选中命中的实体单元（编组或块实例会整体选中）；多选模式（`selectionMode: 'multiple'`）下普通单击会把命中的实体单元加入当前选择，再次点击已选实体保持不变。两种模式下 `Shift`/`Ctrl`/`Cmd` + 单击都会切换整个单元的选中状态（全选则取消，否则加入），点击空白处清空选择；`selectionChange` 在状态实际变化后触发。
- **双击**：在实体上触发 `doubleClick`，不附带内置的复位行为；演示页用它把所选对象还原为初始几何，同时保留编组/块归属。
- **夹点编辑（拖动）**：先选中实体，再用鼠标单击蓝色/青色夹点开始移动，不必按住鼠标；移动到目标位置后再单击一次放置。鼠标选择夹点时，按下到松开的移动不能超过 `dragThreshold`；触控或笔仍使用按住移动、松开放置的方式。阈值取夹点处覆盖的自定义部件配置，否则取实体配置，最后回退到画布。在普通实体主体上按住拖动不会平移实体。可拖动的夹点会在 6 CSS 像素命中半径内选取最近的候选项；`drag: false`、隐藏图层或隐藏/锁定成员上的夹点不会出现。拖动沿用 `dragStart` / `drag` / `dragEnd` 事件与 `affectedIds`，`delta` 是相对夹点起点的累计 CAD 位移；`dragStart` 的 `preventDefault()` 可以取消。放置时触发 `dragEnd`，有位移时触发 `entitiesChange`；按 `Escape`、`pointercancel`、异常丢失指针捕获或窗口失焦会还原几何，并以 `canceled: true`、`delta: [0, 0]` 结束。
- **右键**：在实体上先触发 `contextMenu`，监听器 `preventDefault()` 可阻止后续菜单数据请求；否则发出 `contextMenuRequest`，其负载含完整菜单数据，外部界面据此自行渲染。在空白处右键不触发 `contextMenu`，直接发出 `contextMenuRequest`，`targetIds` 取当前选择。若 `items` 中没有非分隔线条目，画布不阻止浏览器原生菜单；只要存在可显示条目且监听器没有调用 `preventDefault()`，画布会阻止原生菜单。监听器也可主动调用 `event.preventDefault()` 以接管原生菜单。`button`/`buttons` 与修饰键状态会随事件提供，右键本身不改变当前选择。
- **框选**：在空白处按住主键并移动超过 `dragThreshold` 后激活。指针从左向右移动是 `window`（窗口）模式，用实线矩形选中被完全包围的实体；从右向左是 `crossing`（交叉）模式，用虚线矩形选中与矩形接触（相交或位于其内）的实体。单选模式下框选结果替换当前选择；多选模式下不带 `Alt` 的框选默认把匹配结果并入当前选择。`Shift`/`Ctrl`/`Cmd` 始终把匹配结果加入当前选择，`Alt` 从当前选择中移除匹配项（`Alt` 优先）；匹配结果会自动扩展到完整编组/块实例。松开后触发 `boxSelect`，其 `additive` 表示本次是否累加（修饰键或非 `Alt` 的多选框选），`selectionMode` 为当时的模式；`Escape`、`pointercancel`、丢失指针捕获或窗口失焦会取消框选并保持原选择，不触发 `boxSelect`。`interaction.boxSelect: false` 可关闭此功能。
- **各能力的独立性**：关闭 `hover` 只影响悬停样式和悬停事件，不关闭命中检测，实体仍可点击。关闭 `click` 会同时关闭默认选择（包括空白处清空选择），但拖动仍可单独启用。`doubleClick`、`contextMenu`、`drag`、`boxSelect` 分别控制对应事件或手势；关闭某目标的能力不会把输入转交给下层目标。`boxSelect` 在实体级控制该实体是否进入框选结果，在画布级控制是否允许从空白处开始框选；自定义部件不改变按 CAD 几何框选的规则。
- **平移与缩放**：`pan` 默认开启，按住鼠标中键拖拽平移画布；`zoom` 默认开启，滚轮以指针为锚点缩放。关闭后对应的指针或滚轮输入不再改变视口，可用 `setInteractionOptions()` 随时切换；`setViewport()`、`fitToView()` 等编程接口不受影响。

```ts
const options: CadInteractionOptions = {
  hitTolerance: 8,
  dragThreshold: 6,
  doubleClick: false,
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

以下是指针交互、选择和实体变更事件：

| 事件                    | 负载                        | 说明                                                                                                                          |
| ----------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `hover` / `hoverEnd`    | `CadEntityInteractionEvent` | 进入实体 / 离开实体；`hoverEnd` 的 `entity` 是离开的那个实体                                                                  |
| `click` / `doubleClick` | `CadEntityInteractionEvent` | 单击与双击；`click` 可用 `preventDefault()` 阻止默认选择                                                                      |
| `dragStart`             | `CadEntityInteractionEvent` | 鼠标点击夹点或触控/笔越过拖动阈值时触发；可用 `preventDefault()` 阻止拖动；`grip` 携带本次拖动的夹点 `{ kind, point, index? }` |
| `drag`                  | `CadEntityInteractionEvent` | 夹点拖动产生有效几何更新时触发，`entity` 为实时内部实例，`grip` 携带当前夹点                                                  |
| `dragEnd`               | `CadEntityInteractionEvent` | 正常结束或取消；用 `canceled` 区分；`grip` 携带本次拖动的夹点                                                                |
| `contextMenu`           | `CadEntityInteractionEvent` | 右键命中实体时触发（空白处右键不触发）；可用 `preventDefault()` 阻止后续 `contextMenuRequest`                                  |
| `contextMenuRequest`    | `CadContextMenuRequestEvent` | 请求右键菜单数据时触发；包含 `context`、带分隔线的 `items` 和可阻止浏览器原生菜单的 `preventDefault()`；界面完全由外部实现 |
| `boxSelect`             | `CadBoxSelectEvent`         | 框选完成；包含 `mode`、CAD 坐标 `bounds`、扩展后的 `entityIds`、`selectedIds`、`addedIds`、`removedIds`、是否累加 `additive`、当时的 `selectionMode`、修饰键与起止屏幕坐标 |
| `selectionChange`       | `CadSelectionChangeEvent`   | `{ selectedIds, addedIds, removedIds, originalEvent }`                                                                        |
| `selectionModeChange`   | `CadSelectionModeChangeEvent` | `setSelectionMode()` 实际切换单选/多选后；包含新的 `selectionMode` 与 `previousSelectionMode`。                               |
| `entitiesChange`        | `CadEntitiesChangeEvent`    | `{ addedIds, updatedIds, removedIds, originalEvent: PointerEvent                                                              | null }`；由增删改查、粘贴、编组/取消编组、分解和拖动结束触发 |

`CadEntityInteractionEvent` 除了 `type` 和 `entity`/`entityId`，还提供随单元扩展的 `affectedIds`、CAD 坐标 `point`、`startPoint`、累计位移 `delta`，相对画布左上角的 CSS 像素 `screenPoint`，鼠标 `button`/`buttons`、修饰键状态 `altKey`/`ctrlKey`/`metaKey`/`shiftKey`、`originalEvent` 与 `canceled`；夹点拖动事件还携带 `grip: { kind, point, index? }` 描述本次拖动的夹点。`entity` 是画布内部的实时类实例，调用其 `translate()` 等方法会修改画布内几何；如需给外部状态做快照，请使用 `getEntities()` 或复制 `event.delta`。调用正在进行中的 `render()` 会先取消活动拖动（触发 `canceled: true` 的 `dragEnd`），再整体替换实体，并保留仍存在的选中 id，移除已消失实体的选中与悬停状态。

#### 夹点编辑与绘图辅助

夹点只在实体已选中、渲染可见、可交互且相应拖动能力开启时绘制为视图覆盖层，不会进入 `toCanvas()` 等图像导出。普通线框主体不是拖动热区；必须先选中，再在主键拖动中操作夹点。标注文字夹点的拖动事件报告 `grip.kind: 'dimension-text'`。编组、块实例的选择会扩展到全部成员，但整个单元只有一个位于合并包围盒中心的整体平移夹点；任何成员不可拖时，不提供该夹点。

| 实体 | 可拖动夹点 | 几何效果 |
| ---- | ---------- | -------- |
| 独立直线 | `start`、`end` 端点夹点 + 中点平移夹点 | 端点夹点只改变该端坐标；中点夹点平移整个选择单元 |
| 折线 | 各顶点夹点 + 各边中点夹点 | 顶点夹点改该点坐标；边中点夹点同时平移该边两端顶点 |
| 样条 | 各插值节点夹点 + 包围盒中心平移夹点 | 节点夹点改该点坐标（重算曲线）；中心夹点平移整条样条 |
| 圆 | 圆心平移夹点 + 四象限点夹点 | 圆心夹点平移整圆；象限点夹点改变半径 |
| 圆弧 | 圆心平移夹点 + 起点/弧中点/终点夹点（整圆时为四象限点） | 圆心夹点平移整段弧；弧上三点夹点重算半径与角度（起点/终点改角并重算半径，弧中点只改半径） |
| 椭圆 | 中心平移夹点 + 四个局部轴端夹点 | 中心夹点平移整椭圆；轴端夹点沿局部轴改变 `radiusX` / `radiusY` |
| 多行文本 | 插入点平移夹点 + 宽度夹点 | 插入点夹点平移文本；宽度夹点改变换行宽度 |
| 标注 | 定义点夹点（线性/对齐为 `start`、`end`，角度为 `center`、`start`、`end`）+ 尺寸线偏移/弧半径夹点 + 文字中心夹点 | 定义点夹点改对应几何；偏移夹点改 `dimensionLinePoint`（线性/对齐），半径夹点改 `radius`（角度）；文字夹点只改 `textPosition` |
| 编组 / 块实例 | 合并包围盒中心的单个整体平移夹点 | 原子平移全部成员；任何成员不可拖时不提供 |

选中多行文本后，在「实体详情 → 几何 → 文字锚点」拖动或点击预览即可定位锚点；靠近四角、四边中点或中心时会自动吸附。也可直接输入 `0` 到 `1` 的 X、Y 坐标（左上为 `[0, 0]`，右下为 `[1, 1]`，数值输入不吸附）。操作只改变文字框相对插入点的位置，不改变插入点的 CAD 坐标或文字对齐。自定义位置保存为可选的 `anchor: [x, y]`；旧数据未指定 `anchor` 时仍使用 `align` 确定锚点。

拖动期间的 `delta` 是相对夹点起点的累计 CAD 位移；只有有效位移变化才更新几何。使用 `F3`、`F8` 或在拖动中按住/松开 `Shift` 后，画布会基于静止几何重新求值和约束当前夹点，因此即使指针不动也可能派发新的 `drag`。按 `Escape` 会还原本次全部成员的几何并派发 `canceled: true` 的 `dragEnd`；取消不会派发 `entitiesChange`。编组或块实例需要所有成员都可见、可交互且允许拖动；夹点处实际命中的自定义部件可以覆盖该夹点的 `drag` 策略，普通实体主体上的自定义部件不会产生新的夹点位置。

- **对象捕捉**：默认关闭；`setObjectSnapEnabled(true)` 或 `F3` 开启后，夹点会在 10 CSS 像素等价 CAD 容差内查找最近的静止特征点。支持 `endpoint`（线端、折线/样条端点、圆弧端点）、`midpoint`（线段、折线边、圆弧中点等）、`intersection`（可见线边与圆弧/圆之间的真实交点，不把相邻边共用的顶点当作独立交点）、`center`（圆心、圆弧/椭圆中心）、`quadrant`（圆/椭圆/圆弧的四象限点）、`insertion`（文本插入点）、`node`（样条节点、标注节点）。可见且未隐藏的实体才会提供捕捉点；正在拖动的整个单元被排除，所以不会吸附到自身或随本次拖动移动的同伴。`findObjectSnaps()` 是不会自动过滤这些状态的纯查询函数。
- **正交**：默认关闭；`setOrthoEnabled(true)` 或 `F8` 开启后，整体平移以起始夹点为基准约束位移方向；拉伸端点也把自由端点约束在穿过起始夹点的水平或垂直轴上，因此线段会保持水平或垂直而不是保持原斜率。未约束的端点相对起始夹点的 `|dx|`、`|dy|` 决定主轴，相等时选择水平轴。精确捕捉优先：开启捕捉且容差内有候选点时直接吸附到该点；没有合适候选才沿起始夹点的 CAD X/Y 主轴约束落点。
- **临时 `Shift`**：夹点手势进行时按住 `Shift` 会临时启用正交，松开后恢复为 `F8` 的持久设置——`F8` 已开启时松开仍保持正交；`getOrthoEnabled()` 和 `draftingChange` 只反映持久设置。指针按下时携带的 `Shift` 以及拖动中的按键/松开都会更新当前约束，无需移动指针。选择与框选中的修饰键语义不受影响。
- **键盘与 API**：`F3` / `F8` 由画布窗口级键盘处理，在夹点拖动中也可切换；正在输入法组合、事件已 `preventDefault()`、带 `Ctrl`/`Meta`/`Alt`、焦点位于输入框/文本域/下拉框/可编辑元素、按键自动重复或画布已销毁时不处理。实际切换会阻止 `F3`/`F8` 的默认行为并派发 `draftingChange`，其 `originalEvent` 为对应的 `KeyboardEvent`；`setObjectSnapEnabled()` / `setOrthoEnabled()` 用相同载荷但 `originalEvent: null`，同值设置不派发事件。布尔参数非法时抛 `TypeError`。这两个模式默认作为画布设置保存，不写入文档快照，克隆时恢复为关闭。

#### 事件 API 与自定义事件

`on(type, listener)` 与 `once(type, listener)` 返回幂等的取消订阅函数。`off(type, listener)` 移除该监听器注册的该类型全部监听（含 `once`），`off(type)` 移除该类型的全部监听器，重复调用不会报错。`emit(type, payload?)` 派发应用自定义事件：`payload` 必须是一个对象，派发的事件对象包含 `type`，`payload` 中的同名字段不会覆盖它。

监听器按注册顺序同步调用。派发期间新增的监听器从下一次派发开始生效；已被移除的监听器不会在本次派发中调用。`once` 监听器在调用前移除，即使回调抛错也只执行一次。某个监听器抛错不会阻止同次派发的其余监听器执行，但派发最终会重新抛出第一个错误，之后的错误通过 `console.error` 报告。`destroy()` 会先同步派发一次 `destroy`，再清空所有监听器；销毁后 `on`、`once` 和 `emit` 抛错，`off` 仍可安全调用。

```ts
const stopZoom = canvas.on('viewportChange', ({ viewport, reason }) => {
  console.log(reason, viewport.zoom)
})
canvas.off('viewportChange', stopZoom)

canvas.on('part:saved', (event) => {
  console.log(event.type, event.partId) // 'part:saved', 'P-01'
})
canvas.emit('part:saved', { partId: 'P-01' })
```

内置操作会在执行成功后派发以下事件；只读查询和失败的校验不会派发变化事件。需要在构造时就订阅时，可使用 `new CadCanvas(host, { on: { entitiesChange: ..., selectionChange: ... } })`；构造期间的初始渲染和适配不会调用构造选项里尚未生效的监听器。

| 事件                       | 负载                               | 派发时机与主要字段                                                                                                                                                                                                                                                                |
| -------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `viewportChange`           | `CadViewportChangeEvent`           | `setViewport` / 缩放 / 复位（`set`）、`fitToContent`（`fit`）、用户平移（`pan`）或缩放（`zoom`）、宿主尺寸变化（`resize`）后；`viewport` 与 `previousViewport` 为独立的 `{ center, zoom }` 快照，`originalEvent` 为驱动用户操作的 `WheelEvent` 或 `PointerEvent`，其余为 `null`。 |
| `documentChange`           | `CadDocumentChangeEvent`           | `importDocument` / `importJson`（`import`）、`render`（`render`）、`resetIds`（`resetIds`）或 `setDocumentProperties`（`properties`）成功之后；`document` 是 `exportDocument()` 形状的完整快照。                                                                                  |
| `dimensionStyleChange`     | `CadDimensionStyleChangeEvent`     | 样式新增、更新、删除、切换当前样式或导入图纸后；事件含 `action`、`activeStyleId` 和独立的 `styles` 快照。                                                                                                                    |
| `layersChange`             | `CadLayersChangeEvent`             | `addLayer`（`add`）、`updateLayer` / `renameLayer`（`update`）、`removeLayer`（`remove`）成功后；`layer` 为变化后的图层快照，删除时为被删图层的副本，`previousLayer` 为更新前快照或 `null`，`layers` 为当前全部图层快照。重命名同样派发 `update`，`layer.name` 为新名称、`previousLayer.name` 为旧名称。 |
| `blocksChange`             | `CadBlocksChangeEvent`             | `createBlock`（`create`）、`removeBlock`（`remove`）、`insertBlock`（`insert`）或 `explodeBlock`（`explode`）成功后；`name`、`block` 快照、`instance`（插入/分解相关时）和受影响的实体 `affectedIds`。                                                                            |
| `clipboardChange`          | `CadClipboardChangeEvent`          | `copyEntities`（`copy`）、`clearClipboard` 且确有内容（`clear`）、导入文档（`import`）或 `resetIds` 清空剪贴板（`resetIds`）后；包含 `hasClipboard`、剪贴板内的 `entityIds` 与 CAD 坐标 `anchor`。                                                                                |
| `styleChange`              | `CadStyleChangeEvent`              | `setDefaultStyle` 或 `setStateStyles` 成功后；包含当前的 `defaultStyle` / `stateStyles` 和变化前的 `previousDefaultStyle` / `previousStateStyles`。                                                                                                                               |
| `interactionChange`        | `CadInteractionChangeEvent`        | `setInteractionOptions` 成功后；包含合并后的完整 `options` 与 `previousOptions`。                                                                                                                                                                                                 |
| `draftingChange`           | `CadDraftingChangeEvent`           | `setObjectSnapEnabled` / `setOrthoEnabled` 或 `F3` / `F8` 实际切换模式后；包含 `objectSnapEnabled`、`orthoEnabled` 与原始 `KeyboardEvent`（编程切换为 `null`）。`Shift` 临时正交不派发该事件，也不改变持久设置。 |
| `selectionModeChange`      | `CadSelectionModeChangeEvent`      | `setSelectionMode()` 实际切换单选/多选后；包含新的 `selectionMode` 与 `previousSelectionMode`。同值设置不派发，当前选择不会被改写。 |
| `actionsChange`            | `CadActionsChangeEvent`            | 动作实际注册（`register`）或注销（`unregister`）后；包含动作 `id` 和全部动作配置副本 `actions`。                                                                                                                                                                                  |
| `contextMenuButtonsChange` | `CadContextMenuButtonsChangeEvent` | 自定义右键按钮实际注册（`register`）或注销（`unregister`）后；包含 `id` 和自定义按钮副本 `buttons`。                                                                                                                                                                              |
| `destroy`                  | `CadDestroyEvent`                  | 首次 `destroy()` 清理前同步派发一次；重复调用不会再次派发。                                                                                                                                                                                                                       |

### 右键菜单

`interaction.contextMenu` 默认开启，但它只控制“是否派发右键菜单数据请求”，`CadCanvas` 不创建任何菜单元素、样式或全局菜单监听器。在实体上右键会先触发 `contextMenu` 事件，监听器调用 `event.preventDefault()` 可阻止后续请求。在空白处右键不触发该事件，而是直接按当前选择和剪贴板状态生成数据。两种位置都会派发 `contextMenuRequest` 事件（`CadContextMenuRequestEvent`）：

```ts
interface CadContextMenuData {
  context: CadContextMenuContext
  items: readonly CadResolvedContextMenuEntry[]
}

interface CadContextMenuRequestEvent extends CadContextMenuData {
  type: 'contextMenuRequest'
  readonly defaultPrevented: boolean
  preventDefault(): void // 标记已处理，并阻止浏览器原生右键菜单
}

type CadResolvedContextMenuEntry =
  | CadResolvedContextMenuDataItem
  | { readonly type: 'separator' }

interface CadResolvedContextMenuDataItem {
  id: string
  label: string
  icon?: string
  shortcut?: string
  danger: boolean
  disabled: boolean
  items?: readonly CadResolvedContextMenuEntry[]
}
```

监听 `contextMenuRequest` 后，用 `event.context` 和 `event.items` 在宿主页面任意位置渲染自己的菜单。`items` 在每次右键时重新求值：`visible` 只有返回 `true` 才显示，`hidden: true` 优先隐藏，没有任何可见子项的子菜单会被移除，开头、结尾和重复的分隔线会被清理；分隔线用 `{ type: 'separator' }` 表示，可用 `isCadResolvedContextMenuSeparatorData()` 判断。`disabled` 仅表示该动作此刻不可执行，仍会出现在数据中。**如果没有任何可见按钮，`items` 为空数组，画布不会阻止浏览器原生菜单**；存在可显示条目时画布默认阻止原生菜单。监听器可在任何情况下调用 `event.preventDefault()` 自行接管原生菜单，此时 `event.defaultPrevented` 为 `true`。`interaction.contextMenu: false` 会完全关闭这一流程（不触发 `contextMenu` 或 `contextMenuRequest`）。

`getContextMenuData(context)` 可直接取得同样形状的 `{ context, items }`；纯函数 `resolveCadContextMenuData(context, customButtons?)` 可在不创建画布时求值，`resolveCadContextMenuItems()` 则仍返回不含分隔线的精简视图。界面应保存右键时的 `context`，并在用户选择条目后调用 `canvas.invokeContextMenuAction(id, context)`（或纯函数 `invokeCadContextMenuAction(id, context, customButtons?)`）。执行时会按当前上下文、自定义按钮注册表和动作配置重新求值，缺失、隐藏、禁用或没有动作的条目返回 `false`，执行成功返回 `true`；同步异常和异步 Promise 拒绝会通过 `console.error` 报告。`close()` 在外部菜单动作上下文中是空操作——请由外部界面在调用前后自行关闭菜单。右键本身不会改变当前选择。

菜单布局、样式、定位、键盘导航、焦点恢复和点击外部关闭都完全由外部实现。完整演示见 `src/demo/ContextMenu.tsx`：它使用 Web Awesome 下拉菜单渲染多级条目，并处理指针处定位、键盘导航与关闭。动作对象由 `targetIds` 给出：实体右键命中当前已选中的实体时是全部 `selectedIds`，否则是命中实体所属的完整编组或块实例；空白右键时 `targetIds` 等于当前 `selectedIds`（可为空），`entity` / `entityId` 为 `undefined`。`selectedIds` 始终是当前选择快照。内置条目按顺序为：

| id                | 文本         | 默认快捷键 | 动作                                                                                                                          |
| ----------------- | ------------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `copy`            | 复制         | `Ctrl+C`   | `copyEntities(targetIds, point)`，右键位置作为复制锚点                                                                        |
| `paste`           | 粘贴         | `Ctrl+V`   | `pasteEntities(point)`，以右键位置落位并选中副本；内部剪贴板为空、没有可粘贴内容时禁用                                        |
| `delete`          | 删除         | `Delete`   | `removeEntities(targetIds)`                                                                                                   |
| `group`           | 组合         | —          | 子菜单，包含下面的组合操作                                                                                                    |
| `group-create`    | 组合所选     | `G`        | `group(targetIds)`；仅在至少两个未编组且不属于块实例的实体上是可用的                                                          |
| `group-remove`    | 取消组合     | `G`        | 对 `targetIds` 涉及的编组调用 `ungroup()`；没有编组时禁用                                                                     |
| `group-select`    | 选择整个组合 | —          | `setSelectedIds(targetIds)`；仅对编组可用                                                                                     |
| `block-explode`   | 分解块实例   | —          | 对 `targetIds` 涉及的块实例调用 `explodeBlock()`；没有块实例时禁用                                                            |
| `select-all`      | 选择全部     | `Ctrl+A`   | `setSelectedIds(getCadSelectableEntityIds(canvas))`，只选择可见、可交互且所在图层可见未锁定的实体；全部可选实体都已选中时禁用 |
| `clear-selection` | 取消选中全部 | `Esc`      | `clearSelection()`；没有选择时不显示                                                                                          |

在空白处右键时，`copy`、`delete`、`group` 仅在 `targetIds` 非空时出现；`paste` 仅在内部剪贴板非空时出现；`select-all` 仅在至少有一个可选实体时出现；`clear-selection` 仅在当前有选择时出现。在实体上右键时 `paste` 始终出现，但剪贴板为空时处于禁用状态；`select-all` 在存在可选实体时显示，全部可选实体都已选中时禁用；`clear-selection` 在当前有选择时显示。`disabled` 只影响条目可用性，不影响数据中是否包含该条目；只有被 `visible` / `hidden` 隐藏的条目才不返回。因此空白处既没有选择、剪贴板为空、也没有可选实体时，默认菜单数据没有条目，画布也不会阻止浏览器原生菜单。

**默认快捷键**：上表这些内置动作随每个画布自动注册，菜单数据中的 `shortcut` 提供展示文字，触发快捷键与调用 `invokeContextMenuAction` 执行的是同一份动作逻辑。复制以最近一次指针所在的 CAD 坐标（指针从未进入画布时为视口中心）为锚点；粘贴在最近的指针位置落位；`G` 在目标含编组时取消这些编组，否则当目标可组合时把它们分组；`Ctrl+A` 只选择当前可见、可交互且所在图层可见未锁定的实体；`Esc` 在有选择时清空选择。动作快捷键只在画布处于可交互状态时响应：焦点在可编辑控件、输入法组合中、拖动/框选进行中时不会触发（此时 `Esc` 先用于取消手势或还原拖动）。`F3`（对象捕捉）和 `F8`（正交）是单独的绘图辅助快捷键，不注册为动作，可在夹点拖动中切换，详见“夹点编辑与绘图辅助”。外部右键菜单界面应自行处理焦点和键盘事件；演示页的菜单会拦截其内部按键，`Escape` 先关闭菜单。内置动作的 id 和默认快捷键仍属于保留配置，`unregisterAction(id)` 可以解除对应的默认快捷键，但不会移除菜单数据里的默认按钮。

以上 id 为内置保留 id。自定义按钮追加在内置菜单之后；`registerContextMenuButton()` / `unregisterContextMenuButton()` 可在运行时注册或移除（前者返回的注销函数只影响该次注册，可安全重复调用），也可通过构造选项 `contextMenuButtons` 一次传入根按钮。`clone()` 会复制自定义菜单注册。该库不创建或注入菜单 DOM 与 CSS，下一次 `getContextMenuData` / `contextMenuRequest` 或 `invokeContextMenuAction` 会使用最新注册表。启用了右键菜单的动作会排在自定义按钮之后，见下一节。

```ts
interface CadContextMenuContext {
  canvas: CadCanvas
  entity?: CadEntity // 仅右键命中实体时提供
  entityId?: string // 仅右键命中实体时提供
  point: [number, number] // 右键位置，CAD 坐标
  screenPoint: { x: number; y: number } // 相对画布宿主左上角
  originalEvent: MouseEvent
  targetIds: string[] // 动作作用对象：实体右键时为当前选择或命中实体所属单元；空白右键时等于 selectedIds
  selectedIds: string[]
}

interface CadContextMenuActionContext extends CadContextMenuContext {
  close(): void // 菜单在 action 执行前已关闭；此时调用为空操作
}

interface CadContextMenuButton {
  id: string // 在全部自定义按钮中唯一，不能使用保留 id
  label: string | ((context: CadContextMenuContext) => string)
  icon?: string
  shortcut?: string // 仅作展示的快捷键文字；要真正响应按键请使用动作配置
  danger?: boolean
  disabled?: boolean | ((context: CadContextMenuContext) => boolean)
  hidden?: boolean | ((context: CadContextMenuContext) => boolean)
  visible?: boolean | ((context: CadContextMenuContext) => boolean) // 仅 true 时显示；hidden: true 优先
  action?: (context: CadContextMenuActionContext) => void | Promise<void>
  children?: readonly (CadContextMenuButton | { type: 'separator' })[]
}

interface CadRegisterContextMenuButtonOptions {
  parentId?: string // 挂到该自定义子菜单下
  before?: string // 插在该同级自定义按钮之前
  after?: string // 插在该同级自定义按钮之后（与 before 二选一）
}
```

```ts
canvas.registerContextMenuButton({
  id: 'review-tools',
  label: '审阅',
  children: [
    {
      id: 'review-approve',
      label: '通过',
      action: ({ targetIds }) => approve(targetIds),
    },
    { type: 'separator' },
    {
      id: 'review-reject',
      label: '驳回',
      danger: true,
      action: ({ targetIds }) => reject(targetIds),
    },
  ],
})

// 也可以向已有自定义子菜单追加条目，或按同级 id 控制插入位置
canvas.registerContextMenuButton(
  {
    id: 'review-note',
    label: '添加备注',
    action: ({ entityId }) => openNote(entityId),
  },
  { parentId: 'review-tools', after: 'review-approve' },
)

const dispose = canvas.registerContextMenuButton({
  id: 'export-selected',
  icon: '⇩',
  label: ({ selectedIds }) => `导出所选（${selectedIds.length}）`,
  disabled: ({ selectedIds }) => selectedIds.length === 0,
  action: async ({ selectedIds }) => {
    await exportEntities(selectedIds)
  },
})

dispose() // 只注销 export-selected
canvas.unregisterContextMenuButton('review-tools') // 连同其子菜单一起注销
```

- **注册与嵌套**：`registerContextMenuButton(button, options?)` 会校验并深拷贝按钮树后注册；`id` 必须非空且在整棵自定义菜单树中唯一（根级子菜单和任意深度的嵌套均可）。条目必须且只能有 `action` 或 `children` 之一，否则抛错；失败的注册不会改变现有菜单数据。`children` 中可放 `{ type: 'separator' }`，解析数据时会清理开头、结尾及重复的分隔线；动态过滤后没有可见条目的子菜单不会包含在 `items` 中。`options.parentId` 必须是已注册的自定义子菜单；`before` / `after` 用于在同级自定义按钮间定位（省略时追加到末尾），不能同时传入，引用不存在的锚点会抛错。`unregisterContextMenuButton(id)` 会移除该按钮及其整个子树并返回是否存在；内置条目不可注销。
- **动态状态**：`label`、`disabled`、`hidden`、`visible` 在每次取得菜单数据时基于当时的右键上下文求值；只有 `visible` 返回 `true` 的条目会出现在 `items` 中（其他值都隐藏），`hidden: true` 优先于 `visible`。被隐藏的条目不返回，被禁用的条目仍出现在数据中并带有 `disabled: true`；子项全部隐藏时对应子菜单也移除，全部按钮都隐藏时 `items` 为空。外部界面应尊重 `disabled`，并决定鼠标或键盘交互。自定义按钮上的 `icon`、`shortcut` 仅用于展示；需要真正的键盘快捷键请使用下文的 `registerAction()`。`action` 可以是异步函数；通过 `invokeContextMenuAction` / `invokeCadContextMenuAction` 执行时，同步异常和 Promise 拒绝会通过 `console.error` 报告。外部界面负责关闭自身菜单。
- **自定义上下文示例**：`action` 中可以通过 `context.canvas` 调用 CRUD；`context.entity` / `context.entityId` 在实体右键时提供，但空白右键时不存在，可按如下方式适配：

  ```ts
  canvas.registerContextMenuButton({
    id: 'rename-entity',
    label: '重命名',
    visible: ({ entityId }) => entityId !== undefined,
    action: ({ canvas, entityId }) => {
      const entity = entityId ? canvas.getEntity(entityId) : undefined
      if (!entity) return
      // 修改后用 canvas.updateEntity(entity.id, ...) 写回
    },
  })
  ```

  通过 `context.entity` 读到的是取得菜单数据时的快照，修改前建议重新 `getEntity()`。需要自定义右键前的选择或拦截行为时，监听实体上的 `contextMenu` 并 `preventDefault()`；空白右键不触发该事件。若要传自己的上下文或自行求值，也可以直接调用 `resolveCadContextMenuData(context, buttons)` 与 `invokeCadContextMenuAction(id, context, buttons)`。

### 动作配置与快捷键

动作配置把一段函数声明为可复用的命令：`shortcut` 决定是否绑定键盘快捷键，`contextMenu` 决定是否作为右键菜单项出现。`contextMenu: true` 使用动作顶层的文案、图标和状态条件；`contextMenu` 传配置对象时，可以用与注册右键菜单按钮相同的显示参数单独定制菜单项。两者可以单独或同时开启。可在构造选项 `actions` 中传入，也可以在运行时注册：

每个新画布会自动注册上一节表格中的六个内置动作：`copy`（`Ctrl+C`）、`paste`（`Ctrl+V`）、`delete`（`Delete`）、`group`（`G`，组合/取消组合切换）、`select-all`（`Ctrl+A`）和 `clear-selection`（`Esc`）。它们和自定义动作使用同一套注册表、快捷键匹配和 `disabled` 判断，因此会出现在 `getActions()` 中，并参与 id 与快捷键冲突校验；默认右键菜单里对应的按钮仍然是内置菜单项，不受 `unregisterAction()` 影响。下面的例子展示一个带菜单显示条件和快捷键的自定义动作：

```ts
const dispose = canvas.registerAction({
  id: 'demo-mirror-horizontal',
  label: '水平镜像',
  icon: '⇋',
  shortcut: 'Shift+H',
  contextMenu: {
    label: ({ targetIds }) => `水平镜像（${targetIds.length}）`,
    visible: ({ targetIds }) => targetIds.length > 0,
  },
  action: ({ targetIds }) => mirrorSelectionHorizontally(targetIds),
})

dispose() // 只移除这一次注册；同时释放它的菜单项和快捷键
```

```ts
interface CadActionConfig {
  id: string
  action: (context: CadActionContext) => void | Promise<void>
  label?: string | ((context: CadActionContext) => string) // 默认使用 id
  icon?: string
  danger?: boolean
  shortcut?: string | CadShortcutOptions | false | null // 默认不绑定快捷键
  contextMenu?: boolean | CadActionContextMenuConfig // 默认 false；对象开启菜单并可覆盖菜单属性
  disabled?: boolean | ((context: CadActionContext) => boolean)
  hidden?: boolean | ((context: CadActionContext) => boolean)
  visible?: boolean | ((context: CadActionContext) => boolean) // 只影响菜单，仅 true 时显示
}

// 与 CadContextMenuButton 相同的显示配置（id、action 由动作本身提供）
interface CadActionContextMenuConfig {
  label?: string | ((context: CadContextMenuContext) => string)
  icon?: string
  danger?: boolean
  disabled?: boolean | ((context: CadContextMenuContext) => boolean)
  hidden?: boolean | ((context: CadContextMenuContext) => boolean)
  visible?: boolean | ((context: CadContextMenuContext) => boolean)
}

interface CadShortcutOptions {
  key: string
  ctrl?: boolean
  meta?: boolean
  alt?: boolean
  shift?: boolean
}

type CadActionContext = CadActionMenuContext | CadShortcutActionContext

interface CadActionMenuContext extends CadContextMenuActionContext {
  source: 'contextMenu'
}

interface CadShortcutActionContext {
  source: 'shortcut'
  canvas: CadCanvas
  selectedIds: string[]
  targetIds: string[] // 与 selectedIds 相同，便于与菜单动作共用函数
  originalEvent: KeyboardEvent
  point?: [number, number] // 最近一次指针位置，CAD 坐标
  screenPoint?: { x: number; y: number } // 相对画布宿主左上角的 CSS 像素
}
```

- **注册与注销**：`registerAction(config)` 校验并保存配置快照，返回的 `() => boolean` 注销函数只影响该次注册且可重复调用；`unregisterAction(id)` 返回是否存在，`getActions()` 返回防御性副本（按注册顺序包含六个自动注册的内置动作和自定义动作）。注册表变化后，下一次 `getContextMenuData` / `contextMenuRequest` 或 `invokeContextMenuAction` 会按最新状态重新求值。动作 `id` 必须非空且唯一，不能与保留的内置菜单/动作 id 或任何自定义菜单按钮 id（包括其子项）重复，否则抛 `RangeError`；这些保留 id 即使在内置动作被注销后也不能重新注册；非法配置抛 `TypeError`，失败的注册不会改动现有动作或快捷键。`clone()` 会复制已注册的自定义动作以及内置动作的增删状态；构造选项 `actions` 中的动作等价于随画布一起注册，但不能占用内置 id，也不能占用 `Ctrl+C`、`Ctrl+V`、`Delete`、`G`、`Ctrl+A`、`Esc` 这些已被内置动作占用的快捷键——如需复用某个组合，可先用 `unregisterAction(id)` 解除对应的内置快捷键绑定。
- **快捷键写法**：`shortcut` 接受 `'Ctrl+Shift+Z'`、`'Shift+H'`、`'Escape'` 等字符串，或 `{ key: '+', ctrl: true }` 形式的选项对象（用于 `+` 这类不方便放进字符串的键）。修饰键不区分大小写，`Control` 等同 `Ctrl`，`Cmd`/`Command` 等同 `Meta`，`Option` 等同 `Alt`；常见键名（`Esc`、`Enter`、`Space`、方向键、`F1`–`F24`、编辑键和常用标点）会被规范化。匹配依据 `KeyboardEvent.key`（不区分大小写）并**精确比较** Ctrl/Meta/Alt/Shift 四个修饰键，因此 `Shift+H` 不会响应 `Ctrl+Shift+H`。同一个规范化组合只能绑定一个动作，重复会抛 `RangeError`。修饰键顺序不影响注册；菜单中显示的快捷键文本统一为 `Ctrl+Shift+Alt+Meta+键` 的顺序（例如 `Shift+H`、`Ctrl+Shift+Enter`、`Ctrl+C`、`Delete`）。
- **快捷键触发**：监听挂在画布窗口的 `keydown` 上。事件目标为可编辑控件、正在输入法组合、按住产生的重复按键、已被其他监听器 `preventDefault()` 的事件，以及正在拖动/框选期间都不会触发动作。匹配到快捷键时画布会先 `preventDefault()`，再按 `disabled` 判断是否执行——即使已禁用也会拦截该组合，避免浏览器默认行为生效。未配置 `shortcut` 的动作不会监听键盘。内置动作也走同一条处理链路：例如没有选择时 `Ctrl+C`、`Delete` 被禁用但仍会拦截浏览器默认行为，`Ctrl+V` 在剪贴板为空时被禁用，`Esc` 在没有选择时被禁用；`Ctrl+A` 仅在存在可选实体时执行并始终拦截浏览器全选。`F3`/`F8` 的绘图辅助切换在动作快捷键匹配之前独立处理，可在夹点拖动中触发；其他动作快捷键在拖动期间不触发。外部菜单若希望打开时屏蔽这些快捷键，应在自身菜单层处理或阻止键盘冒泡（演示页的 `ContextMenu` 即如此）。
- **右键菜单项**：`contextMenu` 为 `true` 或配置对象的动作会出现在右键菜单数据中（在内置条目和自定义按钮之后）。菜单项的 `label`、`icon`、`danger`、`disabled`、`hidden`、`visible` 默认继承动作顶层的同名参数；`contextMenu` 对象中提供同名字段时以菜单值为准，并且该字段不再叠加顶层判断。例如顶层 `disabled: true` 会禁用快捷键，若菜单配置单独给出 `disabled: false`，菜单项仍然可以执行。`label` 省略时用 `id`（动态文案求值后为空白也会回退到 `id`）。`hidden` / `visible` 语义与自定义按钮相同：每次取得菜单数据时求值，只有 `visible` 严格返回 `true` 才出现在 `items` 中；所有按钮都隐藏时 `items` 为空。`contextMenu` 对象不接受 `children`；快捷键文字始终取自动作自身的 `shortcut`，若配置了快捷键则数据中的 `shortcut` 为规范化文本，例如 `Shift+H`。外部界面调用 `invokeContextMenuAction(id, context)` 后，动作上下文的 `source` 为 `'contextMenu'`，与自定义按钮一致（含 `entity`、`entityId`、`point`、`screenPoint`、`originalEvent`、`selectedIds`、`targetIds` 和空操作 `close()`）；空白处右键时 `entity` / `entityId` 为 `undefined`、`targetIds` 为当前选择，菜单项同样可以执行。未设置 `contextMenu`（或设为 `false`）的动作即使有快捷键也不会出现在菜单数据中。
- **快捷键上下文与执行**：快捷键动作的 `source` 为 `'shortcut'`，`selectedIds` 是当前选择，`targetIds` 与它相同（没有选择时为空数组），`originalEvent` 是本次 `KeyboardEvent`；`point` / `screenPoint` 仅在指针曾进入画布后提供。顶层 `disabled` 对两个入口都生效（菜单配置中单独设置的 `disabled` 只用于菜单入口），`hidden` 和 `visible` 只影响菜单是否包含该条目。`action` 可返回 Promise；从外部菜单调用 `invokeContextMenuAction` / `invokeCadContextMenuAction` 时，同步异常和 Promise 拒绝都会通过 `console.error` 报告，不会留下未处理的拒绝。

### 组合与 CAD 块

组合把一个或多个现有实体绑定为一个交互单元；块定义则保存一套相对基点（`basePoint`）的局部几何，可以按任意插入点、旋转、缩放和颜色/图层选项复用。两者都不引入新的几何类型，成员仍然是原来的独立实体；实体的 `layer` 与 `color` 会随块定义和实例一起保存。

```ts
// 编组：返回 groupId；两个成员之后会作为整体悬停、选择、夹点平移和框选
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

- **`group(entityIds, { id? })` / `ungroup(groupId)` / `getGroups()`**：`group` 至少需要两个尚未编组、也不属于块实例的现有实体；省略 `id` 时自动生成 `group-1`、`group-2`……并返回组 id。成员共享 `groupId`；`ungroup` 清除这些 `groupId` 并返回成员 id。选中任一成员、悬停、框选命中或开始夹点拖动时都会扩展到整个组。
- **`createBlock(name, entityIds, basePoint)` / `getBlocks()` / `getBlock(name)` / `removeBlock(name)`**：`createBlock` 复制当前实体的几何、`layer` 与 `color` 到新定义，以 `basePoint` 为局部坐标原点（定义内的坐标是相对基点的 CAD 坐标），并清除组/块归属；源实体不受影响。名称必须非空且唯一；返回值为防御性副本。`getBlocks()` 返回所有定义，`getBlock()` 在定义不存在时返回 `undefined`，`removeBlock()` 对不存在或仍有实例使用的定义抛 `RangeError`。
- **`insertBlock(blockName, point, { rotation?, scale?, instanceId?, color?, layer? })` / `getBlockInstances()` / `getBlockInstance(id)` / `explodeBlock(id)`**：`insertBlock` 把定义的局部几何先平移使基点落于 `point`，再绕 `point` 逆时针旋转 `rotation` 度并按 `scale` 等比缩放（默认 `0` 度、`1` 倍），新成员实体追加到实体列表，返回 `{ id, blockName, entityIds, layer, color }`。自动实例 id 仍为 `block-1`、`block-2`……；成员实体 id 与块定义复制出的局部实体 id 默认分别为独立的新 UUID，不再由实例 id 拼接，实例的 `entityIds` 记录实际成员引用。显式传入的旧实体 id 仍可保留，插入不会自动选中新实例或改变视口。
- **块颜色与图层**：`insertBlock(..., { color })` 设置块引用色，省略时为 ByLayer（`256`，按引用层解析）；成员可使用 ByBlock（`0`）继承该引用色。`layer` 指定插入层时，所有副本成员都迁入该层，`instance.layer` 也记录它；省略时引用层为 `'0'`，每个成员仍保留定义中的原图层。插入引用的图层必须已存在，未知图层会抛 `RangeError`。每个实例成员带有 `blockInstanceId` 与 `blockName`；`explodeBlock` 会把成员最终的 ByBlock 颜色固化为解析后的具体 RGB/ACI 颜色，再清除这些归属字段（几何与成员 id 不变）并返回成员 id，之后成员可单独选择或重新编组，外观保持不变。
- **初始数据**：`new CadCanvas(host, { layers, entities, blocks, groups, blockInstances })` 可一次传入初始图层、定义、初始编组与初始插入实例（`blockInstances` 项同样接受 `color`/`layer`）；处理顺序为 `layers` → `blocks` → `groups` → `blockInstances`。也可以在矩形选框、选择或拖动期间调用组织 API：选择/悬停状态会同步扩展到新的单元，`selectionChange` 会在实际变化时以 `originalEvent: null` 触发。
- 编组或块实例的所有成员必须允许交互和拖动（未设置 `interaction: false`，且 `drag !== false`）、所在图层可见且未锁定，才能整体夹点平移；整个单元只有一个位于合并包围盒中心的整体平移夹点，拖动它会原子平移全部成员。任何成员不可拖时，不提供该夹点。`visible: false` 的成员或位于隐藏/锁定图层的成员不会出现在命中、框选结果与夹点候选中，但如果所在单元被其他成员触发选择，`selectedIds` 仍保留这些 id。`interaction: { boxSelect: false }` 的成员不会进入框选结果，但仍可被直接悬停或点击。`render(newEntities)` 不会删除图层或块定义；只要新实体仍带相同的 `groupId` / `blockInstanceId` / `blockName`，单元归属就会继续生效。

### 校验与错误

构造参数或实体数据不合法时会同步抛错，方便尽早发现数据问题：

- `CadEntityError`（`error.entityId` 可定位具体实体）：未知的实体类型、重复或无效的 `id`、未知字段、非法 `properties`、点数不足的折线或样条、非正半径/半径轴、非法角度或可见性等。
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

演示页（`index.html` + `src/main.tsx` + `src/demo/` + `src/index.css`）使用 React 19 构建界面，使用 Web Awesome 提供控件，Tailwind CSS v4 负责布局等应用样式。`useCadDemo.ts` 负责挂载 `CadCanvas`、桥接其事件并保存 `contextMenuRequest` 返回的菜单数据，多级右键菜单由演示页渲染。Bun 开发服务器与 `build:demo` 都通过 `bun-plugin-tailwind` 直接编译 Tailwind，无需额外的 CSS 构建步骤。性能测试页使用纯 DOM 和 Web Awesome 控件，样式位于 `src/perf-base.css` 和 `src/perf.css`。演示页展示：

- 初始场景来自 `src/demo-data.ts` 的 9 个演示图层（含初始为空的“块实例”层；画布还会自动提供默认 `'0'` 层）、23 个初始实体；“样条曲线”层包含一条开放波浪样条和一个闭合填充样条示例；此后画布是场景、图层、实体 id 和块引用的唯一事实来源；
- 图层独立显示/隐藏与“全部隐藏/显示”；点击图层左侧色块循环切换 ACI 颜色，点击锁头在显示与锁定之间切换；演示默认锁定“图纸边框”图层；对象选择器可以选择任意实体，自动解除其图层的隐藏/锁定并选中它；
- ByLayer 实体跟随图层颜色变化；插入到“块实例”层的块副本默认使用 ByBlock 颜色，可用色块统一改色，分解后仍保留最终颜色；
- 直接操作画布中的实体：悬停高亮、单击选择、`Shift` + 单击切换选择、双击还原所选单元（保留编组/块归属）；底部工具栏的 `选择 多选` 按钮可切换单选/多选模式并以 `aria-pressed` 显示状态，多选模式下普通单击和框选会把新命中的实体累加到已选实体；先选中再拖动夹点，独立线段拖动端点可拉伸、拖动中点可平移，折线/样条/圆/圆弧/椭圆/多行文字/标注各有对应编辑夹点，编组与块实例通过合并包围盒中心的整体平移夹点移动。拖动中按 `Escape` 取消并还原；底部状态栏的「对象捕捉」和「正交模式」按钮可切换模式并以 `aria-pressed` 显示持久状态，拖动夹点时按住 `Shift` 临时正交、松开恢复 `F8` 设置；在实体或空白处右键后，`CadCanvas` 派发 `contextMenuRequest`，演示页自绘的 React 菜单根据 `{ context, items }` 打开并渲染内置条目（复制 `Ctrl+C`、粘贴 `Ctrl+V`、删除 `Delete`、组合 `G`/取消组合 `G`、选择整个组合、分解块实例、选择全部 `Ctrl+A`、取消选中全部 `Esc`），以及演示页通过 `registerAction()` 注册的“水平镜像”动作——该动作的菜单项用配置对象声明了可见条件，有作用目标时在菜单数据中显示并自动展示快捷键 `Shift+H`，也可以选中实体后直接按 `Shift+H` 触发水平镜像。选择条目通过 `invokeContextMenuAction` 执行；演示菜单支持子菜单展开、方向键、`Home`/`End`、`Escape`/`Tab` 与视口边缘翻转。直接在画布上按 `Ctrl+C`、`Ctrl+V`、`Delete`、`G`、`Ctrl+A`、`Esc` 同样触发这些内置动作。空白处没有选择时复制、删除、组合等按钮不返回，剪贴板也为空时“粘贴”同样隐藏；若连可选实体也没有，“选择全部”也不返回，因此整个 `items` 为空，演示菜单不打开并保留浏览器原生菜单。右键不改变当前选择，粘贴按右键位置落位并选中副本；
- 演示画布背景为黑色，默认使用多选。单击空白处保留当前选中项，可按 `Esc` 清空；库的默认行为不变，接入方可传入 `clearSelectionOnBlankClick: false` 来保留选中项。空白处拖动仍可框选：从左向右为窗口选择、从右向左为交叉选择，`Shift` 追加、`Alt` 减去（多选模式下普通框选即追加），`Escape` 取消预览；
- 编组与 CAD 块面板：把选中实体组合/取消组合；用所选实体创建命名块定义、选择定义并插入副本（演示页默认附带 15° 旋转与 0.9 缩放）、分解块实例；块成员可通过合并包围盒中心的整体平移夹点移动或重置；
- 实体样式切换：`霓虹`、`蓝图`、`高对比` 三套基础样式，选中、悬停、拖动状态使用独立的强调样式；
- 交互与变形面板：选择任意一种实体类，执行平移、旋转、放大或镜像，并可将所选对象重置为初始几何；
- 底部状态栏提供放大（`+`）、缩小（`-`）、适应视图（双击鼠标中键）以及「对象捕捉」（`F3`）和「正交模式」（`F8`）开关；演示动作“水平镜像”的快捷键为 `Shift+H`；
- 侧栏的“导出 JSON”“导入 JSON”“导出图片”：JSON 导出下载当前完整画布（含 id、业务属性、图层、块和组织结构）；导入只读取本地 `.json` 文件，先解析校验，成功后才询问是否替换。取消或失败不会调用导入，错误显示在可访问的状态区域，可重新选择同一文件；文件不会上传或写入浏览器本地存储。“导出图片”按当前视口下载 2× 像素密度的 PNG，不包含选框、悬停高亮等交互覆盖层，也不会改变画布内容、选择或实时样式；
- 光标下的实时 CAD 坐标，以及当前缩放百分比；桌面、平板（820px）、手机（390px、320px）下的响应式布局。

画布底部的交互提示条会显示最近的悬停、单击、选择、框选、编组、块与拖动状态；按住鼠标中键在实体上拖拽同样只平移视图，不会拖动实体或开始框选。

### 性能测试页

性能测试页（`perf.html` + `src/perf.ts` + `src/perf.css`）用于快速观察大量随机实体下的纯渲染耗时：

- **自定义批量数量**：“新增”和“删除”各自提供整数输入框，默认 `10,000`，支持 `1–50,000`；任一非法值会在输入框下方显示错误并禁用对应按钮，合法值会立即同步更新按钮、空态提示与测试口径文案。快捷预设 `1k / 5k / 10k / 25k / 50k` 会同时设置两个数量。数量解析函数 `parsePerfBatchCount(raw)` 随页面的纯数据模块导出。
- **随机新增**：按当前新增数量批量生成实体，覆盖直线、折线、样条曲线、圆、圆弧和椭圆六种类型，随机几何与霓虹色系描边。
- **随机删除**：按当前删除数量从当前实体中无放回随机抽取并移除，不修改未被抽中的实体；当前实体数量不足时按钮禁用。
- **实体交互选项**：悬停、单击、双击、拖动、框选、右键六个开关默认全部关闭，只保留视口平移与缩放（也可通过 `pan` / `zoom` 开关关闭）；运行时通过 `canvas.setInteractionOptions()` 逐项切换，并对已存在和新加入的实体同时生效。开启悬停会实时高亮命中的实体；开启单击/框选后取消对应选项会清空当前选择；指针事件和状态重绘不计入 `CadCanvas.render()` 的纯渲染计时。“全关”会一次性关闭六个开关。
- **清空**：清空场景并把视口恢复到初始中心与 50% 缩放。首次新增（以及清空后的首次新增）会自动 `fitToView(44)`；之后继续新增保持当前视图。
- **指标面板**：显示实体总数、操作次数、最近一次 `CadCanvas.render()` 耗时、随机生成/采样耗时、端到端耗时，以及浏览器支持时的 JS 堆占用（内存数据仅作参考）。
- **计时口径**：`Canvas.render()` 只统计实体校验、克隆并提交给 Leafer 重建的同步耗时；随机生成/采样只统计随机数据构造或抽样耗时；端到端耗时还包含视图适配和属性读取。具体数值取决于设备、浏览器与当前场景规模。

随机生成、删除与数量解析逻辑位于 `src/perf-data.ts`，导出 `createRandomPerfEntities()`、`removeRandomPerfEntities()`、`createSeededRandom()` 和 `parsePerfBatchCount()`，不依赖 DOM，可由单元测试直接覆盖。

## 脚本与构建

需要 Bun 1.5+，配置位于 `bunfig.toml`（`bun test` 预加载 `tests/setup.ts`，`bun fmt` 使用 80 列、无分号、单引号）。

```bash
bun run dev          # Bun.serve 开发服务器 + HTML 入口打包/HMR
bun run typecheck    # bun check（TypeScript 项目引用检查）
bun run test         # bun test（几何、视口、校验、实体类、变形、样式、颜色/图层、相交/交互、菜单与动作辅助）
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

类库构建将 Leafer、`color` 与 Web Awesome 组件导入标记为 external；工作台使用的 Web Awesome 主题样式随产物提供。主要运行时依赖如下（Leafer 相关包固定为 `2.3.5`）：

- `leafer-ui`
- `@leafer-in/viewport`（视口平移/缩放）
- `@leafer-in/scale-fixed`（缩放时保持线宽）
- `color`（CSS 颜色解析、对比度计算与颜色调整）
- `@awesome.me/webawesome`（内置工作台与演示页控件）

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

包名为 `@lucilor/cad-canvas`。推送到 npm 由 [`.github/workflows/publish.yml`](.github/workflows/publish.yml) 自动完成：推送 `v*` 标签后，workflow 会校验标签与 `package.json` 版本一致，依次运行格式化检查、类型检查、测试、lint、类库与演示构建，再用 `bun pm pack --dry-run` 检查包内容，最后通过 npm Trusted Publishing（OIDC）执行带 provenance 的 `npm publish`。工作流的 Bun 步骤使用 Bun 1.5.0；由于 `bun publish` 暂不支持 npm Trusted Publishing，只有最后一步发布保留 Node.js 24 与 `npm publish`。

当前 beta 版本使用 `beta` dist-tag（`npm install @lucilor/cad-canvas@beta`）；正式版本自动发布到 `latest`，beta 不会覆盖 `latest`。

预览 npm 包内容：

```bash
bun pm pack --dry-run
```

发布新版本：

```bash
# 1. 更新 package.json 的 version 并提交
# 2. 创建与 version 一致的标签并推送
git tag -a vX.Y.Z-beta.N -m 'vX.Y.Z-beta.N'  # 替换为实际版本
git push --atomic origin main refs/tags/vX.Y.Z-beta.N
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
    contextMenu.ts    # 右键菜单注册表、数据解析、动作调用与内置按钮
    actions.ts        # 动作配置、快捷键解析与匹配、动作注册表
    defaultActions.ts # 自动注册的内置动作（复制/粘贴/删除/组合切换/选择全部/取消选中）
    document.ts       # 版本化文档的严格解析、校验、规范化与序列化
    ids.ts            # id 校验、UUID 生成与克隆选项读取
    json.ts           # 自定义属性 JSON 校验与防御性深拷贝
    CadLayer.ts       # CAD 图层值对象（仅 id 可通过 resetIds 更新）
    color.ts          # ACI 解析/转换、RGB、ByLayer/ByBlock 与颜色解析
    aci-colors.ts     # 256 项标准 ACI 调色板
    entities/         # CadEntity 基类与各实体类、实体工厂
    transforms.ts     # 仿射矩阵、镜像轴解析与变形数值校验
    geometry.ts       # CAD 路径构造、Y 轴翻转、圆弧/椭圆与样条采样、包围盒
    hit-test.ts       # 轮廓/填充命中检测
    objectSnap.ts     # 静止可见几何的特征点、交点与容差查询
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
    ContextMenu.tsx   # 外部实现的 React 多级右键菜单界面
    TopBar.tsx        # 顶栏与导航
    Sidebar.tsx       # 侧栏容器
    LayerPanel.tsx    # 图层列表
    TransformPanel.tsx # 变形、样式与对象选择
    OrganizationPanel.tsx # 框选、编组与块
    DataPanel.tsx     # JSON 导入导出与 PNG 图片导出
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
  actions.test.ts      # 动作注册、快捷键解析/匹配与菜单项生成
  context-menu.test.ts # 自定义菜单注册、数据解析、动作调用与校验
  default-actions.test.ts # 内置动作、默认快捷键及对应菜单项的可用性与显示条件
  setup.ts            # bun test 预加载：Leafer 无 DOM 测试适配
```

## 当前范围

CadCanvas 聚焦于二维 CAD 实体的矢量渲染、几何变形、指针交互与视口内核，不解析 DXF/DWG。交互能力覆盖轮廓/填充拾取、窗口/交叉框选、编组、CAD 块的保存/插入/分解、图层显示/锁定、ACI 颜色与 ByLayer/ByBlock 继承、悬停/选中/拖动样式、夹点编辑及取消、实体增删改查与内部剪贴板、可扩展的多级右键菜单数据与带快捷键的动作配置、版本化 JSON 文档导入导出、当前视口的 PNG/JPEG/WebP 图片导出与自定义业务属性。绘图辅助包含可选的对象捕捉（端点、中点、交点、圆心、象限点、插入点、节点等特征）和正交约束。暂不包含嵌套块、块属性、块内编辑、通用控制点或旋转手柄和键盘微移，也不提供极轴追踪、自动追线、栅格、完整 CAD 对象捕捉配置或持续几何约束求解。`getEntities()` 只返回实体列表；需要持久化图层表、块定义、块实例和文档属性时应使用 `exportToJson()` / `exportDocument()`，演示页侧栏提供“导出 JSON”“导入 JSON”和“导出图片”按钮。`render()` 不会隐式创建图层，图层表通过 `layers` / `addLayer()` 或完整文档导入维护。图层状态目前提供 `visible` 与 `locked`（业务数据可放入 `properties`），不包含冻结、线型、打印样式等扩展 CAD 属性。内部剪贴板不跨画布持久化；右键菜单数据的内置文案为中文，界面由外部实现。性能测试页的随机增删计时用于观察当前浏览器与设备上的渲染表现，不代表跨设备的吞吐承诺。
