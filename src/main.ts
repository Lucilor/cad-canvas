import './demo.css'
import { demoCadLayers, demoLayers, demoStateStyles } from './demo-data'
import { getEntityBounds } from './cad/geometry'
import {
  CAD_COLOR_BY_BLOCK,
  CadCanvas,
  rgbToHex,
  resolveCadColor,
  type CadColorInput,
  type CadEntity,
  type CadEntityType,
  type CadPoint,
  type CadSelectionChangeEvent,
  type CadStyle,
} from './index'

const FIT_PADDING = 50
const DEFAULT_TARGET_ID = 'profile:stepped'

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

const layerItems = demoLayers
  .map(
    (layer) => `
      <li class="layer-row" data-layer-row="${escapeHtml(layer.id)}" data-visible="true" data-locked="false">
        <button
          class="layer-color"
          type="button"
          data-layer-color="${escapeHtml(layer.id)}"
          aria-label="切换图层 ${escapeHtml(layer.label)} 的颜色"
          title="切换图层颜色（ACI / RGB）"
        >
          <span class="layer-swatch" style="--swatch: ${layer.color}" aria-hidden="true"></span>
        </button>
        <button
          class="layer-item"
          type="button"
          data-layer="${escapeHtml(layer.id)}"
          aria-pressed="true"
          aria-label="隐藏图层 ${escapeHtml(layer.label)}"
          title="切换图层可见性"
        >
          <span class="layer-copy">
            <span class="layer-label">${escapeHtml(layer.label)}</span>
            <span class="layer-meta">${escapeHtml(layer.meta)}</span>
          </span>
          <span class="layer-eye" aria-hidden="true">${icons.eye}</span>
        </button>
        <button
          class="layer-lock"
          type="button"
          data-layer-lock="${escapeHtml(layer.id)}"
          aria-pressed="false"
          aria-label="锁定图层 ${escapeHtml(layer.label)}"
          title="锁定图层（禁止悬停、选择与拖动）"
        >
          <span aria-hidden="true">${icons.lock}</span>
        </button>
      </li>`,
  )
  .join('')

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

const entityLabels: Record<string, string> = {
  'frame:outer': '图框外线',
  'frame:inner': '图框内线',
  'flange:outer': '法兰外圆',
  'flange:inner': '法兰内环',
  'flange:bore': '中心内孔',
  'dim:center-h': '水平中心线',
  'dim:center-v': '垂直中心线',
  'dim:line': '尺寸线',
  'dim:ext-left': '左尺寸界线',
  'dim:ext-right': '右尺寸界线',
  'dim:tick-left': '左尺寸刻度',
  'dim:tick-right': '右尺寸刻度',
  'profile:stepped': '阶梯轮廓',
  'ellipse:rotated': '旋转椭圆',
  'arc:outer': '同心外弧',
  'arc:inner': '同心内弧',
}

function getEntityLabel(entity: CadEntity, fallback: string): string {
  if (entity.id.startsWith('flange:bolt-')) {
    return `螺栓孔 ${entity.id.slice('flange:bolt-'.length).padStart(2, '0')}`
  }
  if (entity.blockName) {
    const member = entity.id.split(':').at(-1) ?? ''
    return `${entity.blockName} · 成员 ${member}`
  }
  if (entity.id.startsWith('block-')) {
    return `块图元 ${entity.id.split(':').at(-1) ?? ''}`
  }
  return entityLabels[entity.id] ?? fallback
}

let transformTargets: TransformTarget[] = []
let targetById = new Map<string, TransformTarget>()
const originalTargets = new Map<string, CadEntity>()
const initialStyles = new Map<string, CadStyle>()
const styleGroupById = new Map<string, string>()

function syncTargetRegistry(): void {
  transformTargets = demoLayers.flatMap((layer) =>
    layer.entities.map((entity) => {
      if (!originalTargets.has(entity.id)) {
        originalTargets.set(entity.id, entity.clone())
      }
      if (!initialStyles.has(entity.id)) {
        initialStyles.set(entity.id, { ...entity.style })
      }
      if (!styleGroupById.has(entity.id)) {
        styleGroupById.set(entity.id, layer.id)
      }
      return {
        layerId: layer.id,
        id: entity.id,
        label: getEntityLabel(entity, layer.label),
        entity,
      }
    }),
  )
  targetById = new Map(
    transformTargets.map((target) => [target.id, target] as const),
  )
}

function buildTransformOptions(): string {
  return demoLayers
    .map((layer) => {
      const options = transformTargets
        .filter((target) => target.layerId === layer.id)
        .map(
          (target) =>
            `<option value="${escapeHtml(target.id)}">${escapeHtml(target.label)} · ${entityClassNames[target.entity.type]}</option>`,
        )
        .join('')
      return `<optgroup label="${escapeHtml(layer.label)}">${options}</optgroup>`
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

syncTargetRegistry()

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
            <dd>${String(demoLayers.length).padStart(2, '0')}</dd>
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
            ${layerItems}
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
            <select id="transform-target">${buildTransformOptions()}</select>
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

  let canvas: CadCanvas
  try {
    canvas = new CadCanvas(host, {
      entities: demoLayers.flatMap((layer) => layer.entities),
      layers: demoCadLayers,
      background: '#0b111a',
      stateStyles: demoStateStyles,
    })
    canvas.fitToView(FIT_PADDING)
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

  function labelFor(entity: CadEntity): string {
    const target = targetById.get(entity.id)
    if (target) return target.label
    const layer = demoLayers.find((item) =>
      item.entities.some((candidate) => candidate.id === entity.id),
    )
    return getEntityLabel(entity, layer?.label ?? entity.id)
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

  const layerColorIndices = new Map(demoLayers.map((layer) => [layer.id, 0]))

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
    canvas.render(demoLayers.flatMap((layer) => layer.entities))

    let visibleEntities = 0
    let allHidden = true
    for (const layer of demoLayers) {
      const state = canvas.getLayer(layer.id)
      if (!state) continue
      const visible = state.visible
      const locked = state.locked
      if (visible) {
        allHidden = false
        visibleEntities += layer.entities.length
      }

      const row = layerList.querySelector<HTMLElement>(
        `[data-layer-row="${layer.id}"]`,
      )
      if (!row) continue
      row.dataset.visible = String(visible)
      row.dataset.locked = String(locked)

      const swatch = row.querySelector<HTMLElement>('.layer-swatch')
      swatch?.style.setProperty('--swatch', rgbToHex(resolveCadColor(state.color)))

      const button = row.querySelector<HTMLButtonElement>('[data-layer]')
      if (button) {
        button.setAttribute('aria-pressed', String(visible))
        button.setAttribute('aria-label', `${visible ? '隐藏' : '显示'}图层 ${layer.label}`)
        button.title = visible ? '隐藏图层' : '显示图层'
      }

      const lockButton = row.querySelector<HTMLButtonElement>('[data-layer-lock]')
      if (lockButton) {
        lockButton.setAttribute('aria-pressed', String(locked))
        lockButton.setAttribute('aria-label', `${locked ? '解锁' : '锁定'}图层 ${layer.label}`)
        lockButton.title = locked
          ? '解锁图层（恢复悬停、选择与拖动）'
          : '锁定图层（禁止悬停、选择与拖动）'
      }
    }

    visibleCount.textContent = String(visibleEntities).padStart(2, '0')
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

  function findDemoEntity(id: string): CadEntity | undefined {
    for (const layer of demoLayers) {
      const entity = layer.entities.find((candidate) => candidate.id === id)
      if (entity) return entity
    }
    return undefined
  }

  function getSelectionCenter(ids: readonly string[]): CadPoint {
    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY
    for (const id of ids) {
      const entity = findDemoEntity(id)
      if (!entity) continue
      const bounds = getEntityBounds(entity.toObject())
      minX = Math.min(minX, bounds.minX)
      minY = Math.min(minY, bounds.minY)
      maxX = Math.max(maxX, bounds.maxX)
      maxY = Math.max(maxY, bounds.maxY)
    }
    if (!Number.isFinite(minX)) return getEntityCenter(getTransformTarget().entity)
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
    syncTargetRegistry()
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

    for (const layer of demoLayers) {
      for (const entity of layer.entities) {
        if (!selectedSet.has(entity.id)) continue
        if (action === 'translate') entity.translate(24, 0)
        else if (action === 'rotate') entity.rotate(15, center)
        else if (action === 'scale') entity.scale(1.12, center)
        else entity.mirror({ point: center, angle: 0 })
      }
    }

    syncLayers()
    const primary =
      targetById.get(targetSelect.value) ??
      targetById.get(selectedIds.at(-1) ?? '') ??
      getTransformTarget()
    setTransformStatus(
      primary.entity,
      selectedIds.length > 1 ? `${detail} · ${selectedIds.length} 个对象` : detail,
    )
    showPill(
      selectedIds.length > 1
        ? `变形 · ${selectedIds.length} 个对象 · ${detail}`
        : `变形 · ${primary.label} · ${detail}`,
    )
  }

  function resetSelectedEntities(preferredId: string | undefined, detail: string): void {
    const ids = canvas.getSelectedIds()
    if (ids.length === 0) return
    for (const id of ids) {
      const original = originalTargets.get(id)
      const layer = demoLayers.find((item) =>
        item.entities.some((entity) => entity.id === id),
      )
      if (!original || !layer) continue
      const index = layer.entities.findIndex((entity) => entity.id === id)
      if (index < 0) continue
      const current = layer.entities[index]
      const restored = original.clone()
      restored.groupId = current.groupId
      restored.blockInstanceId = current.blockInstanceId
      restored.blockName = current.blockName
      applyEntityStylePreset(restored, activeStylePresetId)
      layer.entities[index] = restored
      ensureLayerVisible(layer.id)
      const target = targetById.get(id)
      if (target) target.entity = restored
    }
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

  function commitLiveEntities(ids: readonly string[]): void {
    const idSet = new Set(ids)
    const liveById = new Map(canvas.getEntities().map((entity) => [entity.id, entity]))
    for (const layer of demoLayers) {
      for (let index = 0; index < layer.entities.length; index += 1) {
        const current = layer.entities[index]
        if (!idSet.has(current.id)) continue
        const live = liveById.get(current.id)
        if (!live) continue
        const replacement = live.clone()
        layer.entities[index] = replacement
        const target = targetById.get(current.id)
        if (target) target.entity = replacement
      }
    }
  }

  function updateBlockLayerMeta(): void {
    const meta = layerList.querySelector<HTMLElement>(
      '[data-layer="blocks"] .layer-meta',
    )
    if (meta) {
      meta.textContent = `Block ×${canvas.getBlockInstances().length} · 插入 / 分解`
    }
  }

  function refreshBlockOptions(preferredName?: string): void {
    const blocks = canvas.getBlocks()
    const previous = preferredName ?? blockSelect.value
    const key = blocks.map((block) => `${block.name}:${block.entities.length}`).join('|')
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
    updateBlockLayerMeta()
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
      const selectedSet = new Set(selectedIds)
      for (const layer of demoLayers) {
        for (const entity of layer.entities) {
          if (selectedSet.has(entity.id)) entity.groupId = groupId
        }
      }
      syncLayers()
      const primary =
        targetById.get(targetSelect.value) ??
        targetById.get(selectedIds[0] ?? '') ??
        getTransformTarget()
      setTransformStatus(primary.entity, `已组合 · ${groupId} · ${selectedIds.length} 个图元`)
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
        const memberSet = new Set(memberIds)
        for (const layer of demoLayers) {
          for (const entity of layer.entities) {
            if (memberSet.has(entity.id)) entity.groupId = undefined
          }
        }
      }
      syncLayers()
      const primary =
        targetById.get(targetSelect.value) ??
        targetById.get(canvas.getSelectedIds()[0] ?? '') ??
        getTransformTarget()
      setTransformStatus(primary.entity, `已取消组合 · 释放 ${releasedCount} 个图元`)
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
        if (copy.blockInstanceId === instance.id) copy.color = CAD_COLOR_BY_BLOCK
        return copy
      })
      canvas.render(movedEntities)
      const blocksLayer = demoLayers.find((layer) => layer.id === 'blocks')
      if (!blocksLayer) throw new Error('Missing blocks demo layer')
      const inserted = canvas
        .getEntities()
        .filter((entity) => entity.blockInstanceId === instance.id)
      for (const entity of inserted) blocksLayer.entities.push(entity.clone())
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
      commitLiveEntities(releasedIds)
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
    for (const layer of demoLayers) {
      for (const entity of layer.entities) {
        applyEntityStylePreset(entity, presetId)
      }
    }
    updateStyleButtons()
    syncLayers()
    const target = getTransformTarget()
    setTransformStatus(target.entity, `样式 · ${preset.label}`)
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
        setTransformStatus(getTransformTarget().entity, '未选中对象')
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

      commitLiveEntities(affectedIds)
      targetSelect.value = entity.id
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

    const colorButton = event.target.closest<HTMLButtonElement>(
      '[data-layer-color]',
    )
    if (colorButton && layerList.contains(colorButton)) {
      const layer = demoLayers.find(
        (item) => item.id === colorButton.dataset.layerColor,
      )
      if (!layer) return
      const nextIndex =
        ((layerColorIndices.get(layer.id) ?? 0) + 1) % layer.colorCycle.length
      const color = layer.colorCycle[nextIndex] ?? layer.colorCycle[0]
      if (color === undefined) return
      layerColorIndices.set(layer.id, nextIndex)
      canvas.updateLayer(layer.id, { color })
      syncLayers()
      announceLayerAction(
        `图层颜色 · ${layer.label} · ${formatLayerColor(color)}`,
      )
      return
    }

    const lockButton =
      event.target.closest<HTMLButtonElement>('[data-layer-lock]')
    if (lockButton && layerList.contains(lockButton)) {
      const layerId = lockButton.dataset.layerLock
      const demoLayer = demoLayers.find((item) => item.id === layerId)
      const layer = layerId ? canvas.getLayer(layerId) : undefined
      if (!layerId || !demoLayer || !layer) return
      const locked = !layer.locked
      canvas.updateLayer(layerId, { locked })
      syncLayers()
      announceLayerAction(
        `${locked ? '锁定图层' : '解锁图层'} · ${demoLayer.label}`,
      )
      return
    }

    const button = event.target.closest<HTMLButtonElement>('[data-layer]')
    if (!button || !layerList.contains(button)) return

    const layerId = button.dataset.layer
    const demoLayer = demoLayers.find((item) => item.id === layerId)
    const layer = layerId ? canvas.getLayer(layerId) : undefined
    if (!layerId || !demoLayer || !layer) return

    const visible = !layer.visible
    canvas.updateLayer(layerId, { visible })
    syncLayers()
    announceLayerAction(
      `${visible ? '显示图层' : '隐藏图层'} · ${demoLayer.label}`,
    )
  })

  toggleAll.addEventListener('click', () => {
    const states = demoLayers
      .map((layer) => canvas.getLayer(layer.id))
      .filter((layer) => layer !== undefined)
    const anyVisible = states.some((layer) => layer.visible)
    for (const layer of demoLayers) {
      canvas.updateLayer(layer.id, { visible: !anyVisible })
    }
    syncLayers()
    announceLayerAction(anyVisible ? '已隐藏全部图层' : '已显示全部图层')
  })

  getElement<HTMLButtonElement>('zoom-in').addEventListener('click', () => {
    zoomBy(1.25)
  })
  getElement<HTMLButtonElement>('zoom-out').addEventListener('click', () => {
    zoomBy(0.8)
  })
  getElement<HTMLButtonElement>('fit-view').addEventListener('click', fitVisible)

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
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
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

  targetSelect.value = DEFAULT_TARGET_ID
  canvas.setSelectedIds([DEFAULT_TARGET_ID])
  bindCanvasEvents()
  syncLayers()
  refreshViewport()
  updateStyleButtons()
  const defaultTarget = getTransformTarget()
  setTransformStatus(defaultTarget.entity, '已选中 · 悬停高亮 / 拖动移位')
}

initDemo()
