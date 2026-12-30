import './perf-base.css'
import './perf.css'
import '@awesome.me/webawesome/dist/components/badge/badge.js'
import '@awesome.me/webawesome/dist/components/button/button.js'
import '@awesome.me/webawesome/dist/components/input/input.js'
import '@awesome.me/webawesome/dist/components/switch/switch.js'
import { CadCanvas } from './cad/CadCanvas'
import type {
  CadEntityInput,
  CadInteractionOptions,
  CadViewport,
} from './cad/types'
import {
  PERF_BATCH_SIZE,
  PERF_MAX_BATCH_SIZE,
  PERF_MIN_BATCH_SIZE,
  PERF_WORLD,
  createRandomPerfEntities,
  parsePerfBatchCount,
  removeRandomPerfEntities,
} from './perf-data'
import { installCadWebAwesomeTheme } from './webAwesomeTheme'

const DEFAULT_BATCH_LABEL = PERF_BATCH_SIZE.toLocaleString('en-US')
const PRESET_BATCH_COUNTS = [1_000, 5_000, 10_000, 25_000, 50_000] as const
const INITIAL_VIEWPORT: CadViewport = {
  center: [
    (PERF_WORLD.minX + PERF_WORLD.maxX) / 2,
    (PERF_WORLD.minY + PERF_WORLD.maxY) / 2,
  ],
  zoom: 0.5,
}

type PerfAction = 'add' | 'remove' | 'clear'
type PerfBatchKey = 'add' | 'remove'

const INTERACTIONS = [
  { key: 'hover', label: '悬停' },
  { key: 'click', label: '单击' },
  { key: 'doubleClick', label: '双击' },
  { key: 'drag', label: '拖动' },
  { key: 'boxSelect', label: '框选' },
  { key: 'contextMenu', label: '右键' },
] as const

type PerfInteractionKey = (typeof INTERACTIONS)[number]['key']
type PerfInteractionState = Record<PerfInteractionKey, boolean>

const DEFAULT_INTERACTION: PerfInteractionState = {
  hover: false,
  click: false,
  doubleClick: false,
  drag: false,
  boxSelect: false,
  contextMenu: false,
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}

function isPerfInteractionKey(
  value: string | undefined,
): value is PerfInteractionKey {
  return INTERACTIONS.some(({ key }) => key === value)
}

const icons = {
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
  clear:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V4.5h6V7m-8 0 .8 12h8.4L17 7M10 10.5v5m4-5v5"/></svg>',
  target:
    '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="12"/><path d="M32 4v12m0 32v12M4 32h12m32 0h12"/><path d="m40 24 10-10M14 50l10-10"/></svg>',
  brand:
    '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5.5v21M5.5 16h21" stroke="currentColor" stroke-width="1.1" opacity=".36"/><path d="m9.5 22 6.5-12 6.5 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="16" r="2.6" fill="currentColor"/></svg>',
  arrow:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10"/></svg>',
} as const

const root = document.querySelector<HTMLDivElement>('#perf-app')
if (!root) throw new Error('Missing #perf-app root element')
root.classList.add('wa-dark')
installCadWebAwesomeTheme(root)

root.innerHTML = `
  <div class="app-shell perf-shell">
    <header class="topbar perf-topbar">
      <a class="brand" href="/" aria-label="CadCanvas 演示页">
        <span class="brand-mark">${icons.brand}</span>
        <span class="brand-name">Cad<span>Canvas</span></span>
        <span class="brand-badge">Stress Lab</span>
      </a>
      <nav class="topnav perf-nav" aria-label="页面导航">
        <a class="toplink perf-home-link" href="/">演示页</a>
        <a class="toplink is-current" href="/perf.html" aria-current="page">性能测试</a>
        <a
          class="toplink perf-external"
          href="https://www.leaferjs.com/"
          target="_blank"
          rel="noreferrer"
        >
          Leafer 官网 ${icons.arrow}
        </a>
      </nav>
    </header>

    <main class="perf-main">
      <section class="perf-hero" aria-labelledby="perf-title">
        <div>
          <p class="eyebrow"><span aria-hidden="true"></span>CAD STRESS LAB / CUSTOM BATCH</p>
          <h1 id="perf-title">海量实体，<br class="perf-title-break" /><em>一键压测。</em></h1>
        </div>
        <div class="perf-hero-copy">
          <p>
            CadCanvas 用 Leafer UI 绘制 CAD 实体。自定义每次新增或移除的批量数量，
            实时查看校验、克隆与渲染耗时。
          </p>
          <p>
            画布默认关闭实体拾取，仅保留平移与缩放；按需开启悬停、点击、拖动与框选。
          </p>
        </div>
      </section>

      <section class="perf-controls" aria-label="性能测试操作">
        <div class="perf-controls-top">
          <div class="perf-actions">
            <wa-button id="add-batch" class="perf-button" variant="brand" appearance="filled-outlined">
              <span slot="start" class="perf-button-icon">${icons.plus}</span>
              <span class="perf-button-copy">
                <strong>随机新增 <span data-add-count>${DEFAULT_BATCH_LABEL}</span></strong>
                <small>五种实体 · 随机几何与颜色</small>
              </span>
            </wa-button>
            <wa-button
              id="delete-batch"
              class="perf-button"
              variant="danger"
              appearance="filled-outlined"
              disabled
            >
              <span slot="start" class="perf-button-icon">${icons.minus}</span>
              <span class="perf-button-copy">
                <strong>随机删除 <span data-remove-count>${DEFAULT_BATCH_LABEL}</span></strong>
                <small>从当前实体中无放回抽样</small>
              </span>
            </wa-button>
            <wa-button id="clear-scene" class="perf-button perf-button--ghost" appearance="outlined" disabled>
              <span slot="start" class="perf-button-icon">${icons.clear}</span>
              <span>清空</span>
            </wa-button>
          </div>
          <div class="perf-progress" aria-live="polite">
            <span>BATCH <strong id="batch-count">000</strong></span>
            <i aria-hidden="true"></i>
            <span id="control-note">准备就绪</span>
          </div>
        </div>

        <div class="perf-options">
          <div class="perf-option-group perf-quantities" role="group" aria-labelledby="quantity-caption">
            <span class="perf-option-caption" id="quantity-caption">每次数量</span>
            <wa-input
                class="perf-number"
                id="add-count"
                label="每次新增个数"
                type="number"
                size="s"
                min="${PERF_MIN_BATCH_SIZE}"
                max="${PERF_MAX_BATCH_SIZE}"
                step="1"
                value="${PERF_BATCH_SIZE}"
                inputmode="numeric"
                autocomplete="off"
                aria-describedby="quantity-hint"
                without-spin-buttons
              ><span slot="start" aria-hidden="true">新增</span></wa-input>
            <wa-input
                class="perf-number"
                id="remove-count"
                label="每次删除个数"
                type="number"
                size="s"
                min="${PERF_MIN_BATCH_SIZE}"
                max="${PERF_MAX_BATCH_SIZE}"
                step="1"
                value="${PERF_BATCH_SIZE}"
                inputmode="numeric"
                autocomplete="off"
                aria-describedby="quantity-hint"
                without-spin-buttons
              ><span slot="start" aria-hidden="true">删除</span></wa-input>
            <div class="perf-presets" role="group" aria-label="快捷数量">
              ${PRESET_BATCH_COUNTS.map(
                (count) => `<wa-button
                  class="perf-preset"
                  appearance="plain"
                  size="xs"
                  data-batch-preset="${count}"
                  aria-label="同时将新增和删除个数设为 ${formatCount(count)}"
                  aria-pressed="false"
                  title="新增和删除都设为 ${formatCount(count)}"
                >${count / 1_000}k</wa-button>`,
              ).join('')}
            </div>
            <span id="quantity-hint" class="perf-option-hint" role="alert" hidden></span>
          </div>

          <div class="perf-option-group perf-interactions" role="group" aria-labelledby="interaction-caption">
            <span class="perf-option-caption" id="interaction-caption">
              实体交互 <small id="interaction-summary">全关</small>
            </span>
            ${INTERACTIONS.map(
              ({ key, label }) =>
                `<wa-switch class="perf-switch" size="s" data-interaction="${key}">${label}</wa-switch>`,
            ).join('')}
            <wa-button
              id="clear-interactions"
              class="perf-clear-interactions"
              appearance="outlined"
              size="xs"
              aria-label="关闭全部实体交互"
              title="关闭全部实体交互"
              disabled
            >全关</wa-button>
          </div>
        </div>
      </section>

      <section class="perf-grid">
        <div id="perf-stage" class="perf-stage" role="region" aria-label="性能测试画布">
          <div class="perf-stage-head">
            <span class="drawing-chip"><i aria-hidden="true"></i>PERF / RANDOM SCENE</span>
            <span class="perf-stage-count"><span id="stage-count">0</span> ENTITIES</span>
          </div>
          <div id="perf-canvas" class="perf-canvas"></div>
          <div id="empty-state" class="perf-empty">
            <span class="perf-empty-mark">${icons.target}</span>
            <strong>空场景</strong>
            <p>点击「随机新增 <span data-add-count>${DEFAULT_BATCH_LABEL}</span>」开始压测</p>
          </div>
          <div class="perf-stage-foot">
            <span>滚轮缩放 · 中键拖动平移</span>
            <span class="zoom-readout"><i aria-hidden="true"></i><span id="perf-zoom">50%</span></span>
          </div>
        </div>

        <aside class="perf-side" aria-label="性能统计">
          <dl class="perf-metrics">
            <div>
              <dt>实体总数</dt>
              <dd id="metric-count">0</dd>
            </div>
            <div>
              <dt>操作次数</dt>
              <dd id="metric-actions">0</dd>
            </div>
            <div>
              <dt>上次渲染</dt>
              <dd><span id="metric-render">—</span><small>ms</small></dd>
            </div>
            <div>
              <dt>随机生成 / 采样</dt>
              <dd><span id="metric-prepare">—</span><small>ms</small></dd>
            </div>
          </dl>

          <section class="perf-card perf-run" aria-labelledby="run-title">
            <header>
              <h2 id="run-title">最近一次操作</h2>
              <wa-badge id="run-badge" pill>待运行</wa-badge>
            </header>
            <dl>
              <div>
                <dt>动作</dt>
                <dd id="run-action">—</dd>
              </div>
              <div>
                <dt>Canvas.render()</dt>
                <dd id="run-render">—</dd>
              </div>
              <div>
                <dt>端到端耗时</dt>
                <dd id="run-total">—</dd>
              </div>
              <div>
                <dt>已用 JS 堆</dt>
                <dd id="run-memory">—</dd>
              </div>
            </dl>
          </section>

          <section class="perf-card perf-notes" aria-labelledby="notes-title">
            <header>
              <h2 id="notes-title">测试口径</h2>
              <span>INFO</span>
            </header>
            <ul>
              <li>每批随机生成 <span data-add-count>${DEFAULT_BATCH_LABEL}</span> 个实体，覆盖 Line、Polyline、Circle、Arc、Ellipse 五种类型。</li>
              <li>删除会从当前实体中无放回随机抽取 <span data-remove-count>${DEFAULT_BATCH_LABEL}</span> 个；当前数量不足时删除按钮禁用。</li>
              <li>交互默认全部关闭；开启悬停、单击、双击、拖动、框选或右键后，指针命中与状态重绘不计入 <code>CadCanvas.render()</code> 的纯渲染计时。</li>
              <li>渲染耗时仅统计 <code>CadCanvas.render()</code>；生成/采样与端到端耗时另列。数量支持 1–50,000 的整数，首次新增自动适配视图。</li>
            </ul>
          </section>
        </aside>
      </section>
    </main>
  </div>
`

function getElement<K extends keyof HTMLElementTagNameMap>(
  id: string,
  tag: K,
): HTMLElementTagNameMap[K] {
  const element = document.getElementById(id)
  if (element?.localName !== tag) throw new Error(`Missing ${tag}#${id}`)
  return element as HTMLElementTagNameMap[K]
}

const canvasHost = getElement('perf-canvas', 'div')
const stageHost = getElement('perf-stage', 'div')
const addButton = getElement('add-batch', 'wa-button')
const deleteButton = getElement('delete-batch', 'wa-button')
const clearButton = getElement('clear-scene', 'wa-button')
const emptyState = getElement('empty-state', 'div')
const aggregateBatch = getElement('batch-count', 'strong')
const controlNote = getElement('control-note', 'span')
const stageCount = getElement('stage-count', 'span')
const metricCount = getElement('metric-count', 'dd')
const metricActions = getElement('metric-actions', 'dd')
const metricRender = getElement('metric-render', 'span')
const metricPrepare = getElement('metric-prepare', 'span')
const runBadge = getElement('run-badge', 'wa-badge')
const runActionLabel = getElement('run-action', 'dd')
const runRender = getElement('run-render', 'dd')
const runTotal = getElement('run-total', 'dd')
const runMemory = getElement('run-memory', 'dd')
const zoomReadout = getElement('perf-zoom', 'span')
const addCountInput = getElement('add-count', 'wa-input')
const removeCountInput = getElement('remove-count', 'wa-input')
const quantityHint = getElement('quantity-hint', 'span')
const interactionSummary = getElement('interaction-summary', 'small')
const clearInteractionsButton = getElement('clear-interactions', 'wa-button')
const presetButtons = Array.from(
  root.querySelectorAll<HTMLElementTagNameMap['wa-button']>(
    '[data-batch-preset]',
  ),
)
const interactionInputs = Array.from(
  root.querySelectorAll<HTMLElementTagNameMap['wa-switch']>(
    'wa-switch[data-interaction]',
  ),
)
const batchInputs = {
  add: addCountInput,
  remove: removeCountInput,
}

const interactionState: PerfInteractionState = { ...DEFAULT_INTERACTION }

const canvas = new CadCanvas(canvasHost, {
  persistence: false,
  background: '#08111b',
  defaultStyle: { strokeWidth: 1.2, opacity: 0.92 },
  viewport: INITIAL_VIEWPORT,
  interaction: { ...interactionState },
  stateStyles: {
    hover: { stroke: '#d9f7ff', strokeWidth: 2.4, opacity: 1 },
    selected: { stroke: '#ffffff', strokeWidth: 2.8, opacity: 1 },
    dragging: { stroke: '#ffe08a', strokeWidth: 3.2, opacity: 1 },
  },
})

let currentCount = 0
let nextEntityIndex = 0
let actionCount = 0
let busy = false
let hasFitted = false
let statusMessage = '准备就绪'
const batchSizes: Record<PerfBatchKey, number> = {
  add: PERF_BATCH_SIZE,
  remove: PERF_BATCH_SIZE,
}
const invalidBatchKeys = new Set<PerfBatchKey>()

interface MemoryInfo {
  usedJSHeapSize: number
}

function getMemoryMb(): number | null {
  const performanceWithMemory = performance as Performance & {
    memory?: MemoryInfo
  }
  const bytes = performanceWithMemory.memory?.usedJSHeapSize
  return typeof bytes === 'number' && Number.isFinite(bytes)
    ? bytes / 1024 / 1024
    : null
}

function formatMs(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  if (value >= 100) return Math.round(value).toLocaleString('en-US')
  return value.toFixed(1)
}

function updateCounters(): void {
  const count = formatCount(currentCount)
  const actions = formatCount(actionCount)
  stageCount.textContent = count
  metricCount.textContent = count
  metricActions.textContent = actions
  aggregateBatch.textContent = String(actionCount).padStart(3, '0')
  emptyState.hidden = currentCount > 0
}

function updateQuantityLabels(): void {
  const addLabel = formatCount(batchSizes.add)
  const removeLabel = formatCount(batchSizes.remove)
  document
    .querySelectorAll<HTMLElement>('[data-add-count]')
    .forEach((element) => {
      element.textContent = addLabel
    })
  document
    .querySelectorAll<HTMLElement>('[data-remove-count]')
    .forEach((element) => {
      element.textContent = removeLabel
    })
  const bothValid = invalidBatchKeys.size === 0
  for (const button of presetButtons) {
    const preset = Number(button.dataset.batchPreset)
    const pressed =
      bothValid && batchSizes.add === preset && batchSizes.remove === preset
    button.setAttribute('aria-pressed', String(pressed))
    button.appearance = pressed ? 'filled' : 'plain'
    button.variant = pressed ? 'brand' : 'neutral'
  }
}

function refreshBatchSizes(): void {
  for (const key of ['add', 'remove'] as const) {
    const input = batchInputs[key]
    const parsed = parsePerfBatchCount(input.value ?? '')
    if (parsed === null) {
      invalidBatchKeys.add(key)
      input.classList.add('is-invalid')
      input.setAttribute('aria-invalid', 'true')
    } else {
      invalidBatchKeys.delete(key)
      batchSizes[key] = parsed
      input.classList.remove('is-invalid')
      input.removeAttribute('aria-invalid')
    }
  }
  const invalidKey = invalidBatchKeys.has('add')
    ? 'add'
    : invalidBatchKeys.has('remove')
      ? 'remove'
      : null
  if (invalidKey === null) {
    quantityHint.hidden = true
    quantityHint.textContent = ''
  } else {
    quantityHint.hidden = false
    quantityHint.textContent = `${invalidKey === 'add' ? '新增' : '删除'}个数需为 1–${formatCount(PERF_MAX_BATCH_SIZE)} 的整数`
  }
  updateQuantityLabels()
  updateControls()
}

function updateInteractionUi(): void {
  for (const input of interactionInputs) {
    const key = input.dataset.interaction
    if (isPerfInteractionKey(key)) input.checked = interactionState[key]
  }
  const activeLabels = INTERACTIONS.filter(
    ({ key }) => interactionState[key],
  ).map(({ label }) => label)
  interactionSummary.textContent =
    activeLabels.length === 0
      ? '全关'
      : activeLabels.length === INTERACTIONS.length
        ? '全开'
        : `${activeLabels.length} 项开启`
  clearInteractionsButton.disabled = activeLabels.length === 0
  stageHost.classList.toggle('is-interactive', activeLabels.length > 0)
  stageHost.dataset.interactions =
    activeLabels.length === 0 ? 'none' : activeLabels.join('、')
}

function applyCanvasInteractions(): void {
  const options: CadInteractionOptions = { ...interactionState }
  canvas.setInteractionOptions(options)
  updateInteractionUi()
}

function updateControls(): void {
  addButton.disabled = busy || invalidBatchKeys.has('add')
  deleteButton.disabled =
    busy ||
    invalidBatchKeys.has('remove') ||
    currentCount === 0 ||
    currentCount < batchSizes.remove
  clearButton.disabled = busy || currentCount === 0
  controlNote.textContent = statusMessage
}

function updateZoom(): void {
  zoomReadout.textContent = `${Math.round(canvas.getViewport().zoom * 100)}%`
}

function updateMemory(): void {
  const memoryMb = getMemoryMb()
  runMemory.textContent =
    memoryMb === null ? '当前环境不可用' : `${memoryMb.toFixed(1)} MB`
}

function publishResult(
  action: PerfAction,
  batchCount: number,
  renderMs: number,
  prepareMs: number,
  totalMs: number,
): void {
  const batchLabel = formatCount(batchCount)
  const labels: Record<
    PerfAction,
    { badge: string; action: string; status: string }
  > = {
    add: {
      badge: '新增',
      action: `随机新增 ${batchLabel}`,
      status: `已新增 ${batchLabel} 个随机实体`,
    },
    remove: {
      badge: '删除',
      action: `随机删除 ${batchLabel}`,
      status: `已随机移除 ${batchLabel} 个实体`,
    },
    clear: { badge: '清空', action: '清空场景', status: '场景已清空' },
  }
  const label = labels[action]
  runBadge.textContent = label.badge
  runBadge.variant =
    action === 'add' ? 'success' : action === 'remove' ? 'danger' : 'neutral'
  runActionLabel.textContent = label.action
  runRender.textContent = `${formatMs(renderMs)} ms`
  runTotal.textContent = `${formatMs(totalMs)} ms`
  metricRender.textContent = formatMs(renderMs)
  metricPrepare.textContent = formatMs(prepareMs)
  statusMessage = label.status
  updateMemory()
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}

async function runAction(action: PerfAction): Promise<void> {
  if (busy) return
  refreshBatchSizes()
  if (action !== 'clear' && invalidBatchKeys.has(action)) return
  const batchCount =
    action === 'add'
      ? batchSizes.add
      : action === 'remove'
        ? batchSizes.remove
        : 0
  if (action === 'remove' && currentCount < batchCount) return
  if (action === 'clear' && currentCount === 0) return

  busy = true
  const batchLabel = formatCount(batchCount)
  const pendingLabels: Record<PerfAction, string> = {
    add: `正在随机生成并渲染 ${batchLabel} 个实体…`,
    remove: `正在随机移除 ${batchLabel} 个实体…`,
    clear: '正在清空场景…',
  }
  statusMessage = pendingLabels[action]
  updateControls()
  await nextFrame()

  const startedAt = performance.now()

  try {
    let nextEntities: CadEntityInput[]
    let prepareMs: number

    if (action === 'add') {
      const prepareStartedAt = performance.now()
      const batch = createRandomPerfEntities(
        batchCount,
        nextEntityIndex,
        Math.random,
      )
      nextEntityIndex += batchCount
      prepareMs = performance.now() - prepareStartedAt
      nextEntities = [...canvas.getEntities(), ...batch]
    } else if (action === 'remove') {
      const prepareStartedAt = performance.now()
      const current = canvas.getEntities()
      nextEntities = removeRandomPerfEntities(current, batchCount, Math.random)
      prepareMs = performance.now() - prepareStartedAt
    } else {
      nextEntities = []
      prepareMs = 0
    }

    const renderStartedAt = performance.now()
    canvas.render(nextEntities)
    const renderMs = performance.now() - renderStartedAt

    if (nextEntities.length === 0) {
      hasFitted = false
      canvas.setViewport(INITIAL_VIEWPORT)
    } else if (!hasFitted) {
      canvas.fitToView(44)
      hasFitted = true
    }

    currentCount = nextEntities.length
    actionCount += 1
    const totalMs = performance.now() - startedAt
    publishResult(action, batchCount, renderMs, prepareMs, totalMs)
  } catch (error) {
    statusMessage = `操作失败：${error instanceof Error ? error.message : String(error)}`
    controlNote.textContent = statusMessage
  } finally {
    busy = false
    updateCounters()
    updateControls()
    updateZoom()
  }
}

addButton.addEventListener('click', () => void runAction('add'))
deleteButton.addEventListener('click', () => void runAction('remove'))
clearButton.addEventListener('click', () => void runAction('clear'))

for (const key of ['add', 'remove'] as const) {
  batchInputs[key].addEventListener('input', () => {
    refreshBatchSizes()
  })
  batchInputs[key].addEventListener('blur', () => {
    refreshBatchSizes()
    if (!invalidBatchKeys.has(key))
      batchInputs[key].value = String(batchSizes[key])
  })
}

for (const button of presetButtons) {
  button.addEventListener('click', () => {
    const preset = Number(button.dataset.batchPreset)
    if (
      !Number.isInteger(preset) ||
      preset < PERF_MIN_BATCH_SIZE ||
      preset > PERF_MAX_BATCH_SIZE
    ) {
      return
    }
    batchInputs.add.value = String(preset)
    batchInputs.remove.value = String(preset)
    refreshBatchSizes()
    statusMessage = `批量数量已设为 ${formatCount(preset)}`
    updateControls()
  })
}

for (const input of interactionInputs) {
  input.addEventListener('change', () => {
    const key = input.dataset.interaction
    if (!isPerfInteractionKey(key)) return
    interactionState[key] = input.checked
    applyCanvasInteractions()
  })
}

clearInteractionsButton.addEventListener('click', () => {
  for (const { key } of INTERACTIONS) interactionState[key] = false
  applyCanvasInteractions()
})

canvasHost.addEventListener(
  'wheel',
  () => {
    requestAnimationFrame(updateZoom)
  },
  { passive: true },
)

updateCounters()
refreshBatchSizes()
updateInteractionUi()
updateControls()
updateZoom()
updateMemory()
controlNote.textContent = statusMessage

if (import.meta.hot) {
  import.meta.hot.dispose(() => canvas.destroy())
}
