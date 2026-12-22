import './demo.css'
import {
  demoCadLayers,
  demoDocumentProperties,
  demoLayers,
  demoStateStyles,
} from './demo-data'
import { getEntityBounds } from './cad/geometry'
import {
  CAD_COLOR_BY_BLOCK,
  CadCanvas,
  parseCadDocument,
  rgbToHex,
  resolveCadColor,
  type CadColorInput,
  type CadEntity,
  type CadEntityType,
  type CadLayer,
  type CadPoint,
  type CadSelectionChangeEvent,
  type CadStyle,
} from './index'

const FIT_PADDING = 50
const icons = {
  zoomIn:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  zoomOut:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
  fit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/><path d="M9 9h6v6H9z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 6.3 12 6.3 21.5 12 21.5 12 18 17.7 12 17.7 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><circle cx="12" cy="15.3" r="1.1" fill="currentColor" stroke="none"/></svg>',
  arrow:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10"/></svg>',
  brand:
    '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5.5v21M5.5 16h21" stroke="currentColor" stroke-width="1.1" opacity=".36"/><path d="m9.5 22 6.5-12 6.5 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="16" r="2.6" fill="currentColor"/></svg>',
} as const

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLElement)) {
    throw new Error(`Missing element #${id}`)
  }
  return element as T
}

function formatCoordinate(value: number): string {
  const rounded = Math.abs(value) < 0.05 ? 0 : value
  return rounded.toFixed(1)
}

function formatSigned(value: number): string {
  const rounded = Math.abs(value) < 0.05 ? 0 : value
  return `${rounded >= 0 ? '+' : ''}${rounded.toFixed(1)}`
}

function demoLayerLabel(layerName: string): string {
  return demoLayers.find((layer) => layer.id === layerName)?.label ?? layerName
}

function layerMetaText(
  layerName: string,
  entityCount: number,
  blockInstanceCount: number,
): string {
  if (layerName === 'blocks') {
    return `Block ×${blockInstanceCount} · 插入 / 分解`
  }
  return (
    demoLayers.find((layer) => layer.id === layerName)?.meta ??
    `${entityCount} 个图元`
  )
}

function isDisplayedLayer(layerName: string, entityCount: number): boolean {
  return (
    entityCount > 0 ||
    layerName !== '0' ||
    demoLayers.some((layer) => layer.id === layerName)
  )
}

function buildLayerItems(
  layers: readonly CadLayer[],
  counts: ReadonlyMap<string, number>,
  blockInstanceCount: number,
): string {
  return layers
    .map((layer) => {
      const id = escapeHtml(layer.name)
      const label = demoLayerLabel(layer.name)
      const meta = layerMetaText(
        layer.name,
        counts.get(layer.name) ?? 0,
        blockInstanceCount,
      )
      return `
      <li class="layer-row" data-layer-row="${id}" data-visible="${layer.visible}" data-locked="${layer.locked}">
        <button
          class="layer-color"
          type="button"
          data-layer-color="${id}"
          aria-label="切换图层 ${escapeHtml(label)} 的颜色"
          title="切换图层颜色（ACI / RGB）"
        >
          <span class="layer-swatch" aria-hidden="true"></span>
        </button>
        <button
          class="layer-item"
          type="button"
          data-layer="${id}"
          aria-pressed="${layer.visible}"
          aria-label="${layer.visible ? '隐藏' : '显示'}图层 ${escapeHtml(label)}"
          title="切换图层可见性"
        >
          <span class="layer-copy">
            <span class="layer-label">${escapeHtml(label)}</span>
            <span class="layer-meta">${escapeHtml(meta)}</span>
          </span>
          <span class="layer-eye" aria-hidden="true">${icons.eye}</span>
        </button>
        <button
          class="layer-lock"
          type="button"
          data-layer-lock="${id}"
          aria-pressed="${layer.locked}"
          aria-label="${layer.locked ? '解锁' : '锁定'}图层 ${escapeHtml(label)}"
          title="锁定图层（禁止悬停、选择与拖动）"
        >
          <span aria-hidden="true">${icons.lock}</span>
        </button>
      </li>`
    })
    .join('')
}

type TransformAction = 'translate' | 'rotate' | 'scale' | 'mirror'

interface TransformTarget {
  layerId: string
  id: string
  label: string
  entity: CadEntity
}

const entityClassNames: Record<CadEntityType, string> = {
  line: 'CadLine',
  polyline: 'CadPolyline',
  circle: 'CadCircle',
  arc: 'CadArc',
  ellipse: 'CadEllipse',
}

function getEntityLabel(entity: CadEntity, fallback: string): string {
  const name = entity.properties?.name
  if (typeof name === 'string' && name.trim() !== '') return name
  if (entity.blockName) return `${entity.blockName} · 块成员`
  return fallback
}

let transformTargets: TransformTarget[] = []
let targetById = new Map<string, TransformTarget>()
const originalTargets = new Map<string, CadEntity>()
const initialStyles = new Map<string, CadStyle>()
const styleGroupById = new Map<string, string>()

function syncTargetRegistry(entities: readonly CadEntity[]): void {
  transformTargets = entities.map((entity) => {
    if (!originalTargets.has(entity.id)) {
      originalTargets.set(entity.id, entity.clone())
    }
    if (!initialStyles.has(entity.id)) {
      const style = entity.style ?? {}
      initialStyles.set(entity.id, {
        ...style,
        ...(style.fill === undefined ? {} : { fill: style.fill }),
      })
    }
    if (!styleGroupById.has(entity.id)) {
      styleGroupById.set(entity.id, entity.layer)
    }
    return {
      layerId: entity.layer,
      id: entity.id,
      label: getEntityLabel(entity, demoLayerLabel(entity.layer)),
      entity,
    }
  })
  targetById = new Map(
    transformTargets.map((target) => [target.id, target] as const),
  )
}

function buildTransformOptions(): string {
  const groups = new Map<string, TransformTarget[]>()
  for (const target of transformTargets) {
    const group = groups.get(target.layerId)
    if (group) group.push(target)
    else groups.set(target.layerId, [target])
  }
  return [...groups]
    .map(([layerId, targets]) => {
      const options = targets
        .map(
          (target) =>
            `<option value="${escapeHtml(target.id)}">${escapeHtml(target.label)} · ${entityClassNames[target.entity.type]}</option>`,
        )
        .join('')
      return `<optgroup label="${escapeHtml(demoLayerLabel(layerId))}">${options}</optgroup>`
    })
    .join('')
}

type StylePresetId = 'neon' | 'blueprint' | 'contrast'

interface StylePalette {
  stroke: string
  fill: string
  deepFill?: string
}

interface StylePreset {
  id: StylePresetId
  label: string
  palette: Record<string, StylePalette> | null
}

const stylePresets: readonly StylePreset[] = [
  { id: 'neon', label: '霓虹', palette: null },
  {
    id: 'blueprint',
    label: '蓝图',
    palette: {
      frame: { stroke: '#7ea4c8', fill: '' },
      flange: {
        stroke: '#9bd8ff',
        fill: '#102b45',
        deepFill: '#061320',
      },
      annotations: { stroke: '#a8c4df', fill: '' },
      profile: { stroke: '#86d8f7', fill: '#10344a' },
      ellipse: { stroke: '#c4b5fd', fill: '#231f44' },
      arcs: { stroke: '#f0a6fc', fill: '' },
      blocks: { stroke: '#93c5fd', fill: '#172554' },
    },
  },
  {
    id: 'contrast',
    label: '高对比',
    palette: {
      frame: { stroke: '#cbd5e1', fill: '' },
      flange: {
        stroke: '#ffffff',
        fill: '#1e293b',
        deepFill: '#020617',
      },
      annotations: { stroke: '#f1f5fa', fill: '' },
      profile: { stroke: '#a7f3d0', fill: '#064e3b' },
      ellipse: { stroke: '#fde68a', fill: '#422006' },
      arcs: { stroke: '#ffb3c1', fill: '' },
      blocks: { stroke: '#fef08a', fill: '#422006' },
    },
  },
]

function applyEntityStylePreset(
  entity: CadEntity,
  presetId: StylePresetId,
): void {
  const initial = initialStyles.get(entity.id)
  if (!initial) return
  const preset = stylePresets.find((item) => item.id === presetId)
  const palette = preset?.palette?.[styleGroupById.get(entity.id) ?? '']
  if (!palette) {
    entity.style = { ...initial }
    return
  }

  const next: CadStyle = { ...initial, stroke: palette.stroke }
  if (initial.fill !== undefined && palette.fill !== '') {
    next.fill =
      initial.fill === '#071119' && palette.deepFill
        ? palette.deepFill
        : palette.fill
  }
  entity.style = next
}

const stylePresetButtons = stylePresets
  .map(
    (preset) =>
      `<button type="button" data-style="${preset.id}" aria-pressed="${String(preset.id === 'neon')}">${preset.label}</button>`,
  )
  .join('')

const root = document.querySelector<HTMLDivElement>('#app')
if (!root) throw new Error('Missing #app root element')

root.innerHTML = `
  <div class="app-shell">
    <header class="topbar">
      <a class="brand" href="/" aria-label="CadCanvas 首页">
        <span class="brand-mark">${icons.brand}</span>
        <span class="brand-name">Cad<span>Canvas</span></span>
        <span class="brand-badge">Leafer UI</span>
      </a>
      <nav class="topnav" aria-label="相关信息">
        <span class="topnav-status"><i aria-hidden="true"></i>TypeScript · Ready</span>
        <a class="toplink" href="/perf.html">性能测试</a>
        <a
          class="toplink"
          href="https://www.leaferjs.com/"
          target="_blank"
          rel="noreferrer"
        >
          Leafer 官网 ${icons.arrow}
        </a>
      </nav>
    </header>

    <main class="workspace">
      <aside class="sidebar">
        <section class="intro" aria-labelledby="hero-title">
          <p class="eyebrow"><span aria-hidden="true"></span>CAD ENTITY WORKBENCH</p>
          <h1 id="hero-title">把 CAD 实体<br /><em>画进浏览器。</em></h1>
          <p class="lead">
            CadCanvas 用 Leafer UI 绘制 CAD 实体。每个图元独立成类，可框选、编组、复用为 CAD 块，也支持 CAD 图层、ACI 真彩色与悬停、拖动。
          </p>
        </section>

        <dl class="stats" aria-label="演示图纸统计">
          <div>
            <dt>可见图元</dt>
            <dd id="visible-count">${String(demoLayers.reduce((count, layer) => count + layer.entities.length, 0)).padStart(2, '0')}</dd>
          </div>
          <div>
            <dt>实体类型</dt>
            <dd>05</dd>
          </div>
          <div>
            <dt>图层</dt>
            <dd id="layer-count">${String(demoLayers.length).padStart(2, '0')}</dd>
          </div>
        </dl>

        <section class="layer-panel" aria-labelledby="layer-heading">
          <div class="section-head">
            <div>
              <p class="section-kicker">DEMO DRAWING</p>
              <h2 id="layer-heading">图层</h2>
            </div>
            <button class="text-button" id="toggle-all" type="button">全部隐藏</button>
          </div>
          <ul class="layer-list" id="layer-list">
          </ul>
          <p class="layer-hint">点色块切换 ACI 色 · 点锁头隔离图层</p>
        </section>

        <section class="transform-panel" aria-labelledby="transform-heading">
          <div class="section-head">
            <div>
              <p class="section-kicker">TRANSFORM &amp; STYLE</p>
              <h2 id="transform-heading">变形与样式</h2>
            </div>
            <button class="text-button" id="reset-transform" type="button">重置对象</button>
          </div>
          <label class="transform-picker" for="transform-target">
            <span>操作对象</span>
            <select id="transform-target"></select>
          </label>
          <div class="transform-actions" id="transform-actions" role="group" aria-label="对当前对象执行变形">
            <button type="button" data-transform="translate" title="向右平移 24 mm">平移</button>
            <button type="button" data-transform="rotate" title="绕对象中心逆时针旋转 15°">旋转</button>
            <button type="button" data-transform="scale" title="绕对象中心放大 12%">放大</button>
            <button type="button" data-transform="mirror" title="沿对象中心的水平轴镜像">镜像</button>
          </div>
          <div class="style-row">
            <span class="style-label">实体样式</span>
            <div class="style-presets" id="style-presets" role="group" aria-label="实体样式预设">${stylePresetButtons}</div>
          </div>
          <p class="transform-status" id="transform-status" aria-live="polite">
            CadPolyline · 已选中 · 悬停、单击或拖动试试
          </p>
        </section>

        <section class="transform-panel organization-panel" aria-labelledby="organization-heading">
          <div class="section-head">
            <div>
              <p class="section-kicker">SELECTION &amp; BLOCKS</p>
              <h2 id="organization-heading">框选与块</h2>
            </div>
            <span class="selection-summary" id="selection-summary" aria-live="polite">已选 01 · 编组 00 · 块 00</span>
          </div>
          <div class="organization-actions" id="organization-actions" role="group" aria-label="选择集组合操作">
            <button id="group-selection" type="button" title="把当前选择集组合为一个单元">组合</button>
            <button id="ungroup-selection" type="button" title="解散当前选择集中的编组">取消组合</button>
            <button id="explode-block" type="button" title="把选中的块实例分解为独立图元">分解块</button>
          </div>
          <div class="block-row">
            <select id="block-select" aria-label="块定义" title="块定义" disabled>
              <option value="">尚无块定义</option>
            </select>
            <button id="create-block" type="button" title="用当前选择集创建可复用的块定义">创建块</button>
            <button id="insert-block" type="button" title="插入所选块定义的一个新实例" disabled>插入</button>
          </div>
          <p class="organization-hint">
            <span>空白拖动框选</span><span>左→右 窗口</span><span>右→左 交叉</span><span>Shift 追加</span>
          </p>
        </section>

        <section class="data-panel transform-panel" aria-labelledby="data-heading">
          <div class="section-head">
            <div>
              <p class="section-kicker">PORTABLE DOCUMENT</p>
              <h2 id="data-heading">JSON 数据</h2>
            </div>
          </div>
          <div class="data-actions" role="group" aria-label="导入导出画布数据">
            <button id="export-json" type="button" title="把当前画布下载为版本化 JSON 文档">导出 JSON</button>
            <button id="import-json" type="button" title="从 JSON 文件替换当前画布，校验失败时保持原画布不变">导入 JSON</button>
            <input id="import-file" type="file" accept=".json,application/json" hidden />
          </div>
          <p class="data-hint">保留图层、实体、块、分组、样式与自定义属性</p>
          <p class="data-feedback" id="data-feedback" role="status" aria-live="polite" data-state="idle">尚未导入或导出</p>
        </section>

        <section class="snippet" aria-label="用法示例">
          <div class="snippet-head">
            <span>快速开始</span>
            <span>TypeScript</span>
          </div>
          <pre><code><span class="tok-key">const</span> wall = <span class="tok-key">new</span> <span class="tok-type">CadCircle</span>({
  id: <span class="tok-str">'c1'</span>, layer: <span class="tok-str">'WALL'</span>, color: <span class="tok-str">'ByLayer'</span>,
  center: [0, 0], radius: 40,
  hoverStyle: { stroke: <span class="tok-str">'#d9f7ff'</span> },
})
canvas.<span class="tok-fn">render</span>([wall])
canvas.<span class="tok-fn">updateLayer</span>(<span class="tok-str">'WALL'</span>, { color: 1 })</code></pre>
        </section>
      </aside>

      <section class="stage" aria-label="CadCanvas 交互演示">
        <div
           class="cad-host"
           id="cad-host"
           role="group"
           aria-label="CAD 交互图纸：悬停、框选、单击、拖动、分组与块操作"
        ></div>

        <div class="stage-head">
          <div class="drawing-chip">
            <span aria-hidden="true"></span>
            FLANGE-01 / DEMO DRAWING
          </div>
          <div class="toolbar" role="toolbar" aria-label="视图控制">
            <button id="zoom-in" type="button" aria-label="放大" title="放大 (+)">
              ${icons.zoomIn}
            </button>
            <button id="zoom-out" type="button" aria-label="缩小" title="缩小 (-)">
              ${icons.zoomOut}
            </button>
            <span class="toolbar-divider" aria-hidden="true"></span>
            <button id="fit-view" type="button" aria-label="适应画布" title="适应画布 (F)">
              ${icons.fit}
            </button>
          </div>
        </div>

        <div class="interaction-pill" id="interaction-pill" role="status" aria-live="polite"></div>

        <div class="stage-footer">
          <div class="coords" aria-label="光标 CAD 坐标">
            <span class="coords-label">X</span>
            <span id="coord-x">—</span>
            <span class="coords-sep">/</span>
            <span class="coords-label">Y</span>
            <span id="coord-y">—</span>
            <span class="coords-unit">mm</span>
          </div>
          <div class="view-hint" aria-hidden="true">
            <span class="hint-interaction"><kbd>拖动</kbd> 实体移位</span>
            <span class="hint-marquee"><kbd>空白拖动</kbd> 框选</span>
            <span><kbd>Space</kbd> + 拖拽平移</span>
            <span><kbd>滚轮</kbd> 缩放</span>
          </div>
          <div class="zoom-readout" aria-label="当前缩放">
            <span class="zoom-dot" aria-hidden="true"></span>
            缩放 <strong id="zoom-value">100%</strong>
          </div>
        </div>

        <div class="error-panel" id="error-panel" role="alert" hidden></div>
      </section>
    </main>
  </div>
`

function initDemo(): void {
  const host = getElement<HTMLDivElement>('cad-host')
  const errorPanel = getElement<HTMLDivElement>('error-panel')
  const layerList = getElement<HTMLUListElement>('layer-list')
  const visibleCount = getElement<HTMLElement>('visible-count')
  const layerCount = getElement<HTMLElement>('layer-count')
  const toggleAll = getElement<HTMLButtonElement>('toggle-all')
  const zoomValue = getElement<HTMLElement>('zoom-value')
  const coordX = getElement<HTMLElement>('coord-x')
  const coordY = getElement<HTMLElement>('coord-y')
  const targetSelect = getElement<HTMLSelectElement>('transform-target')
  const transformActions = getElement<HTMLDivElement>('transform-actions')
  const resetTransform = getElement<HTMLButtonElement>('reset-transform')
  const transformStatus = getElement<HTMLParagraphElement>('transform-status')
  const stylePresetsElement = getElement<HTMLDivElement>('style-presets')
  const interactionPill = getElement<HTMLDivElement>('interaction-pill')
  const selectionSummary = getElement<HTMLElement>('selection-summary')
  const groupSelection = getElement<HTMLButtonElement>('group-selection')
  const ungroupSelection = getElement<HTMLButtonElement>('ungroup-selection')
  const explodeBlock = getElement<HTMLButtonElement>('explode-block')
  const blockSelect = getElement<HTMLSelectElement>('block-select')
  const createBlock = getElement<HTMLButtonElement>('create-block')
  const insertBlock = getElement<HTMLButtonElement>('insert-block')
  const exportJsonButton = getElement<HTMLButtonElement>('export-json')
  const importJsonButton = getElement<HTMLButtonElement>('import-json')
  const importFileInput = getElement<HTMLInputElement>('import-file')
  const dataFeedback = getElement<HTMLParagraphElement>('data-feedback')

  let canvas: CadCanvas
  try {
    canvas = new CadCanvas(host, {
      entities: demoLayers.flatMap((layer) => layer.entities),
      layers: demoCadLayers,
      documentProperties: demoDocumentProperties,
      background: '#0b111a',
      stateStyles: demoStateStyles,
    })
    canvas.fitToView(FIT_PADDING)
    syncTargetRegistry(canvas.getEntities())
  } catch (error) {
    errorPanel.hidden = false
    errorPanel.innerHTML = `<strong>无法初始化 CadCanvas</strong><span>${escapeHtml(error instanceof Error ? error.message : String(error))}</span>`
    return
  }

  let activeStylePresetId: StylePresetId = 'neon'
  let activeDragId: string | null = null
  let pillHideTimer: number | null = null
  let nextBlockNumber = 1
  let blockOptionKey = ''
  let layerListKey = ''

  function labelFor(entity: CadEntity): string {
    const target = targetById.get(entity.id)
    if (target) return target.label
    return getEntityLabel(entity, demoLayerLabel(entity.layer))
  }

  function showPill(text: string, persist = false): void {
    interactionPill.textContent = text
    interactionPill.classList.add('is-visible')
    if (pillHideTimer !== null) window.clearTimeout(pillHideTimer)
    pillHideTimer = null
    if (!persist) {
      pillHideTimer = window.setTimeout(() => {
        interactionPill.classList.remove('is-visible')
        pillHideTimer = null
      }, 1500)
    }
  }

  function hidePill(): void {
    if (pillHideTimer !== null) window.clearTimeout(pillHideTimer)
    pillHideTimer = null
    interactionPill.classList.remove('is-visible')
  }

  function refreshViewport(): void {
    const viewport = canvas.getViewport()
    zoomValue.textContent = `${Math.round(viewport.zoom * 100)}%`
  }

  const layerColorIndices = new Map<string, number>()

  function layerColorCycle(
    layerName: string,
    color: CadColorInput,
  ): readonly CadColorInput[] {
    return (
      demoLayers.find((layer) => layer.id === layerName)?.colorCycle ?? [
        color,
        1,
        4,
        7,
      ]
    )
  }

  function announceLayerAction(detail: string): void {
    showPill(detail)
    const target = targetById.get(targetSelect.value)
    if (target) setTransformStatus(target.entity, detail)
  }

  function formatLayerColor(color: CadColorInput): string {
    if (typeof color === 'number') {
      if (color === 0) return 'ByBlock'
      if (color === 256) return 'ByLayer'
      return `ACI ${color}`
    }
    const resolved = resolveCadColor(color)
    if (typeof resolved === 'number') {
      if (resolved === 0) return 'ByBlock'
      if (resolved === 256) return 'ByLayer'
      return `ACI ${resolved}`
    }
    return rgbToHex(resolved)
  }

  function ensureLayerVisible(layerId: string): boolean {
    const layer = canvas.getLayer(layerId)
    if (!layer) return false
    const visible = layer.visible
    const locked = layer.locked
    if (!visible) canvas.updateLayer(layerId, { visible: true })
    if (locked) canvas.updateLayer(layerId, { locked: false })
    return !visible || locked
  }

  function syncLayers(): void {
    const entities = canvas.getEntities()
    const layers = canvas.getLayers()
    const counts = new Map<string, number>()
    for (const entity of entities) {
      counts.set(entity.layer, (counts.get(entity.layer) ?? 0) + 1)
    }
    const interactiveLayers = layers.filter((layer) =>
      isDisplayedLayer(layer.name, counts.get(layer.name) ?? 0),
    )
    const blockInstances = canvas.getBlockInstances()
    const key = JSON.stringify(
      interactiveLayers.map((layer) => ({
        name: layer.name,
        visible: layer.visible,
        locked: layer.locked,
        count: counts.get(layer.name) ?? 0,
        meta: layerMetaText(
          layer.name,
          counts.get(layer.name) ?? 0,
          blockInstances.length,
        ),
      })),
    )
    if (key !== layerListKey) {
      layerListKey = key
      layerList.innerHTML = buildLayerItems(
        interactiveLayers,
        counts,
        blockInstances.length,
      )
    }
    let visibleEntities = 0
    let allHidden = true
    for (const state of interactiveLayers) {
      const label = demoLayerLabel(state.name)
      const visible = state.visible
      const locked = state.locked
      if (visible) {
        allHidden = false
        visibleEntities += counts.get(state.name) ?? 0
      }

      const row = Array.from(
        layerList.querySelectorAll<HTMLElement>('[data-layer-row]'),
      ).find((candidate) => candidate.dataset.layerRow === state.name)
      if (!row) continue
      row.dataset.visible = String(visible)
      row.dataset.locked = String(locked)

      const swatch = row.querySelector<HTMLElement>('.layer-swatch')
      swatch?.style.setProperty(
        '--swatch',
        rgbToHex(resolveCadColor(state.color)),
      )

      const button = row.querySelector<HTMLButtonElement>('[data-layer]')
      if (button) {
        button.setAttribute('aria-pressed', String(visible))
        button.setAttribute(
          'aria-label',
          `${visible ? '隐藏' : '显示'}图层 ${label}`,
        )
        button.title = visible ? '隐藏图层' : '显示图层'
      }

      const lockButton =
        row.querySelector<HTMLButtonElement>('[data-layer-lock]')
      if (lockButton) {
        lockButton.setAttribute('aria-pressed', String(locked))
        lockButton.setAttribute(
          'aria-label',
          `${locked ? '解锁' : '锁定'}图层 ${label}`,
        )
        lockButton.title = locked
          ? '解锁图层（恢复悬停、选择与拖动）'
          : '锁定图层（禁止悬停、选择与拖动）'
      }
    }

    visibleCount.textContent = String(visibleEntities).padStart(2, '0')
    layerCount.textContent = String(interactiveLayers.length).padStart(2, '0')
    toggleAll.textContent = allHidden ? '全部显示' : '全部隐藏'
    refreshOrganizationControls()
  }

  function zoomBy(factor: number): void {
    const viewport = canvas.getViewport()
    canvas.setViewport({
      center: viewport.center,
      zoom: viewport.zoom * factor,
    })
    refreshViewport()
  }

  function fitVisible(): void {
    canvas.fitToView(FIT_PADDING)
    refreshViewport()
  }

  function getTransformTarget(): TransformTarget {
    const target = targetById.get(targetSelect.value)
    if (!target) throw new Error('Missing selected transform target')
    return target
  }

  function getEntityCenter(entity: CadEntity): CadPoint {
    const bounds = getEntityBounds(entity.toObject())
    return [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2]
  }

  function getSelectionCenter(ids: readonly string[]): CadPoint {
    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY
    const entities = new Map(
      canvas.getEntities().map((entity) => [entity.id, entity]),
    )
    for (const id of ids) {
      const entity = entities.get(id)
      if (!entity) continue
      const bounds = getEntityBounds(entity.toObject())
      minX = Math.min(minX, bounds.minX)
      minY = Math.min(minY, bounds.minY)
      maxX = Math.max(maxX, bounds.maxX)
      maxY = Math.max(maxY, bounds.maxY)
    }
    if (!Number.isFinite(minX))
      return getEntityCenter(getTransformTarget().entity)
    return [(minX + maxX) / 2, (minY + maxY) / 2]
  }

  function setTransformStatus(entity: CadEntity, detail: string): void {
    transformStatus.textContent = `${entityClassNames[entity.type]} · ${detail}`
  }

  function updateStyleButtons(): void {
    for (const button of stylePresetsElement.querySelectorAll<HTMLButtonElement>(
      '[data-style]',
    )) {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.style === activeStylePresetId),
      )
    }
  }

  function refreshTransformOptions(preferredId?: string): void {
    const wanted = preferredId ?? targetSelect.value
    syncTargetRegistry(canvas.getEntities())
    targetSelect.innerHTML = buildTransformOptions()
    if (targetById.has(wanted)) targetSelect.value = wanted
  }

  function selectTransformTarget(target: TransformTarget): void {
    if (ensureLayerVisible(target.layerId)) syncLayers()
    const selectedIds = canvas.getSelectedIds()
    if (selectedIds.length !== 1 || selectedIds[0] !== target.id) {
      canvas.setSelectedIds([target.id])
    }
    targetSelect.value = target.id
    setTransformStatus(target.entity, '已选择 · 悬停高亮 / 拖动移位')
    showPill(`当前对象 · ${target.label}`)
  }

  function applyTransform(action: TransformAction): void {
    const selectedIds = canvas.getSelectedIds()
    if (selectedIds.length === 0) return
    const selectedSet = new Set(selectedIds)
    const center = getSelectionCenter(selectedIds)
    let detail = ''

    switch (action) {
      case 'translate':
        detail = 'translate(24, 0)'
        break
      case 'rotate':
        detail = 'rotate(15°, center)'
        break
      case 'scale':
        detail = 'scale(1.12, center)'
        break
      case 'mirror':
        detail = 'mirror(水平轴)'
        break
    }

    const entities = canvas.getEntities()
    for (const entity of entities) {
      if (!selectedSet.has(entity.id)) continue
      if (action === 'translate') entity.translate(24, 0)
      else if (action === 'rotate') entity.rotate(15, center)
      else if (action === 'scale') entity.scale(1.12, center)
      else entity.mirror({ point: center, angle: 0 })
    }

    canvas.render(entities)
    refreshTransformOptions()
    syncLayers()
    const primary =
      targetById.get(targetSelect.value) ??
      targetById.get(selectedIds.at(-1) ?? '') ??
      getTransformTarget()
    setTransformStatus(
      primary.entity,
      selectedIds.length > 1
        ? `${detail} · ${selectedIds.length} 个对象`
        : detail,
    )
    showPill(
      selectedIds.length > 1
        ? `变形 · ${selectedIds.length} 个对象 · ${detail}`
        : `变形 · ${primary.label} · ${detail}`,
    )
  }

  function resetSelectedEntities(
    preferredId: string | undefined,
    detail: string,
  ): void {
    const ids = canvas.getSelectedIds()
    if (ids.length === 0) return
    const entities = canvas.getEntities()
    const selectedSet = new Set(ids)
    let changed = false
    for (let index = 0; index < entities.length; index += 1) {
      const current = entities[index]
      if (!current || !selectedSet.has(current.id)) continue
      const original = originalTargets.get(current.id)
      if (!original) continue
      const restored = original.clone()
      restored.groupId = current.groupId
      restored.blockInstanceId = current.blockInstanceId
      restored.blockName = current.blockName
      applyEntityStylePreset(restored, activeStylePresetId)
      entities[index] = restored
      changed = true
      ensureLayerVisible(restored.layer)
    }
    if (changed) canvas.render(entities)
    refreshTransformOptions(preferredId)
    syncLayers()
    const primaryId =
      preferredId && targetById.has(preferredId)
        ? preferredId
        : (canvas.getSelectedIds().at(-1) ?? targetSelect.value)
    const primary = targetById.get(primaryId)
    if (primary) {
      targetSelect.value = primary.id
      setTransformStatus(primary.entity, detail)
    }
  }

  function refreshBlockOptions(preferredName?: string): void {
    const blocks = canvas.getBlocks()
    const previous = preferredName ?? blockSelect.value
    const key = blocks
      .map((block) => `${block.name}:${block.entities.length}`)
      .join('|')
    if (key !== blockOptionKey) {
      blockOptionKey = key
      blockSelect.innerHTML =
        blocks.length > 0
          ? blocks
              .map(
                (block) =>
                  `<option value="${escapeHtml(block.name)}">${escapeHtml(block.name)} · ${block.entities.length} 图元</option>`,
              )
              .join('')
          : '<option value="">尚无块定义</option>'
    }
    blockSelect.disabled = blocks.length === 0
    if (blocks.some((block) => block.name === preferredName) && preferredName) {
      blockSelect.value = preferredName
    } else if (blocks.some((block) => block.name === previous)) {
      blockSelect.value = previous
    }
    insertBlock.disabled = blocks.length === 0
  }

  function refreshOrganizationControls(): void {
    const selectedSet = new Set(canvas.getSelectedIds())
    const selected = canvas
      .getEntities()
      .filter((entity) => selectedSet.has(entity.id))
    const groups = new Set<string>()
    const blockInstances = new Set<string>()
    for (const entity of selected) {
      if (entity.groupId !== undefined) groups.add(entity.groupId)
      if (entity.blockInstanceId !== undefined) {
        blockInstances.add(entity.blockInstanceId)
      }
    }
    selectionSummary.textContent = `已选 ${String(selected.length).padStart(2, '0')} · 编组 ${String(groups.size).padStart(2, '0')} · 块 ${String(blockInstances.size).padStart(2, '0')}`
    groupSelection.disabled = !(
      selected.length >= 2 &&
      selected.every(
        (entity) =>
          entity.groupId === undefined && entity.blockInstanceId === undefined,
      )
    )
    ungroupSelection.disabled = groups.size === 0
    explodeBlock.disabled = blockInstances.size === 0
    createBlock.disabled = selected.length === 0
    refreshBlockOptions()
  }

  function showOrganizationError(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error)
    const primary = targetById.get(targetSelect.value)
    if (primary) setTransformStatus(primary.entity, `操作未完成 · ${message}`)
    showPill(`操作未完成 · ${message}`)
  }

  function groupCurrentSelection(): void {
    try {
      const selectedIds = canvas.getSelectedIds()
      const groupId = canvas.group(selectedIds)
      syncLayers()
      const primary =
        targetById.get(targetSelect.value) ??
        targetById.get(selectedIds[0] ?? '') ??
        getTransformTarget()
      setTransformStatus(
        primary.entity,
        `已组合 · ${groupId} · ${selectedIds.length} 个图元`,
      )
      showPill(`已组合 · ${selectedIds.length} 个图元`)
    } catch (error) {
      showOrganizationError(error)
    }
  }

  function ungroupCurrentSelection(): void {
    try {
      const selectedSet = new Set(canvas.getSelectedIds())
      const groupIds = new Set<string>()
      for (const entity of canvas.getEntities()) {
        if (selectedSet.has(entity.id) && entity.groupId !== undefined) {
          groupIds.add(entity.groupId)
        }
      }
      let releasedCount = 0
      for (const groupId of groupIds) {
        const memberIds = canvas.ungroup(groupId)
        releasedCount += memberIds.length
      }
      syncLayers()
      const primary =
        targetById.get(targetSelect.value) ??
        targetById.get(canvas.getSelectedIds()[0] ?? '') ??
        getTransformTarget()
      setTransformStatus(
        primary.entity,
        `已取消组合 · 释放 ${releasedCount} 个图元`,
      )
      showPill(`取消组合 · ${releasedCount} 个图元`)
    } catch (error) {
      showOrganizationError(error)
    }
  }

  function createBlockFromSelection(): void {
    try {
      const selectedIds = canvas.getSelectedIds()
      if (selectedIds.length === 0) {
        throw new RangeError('请先选择至少一个图元')
      }
      let name = ''
      do {
        name = `BLOCK-${String(nextBlockNumber).padStart(2, '0')}`
        nextBlockNumber += 1
      } while (canvas.getBlock(name))
      const definition = canvas.createBlock(
        name,
        selectedIds,
        getSelectionCenter(selectedIds),
      )
      refreshBlockOptions(name)
      refreshOrganizationControls()
      const primary =
        targetById.get(targetSelect.value) ??
        targetById.get(selectedIds[0] ?? '') ??
        getTransformTarget()
      setTransformStatus(
        primary.entity,
        `已创建块 ${definition.name} · ${definition.entities.length} 个图元`,
      )
      showPill(`创建块 · ${definition.name}`)
    } catch (error) {
      showOrganizationError(error)
    }
  }

  function insertSelectedBlock(): void {
    try {
      const blockName = blockSelect.value
      if (!blockName) throw new RangeError('尚无块定义，请先选择图元并创建块')
      const instanceCount = canvas.getBlockInstances().length
      const insertionPoint: CadPoint = [
        1130 + Math.floor(instanceCount / 3) * 150,
        210 + (instanceCount % 3) * 230,
      ]
      const instance = canvas.insertBlock(blockName, insertionPoint, {
        layer: 'blocks',
      })
      // The demo's "blocks" layer owns inserted references. Members use
      // ByBlock, so they follow the reference's ByLayer color on that layer.
      const movedEntities = canvas.getEntities().map((entity) => {
        const copy = entity.clone()
        if (copy.blockInstanceId === instance.id)
          copy.color = CAD_COLOR_BY_BLOCK
        return copy
      })
      canvas.render(movedEntities)
      ensureLayerVisible('blocks')
      refreshTransformOptions(instance.entityIds[0])
      refreshBlockOptions(blockName)
      syncLayers()
      canvas.setSelectedIds(instance.entityIds)
      fitVisible()
      const primary =
        targetById.get(instance.entityIds[0] ?? '') ?? getTransformTarget()
      setTransformStatus(
        primary.entity,
        `已插入块 ${blockName} · ${instance.entityIds.length} 个图元`,
      )
      showPill(`插入块 · ${blockName}`)
    } catch (error) {
      showOrganizationError(error)
    }
  }

  function explodeSelectedBlocks(): void {
    try {
      const selectedSet = new Set(canvas.getSelectedIds())
      const instances = canvas
        .getBlockInstances()
        .filter((instance) =>
          instance.entityIds.some((entityId) => selectedSet.has(entityId)),
        )
      if (instances.length === 0) {
        throw new RangeError('请先选择要分解的块实例')
      }
      const releasedIds: string[] = []
      for (const instance of instances) {
        releasedIds.push(...canvas.explodeBlock(instance.id))
      }
      ensureLayerVisible('blocks')
      refreshTransformOptions(releasedIds[0])
      syncLayers()
      const primary =
        targetById.get(releasedIds[0] ?? targetSelect.value) ??
        targetById.get(canvas.getSelectedIds()[0] ?? '') ??
        getTransformTarget()
      targetSelect.value = primary.id
      setTransformStatus(
        primary.entity,
        `已分解块 · 释放 ${releasedIds.length} 个图元`,
      )
      showPill(`分解块 · 释放 ${releasedIds.length} 个图元`)
    } catch (error) {
      showOrganizationError(error)
    }
  }

  function applyStylePreset(presetId: StylePresetId): void {
    const preset = stylePresets.find((item) => item.id === presetId)
    if (!preset) return
    activeStylePresetId = presetId
    const entities = canvas.getEntities()
    for (const entity of entities) {
      applyEntityStylePreset(entity, presetId)
    }
    canvas.render(entities)
    refreshTransformOptions()
    updateStyleButtons()
    syncLayers()
    const target = targetById.get(targetSelect.value)
    if (target) setTransformStatus(target.entity, `样式 · ${preset.label}`)
    showPill(`实体样式 · ${preset.label}`)
  }

  function bindCanvasEvents(): void {
    canvas.on('hover', ({ entity }) => {
      showPill(`悬停 · ${labelFor(entity)}`, true)
    })

    canvas.on('hoverEnd', () => {
      if (interactionPill.textContent?.startsWith('悬停')) hidePill()
    })

    canvas.on('click', ({ entity }) => {
      showPill(`单击 · ${labelFor(entity)}`)
    })

    canvas.on('selectionChange', (event: CadSelectionChangeEvent) => {
      refreshOrganizationControls()
      const lastId = event.selectedIds.at(-1) ?? null
      if (lastId !== null) {
        const target = targetById.get(lastId)
        if (target) {
          targetSelect.value = target.id
          if (activeDragId === null) {
            setTransformStatus(
              target.entity,
              event.selectedIds.length > 1
                ? `多选 ${event.selectedIds.length} 个 · 当前 ${target.label}`
                : '已选择 · 悬停高亮 / 拖动移位',
            )
          }
        }
        if (activeDragId === null) {
          showPill(
            event.selectedIds.length > 1
              ? `已选择 ${event.selectedIds.length} 个实体`
              : `已选择 · ${target?.label ?? lastId}`,
          )
        }
      } else if (activeDragId === null) {
        const target = targetById.get(targetSelect.value)
        if (target) setTransformStatus(target.entity, '未选中对象')
        else transformStatus.textContent = 'CadCanvas · 未选中对象'
        showPill('选择已清空')
      }
    })

    canvas.on('dragStart', ({ entity, affectedIds }) => {
      activeDragId = entity.id
      targetSelect.value = entity.id
      const movedCount = affectedIds.length
      setTransformStatus(
        entity,
        movedCount > 1
          ? `拖动中 · 编组 ${movedCount} 个图元 · 松开以放置，Esc 取消`
          : '拖动中 · 松开以放置，Esc 取消',
      )
      showPill(
        movedCount > 1
          ? `拖动开始 · ${labelFor(entity)} 等 ${movedCount} 个图元`
          : `拖动开始 · ${labelFor(entity)}`,
        true,
      )
    })

    canvas.on('drag', ({ entity, delta, affectedIds }) => {
      const detail = `Δ (${formatSigned(delta[0])}, ${formatSigned(delta[1])}) mm`
      setTransformStatus(
        entity,
        affectedIds.length > 1
          ? `拖动中 · ${affectedIds.length} 个图元 · ${detail}`
          : `拖动中 · ${detail}`,
      )
      showPill(
        affectedIds.length > 1
          ? `拖动中 · ${affectedIds.length} 个图元 · ${detail}`
          : `拖动中 · ${labelFor(entity)} · ${detail}`,
        true,
      )
    })

    canvas.on('dragEnd', (event) => {
      activeDragId = null
      const { entity, delta, canceled, affectedIds } = event
      if (canceled) {
        setTransformStatus(
          entity,
          affectedIds.length > 1
            ? `已取消拖动 · ${affectedIds.length} 个图元 · 几何未变更`
            : '已取消拖动 · 几何未变更',
        )
        showPill(
          affectedIds.length > 1
            ? `已取消拖动 · ${affectedIds.length} 个图元`
            : `已取消拖动 · ${labelFor(entity)}`,
        )
        return
      }

      refreshTransformOptions(entity.id)
      syncLayers()
      const target = targetById.get(entity.id)
      const committed = target?.entity ?? entity
      const detail = `Δ (${formatSigned(delta[0])}, ${formatSigned(delta[1])}) mm`
      setTransformStatus(
        committed,
        affectedIds.length > 1
          ? `拖动完成 · ${affectedIds.length} 个图元 · ${detail}`
          : `拖动完成 · ${detail}`,
      )
      showPill(
        affectedIds.length > 1
          ? `拖动完成 · ${affectedIds.length} 个图元 · ${detail}`
          : `拖动完成 · ${labelFor(committed)} · ${detail}`,
      )
    })

    canvas.on('doubleClick', ({ entity }) => {
      const target = targetById.get(entity.id)
      if (!target) return
      resetSelectedEntities(entity.id, '双击复位 · 已还原初始几何')
      showPill(`双击复位 · ${target.label}`)
    })

    canvas.on('contextMenu', ({ entity, point }) => {
      const target = targetById.get(entity.id)
      if (!target) return
      selectTransformTarget(target)
      setTransformStatus(
        target.entity,
        `右键 · (${formatCoordinate(point[0])}, ${formatCoordinate(point[1])}) mm`,
      )
      showPill(`右键菜单 · ${target.label}`)
    })

    canvas.on('boxSelect', (event) => {
      const label = event.mode === 'window' ? '窗口' : '交叉'
      const count = event.entityIds.length
      showPill(`框选完成 · ${label} · ${count} 个图元`)
      const target = targetById.get(targetSelect.value)
      if (target) {
        setTransformStatus(
          target.entity,
          `框选 · ${label} · ${count} 个图元 · 已选 ${event.selectedIds.length} 个`,
        )
      }
    })
  }

  targetSelect.addEventListener('change', () => {
    selectTransformTarget(getTransformTarget())
  })

  transformActions.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>('[data-transform]')
    if (!button || !transformActions.contains(button)) return
    const action = button.dataset.transform
    if (
      action === 'translate' ||
      action === 'rotate' ||
      action === 'scale' ||
      action === 'mirror'
    ) {
      applyTransform(action)
    }
  })

  resetTransform.addEventListener('click', () => {
    if (canvas.getSelectedIds().length === 0) return
    const target = getTransformTarget()
    resetSelectedEntities(target.id, '已重置到初始几何')
    showPill(`重置对象 · ${target.label}`)
  })

  stylePresetsElement.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>('[data-style]')
    if (!button || !stylePresetsElement.contains(button)) return
    const presetId = button.dataset.style
    if (
      presetId === 'neon' ||
      presetId === 'blueprint' ||
      presetId === 'contrast'
    ) {
      applyStylePreset(presetId)
    }
  })

  groupSelection.addEventListener('click', groupCurrentSelection)
  ungroupSelection.addEventListener('click', ungroupCurrentSelection)
  createBlock.addEventListener('click', createBlockFromSelection)
  insertBlock.addEventListener('click', insertSelectedBlock)
  explodeBlock.addEventListener('click', explodeSelectedBlocks)

  layerList.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return

    const colorButton =
      event.target.closest<HTMLButtonElement>('[data-layer-color]')
    if (colorButton && layerList.contains(colorButton)) {
      const layerName = colorButton.dataset.layerColor
      const layer = layerName ? canvas.getLayer(layerName) : undefined
      if (!layerName || !layer) return
      const cycle = layerColorCycle(
        layerName,
        rgbToHex(resolveCadColor(layer.color)),
      )
      const nextIndex =
        ((layerColorIndices.get(layerName) ?? 0) + 1) % cycle.length
      const color = cycle[nextIndex] ?? cycle[0]
      if (color === undefined) return
      layerColorIndices.set(layerName, nextIndex)
      canvas.updateLayer(layerName, { color })
      syncLayers()
      announceLayerAction(
        `图层颜色 · ${demoLayerLabel(layerName)} · ${formatLayerColor(color)}`,
      )
      return
    }

    const lockButton =
      event.target.closest<HTMLButtonElement>('[data-layer-lock]')
    if (lockButton && layerList.contains(lockButton)) {
      const layerId = lockButton.dataset.layerLock
      const layer = layerId ? canvas.getLayer(layerId) : undefined
      if (!layerId || !layer) return
      const locked = !layer.locked
      canvas.updateLayer(layerId, { locked })
      syncLayers()
      announceLayerAction(
        `${locked ? '锁定图层' : '解锁图层'} · ${demoLayerLabel(layerId)}`,
      )
      return
    }

    const button = event.target.closest<HTMLButtonElement>('[data-layer]')
    if (!button || !layerList.contains(button)) return

    const layerId = button.dataset.layer
    const layer = layerId ? canvas.getLayer(layerId) : undefined
    if (!layerId || !layer) return

    const visible = !layer.visible
    canvas.updateLayer(layerId, { visible })
    syncLayers()
    announceLayerAction(
      `${visible ? '显示图层' : '隐藏图层'} · ${demoLayerLabel(layerId)}`,
    )
  })

  toggleAll.addEventListener('click', () => {
    const counts = new Map<string, number>()
    for (const entity of canvas.getEntities()) {
      counts.set(entity.layer, (counts.get(entity.layer) ?? 0) + 1)
    }
    const states = canvas
      .getLayers()
      .filter((layer) =>
        isDisplayedLayer(layer.name, counts.get(layer.name) ?? 0),
      )
    const anyVisible = states.some((layer) => layer.visible)
    for (const layer of states) {
      canvas.updateLayer(layer.name, { visible: !anyVisible })
    }
    syncLayers()
    announceLayerAction(anyVisible ? '已隐藏全部图层' : '已显示全部图层')
  })

  function setDataFeedback(
    message: string,
    state: 'idle' | 'success' | 'error',
  ): void {
    dataFeedback.textContent = message
    dataFeedback.dataset.state = state
  }

  function reportDataError(action: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error)
    setDataFeedback(`${action} · ${message}`, 'error')
    showPill(`${action} · ${message}`)
  }

  function exportJsonDocument(): void {
    try {
      const json = canvas.exportToJson()
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const drawingNumber = canvas.getDocumentProperties().drawingNumber
      const baseName =
        typeof drawingNumber === 'string'
          ? drawingNumber
              .replace(/[^a-zA-Z0-9_-]+/g, '-')
              .replace(/^-+|-+$/g, '')
          : ''
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${baseName || 'cad-canvas'}-${stamp}.json`
      anchor.hidden = true
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      const kilobytes = (blob.size / 1024).toFixed(1)
      setDataFeedback(
        `已导出 ${anchor.download} · ${kilobytes} KB · 格式版本 1`,
        'success',
      )
      showPill('已导出 JSON')
    } catch (error) {
      reportDataError('导出失败', error)
    }
  }

  function refreshAfterImport(): void {
    originalTargets.clear()
    initialStyles.clear()
    styleGroupById.clear()
    layerColorIndices.clear()
    layerListKey = ''
    blockOptionKey = ''
    activeStylePresetId = 'neon'
    activeDragId = null
    nextBlockNumber = 1
    syncTargetRegistry(canvas.getEntities())
    refreshTransformOptions()
    updateStyleButtons()
    syncLayers()
    fitVisible()
  }

  async function importJsonFile(file: File): Promise<void> {
    importJsonButton.disabled = true
    importFileInput.disabled = true
    try {
      const text = await file.text()
      // Validate before asking to replace the current drawing, so malformed
      // files report their error without prompting or changing anything.
      const document = parseCadDocument(text)
      if (!window.confirm(`导入“${file.name}”将替换当前画布内容，是否继续？`)) {
        setDataFeedback(`已取消导入 ${file.name} · 当前画布保持不变`, 'idle')
        showPill('已取消导入 JSON')
        return
      }
      // The canvas builds the whole document before swapping it in, so an
      // error at this stage also never partially clears the current drawing.
      canvas.importDocument(document)
      refreshAfterImport()
      const bytes = new Blob([text]).size
      const kilobytes = (bytes / 1024).toFixed(1)
      setDataFeedback(
        `已导入 ${file.name} · ${kilobytes} KB · ${canvas.getEntities().length} 个图元`,
        'success',
      )
      const primary = targetById.get(targetSelect.value)
      if (primary) {
        setTransformStatus(primary.entity, '已导入 JSON · 请选择或拖动对象')
      } else {
        transformStatus.textContent =
          'CadCanvas · 已导入 JSON · 当前文档没有实体'
      }
      showPill(`已导入 JSON · ${file.name}`)
    } catch (error) {
      reportDataError(`导入 JSON 失败（${file.name}）`, error)
    } finally {
      importJsonButton.disabled = false
      importFileInput.disabled = false
      importFileInput.value = ''
    }
  }

  exportJsonButton.addEventListener('click', exportJsonDocument)
  importJsonButton.addEventListener('click', () => {
    importFileInput.click()
  })
  importFileInput.addEventListener('change', () => {
    const file = importFileInput.files?.[0]
    if (file) void importJsonFile(file)
  })

  getElement<HTMLButtonElement>('zoom-in').addEventListener('click', () => {
    zoomBy(1.25)
  })
  getElement<HTMLButtonElement>('zoom-out').addEventListener('click', () => {
    zoomBy(0.8)
  })
  getElement<HTMLButtonElement>('fit-view').addEventListener(
    'click',
    fitVisible,
  )

  let pendingViewportFrame: number | null = null
  host.addEventListener(
    'wheel',
    () => {
      if (pendingViewportFrame !== null) return
      pendingViewportFrame = requestAnimationFrame(() => {
        pendingViewportFrame = null
        refreshViewport()
      })
    },
    { passive: true, capture: true },
  )
  window.addEventListener('pointerup', refreshViewport, { passive: true })

  host.addEventListener('pointermove', (event) => {
    const rect = host.getBoundingClientRect()
    const cadPoint = canvas.screenToCad({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    })
    coordX.textContent = formatCoordinate(cadPoint[0])
    coordY.textContent = formatCoordinate(cadPoint[1])
  })

  host.addEventListener('pointerleave', () => {
    coordX.textContent = '—'
    coordY.textContent = '—'
  })

  window.addEventListener('keydown', (event) => {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return
    }

    const target = event.target
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return
    }

    if (event.key === '+' || event.key === '=') {
      zoomBy(1.25)
      event.preventDefault()
    } else if (event.key === '-' || event.key === '_') {
      zoomBy(0.8)
      event.preventDefault()
    } else if (event.key === '0' || event.key.toLowerCase() === 'f') {
      fitVisible()
      event.preventDefault()
    }
  })

  refreshTransformOptions()
  const defaultTargetId =
    demoLayers.find((layer) => layer.id === 'profile')?.entities[0]?.id ??
    canvas.getEntities()[0]?.id
  if (defaultTargetId && targetById.has(defaultTargetId)) {
    targetSelect.value = defaultTargetId
    canvas.setSelectedIds([defaultTargetId])
  }
  bindCanvasEvents()
  syncLayers()
  refreshViewport()
  updateStyleButtons()
  const defaultTarget = targetById.get(targetSelect.value)
  if (defaultTarget) {
    setTransformStatus(defaultTarget.entity, '已选中 · 悬停高亮 / 拖动移位')
  }
}

initDemo()
