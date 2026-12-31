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
  demoLocaleStorageKey,
  readDemoLocale,
  saveDemoLocale,
  type DemoLocale,
} from './demo/localePreference'
import {
  perfCopy,
  type PerfAction,
  type PerfBatchKey,
  type PerfCopyTextKey,
} from './perf-copy'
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

const PRESET_BATCH_COUNTS = [1_000, 5_000, 10_000, 25_000, 50_000] as const
const INITIAL_VIEWPORT: CadViewport = {
  center: [
    (PERF_WORLD.minX + PERF_WORLD.maxX) / 2,
    (PERF_WORLD.minY + PERF_WORLD.maxY) / 2,
  ],
  zoom: 0.5,
}

const INTERACTIONS = [
  'hover',
  'click',
  'doubleClick',
  'drag',
  'boxSelect',
  'contextMenu',
] as const

type PerfInteractionKey = (typeof INTERACTIONS)[number]
type PerfInteractionState = Record<PerfInteractionKey, boolean>

const DEFAULT_INTERACTION: PerfInteractionState = {
  hover: false,
  click: false,
  doubleClick: false,
  drag: false,
  boxSelect: false,
  contextMenu: false,
}

function isPerfInteractionKey(
  value: string | undefined,
): value is PerfInteractionKey {
  return INTERACTIONS.some((key) => key === value)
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

function getElement<K extends keyof HTMLElementTagNameMap>(
  id: string,
  tag: K,
): HTMLElementTagNameMap[K] {
  const element = document.getElementById(id)
  if (element?.localName !== tag) throw new Error(`Missing ${tag}#${id}`)
  return element as HTMLElementTagNameMap[K]
}

const root = getElement('perf-app', 'div')
root.classList.add('wa-dark')
installCadWebAwesomeTheme(root)

root.innerHTML = `
  <div class="app-shell perf-shell">
    <header class="topbar perf-topbar">
      <a class="brand" href="./index.html" data-copy-label="brandLabel">
        <span class="brand-mark">${icons.brand}</span>
        <span class="brand-name">Cad<span>Canvas</span></span>
        <span class="brand-badge" data-copy="brandBadge"></span>
      </a>
      <nav class="topnav perf-nav" data-copy-label="navigation">
        <a class="toplink" href="./index.html" data-copy="demoLink"></a>
        <a class="toplink is-current" href="./perf.html" aria-current="page" data-copy="performanceLink"></a>
        <a class="toplink" href="./wiki/" data-copy="wikiLink"></a>
        <a
          class="toplink perf-external"
          href="https://www.leaferjs.com/"
          target="_blank"
          rel="noreferrer"
        >
          <span data-copy="leaferLink"></span> ${icons.arrow}
        </a>
      </nav>
      <div class="perf-locale">
        <label for="perf-locale" data-copy="language"></label>
        <select id="perf-locale">
          <option lang="en" value="en">English</option>
          <option lang="zh-CN" value="zh-CN">简体中文</option>
        </select>
      </div>
    </header>

    <main class="perf-main">
      <section class="perf-hero" aria-labelledby="perf-title">
        <div>
          <p class="eyebrow"><span aria-hidden="true"></span><span data-copy="eyebrow"></span></p>
          <h1 id="perf-title"><span data-copy="heading"></span><br class="perf-title-break" /> <em data-copy="headingAccent"></em></h1>
        </div>
        <div class="perf-hero-copy">
          <p data-copy="intro"></p>
          <p data-copy="introInteractions"></p>
        </div>
      </section>

      <section class="perf-controls" data-copy-label="controls">
        <div class="perf-controls-top">
          <div class="perf-actions">
            <wa-button id="add-batch" class="perf-button" variant="brand" appearance="filled-outlined">
              <span slot="start" class="perf-button-icon">${icons.plus}</span>
              <span class="perf-button-copy">
                <strong id="add-action-label"></strong>
                <small data-copy="addDescription"></small>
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
                <strong id="remove-action-label"></strong>
                <small data-copy="removeDescription"></small>
              </span>
            </wa-button>
            <wa-button id="clear-scene" class="perf-button perf-button--ghost" appearance="outlined" disabled>
              <span slot="start" class="perf-button-icon">${icons.clear}</span>
              <span data-copy="clear"></span>
            </wa-button>
          </div>
          <div class="perf-progress" aria-live="polite">
            <span><span data-copy="batch"></span> <strong id="batch-count">000</strong></span>
            <i aria-hidden="true"></i>
            <span id="control-note"></span>
          </div>
        </div>

        <div class="perf-options">
          <div class="perf-option-group perf-quantities" role="group" aria-labelledby="quantity-caption">
            <span class="perf-option-caption" id="quantity-caption" data-copy="quantityCaption"></span>
            <wa-input
                class="perf-number"
                id="add-count"
                 data-copy-input="addInput"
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
               ><span slot="start" aria-hidden="true" data-copy="add"></span></wa-input>
            <wa-input
                class="perf-number"
                id="remove-count"
                 data-copy-input="removeInput"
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
               ><span slot="start" aria-hidden="true" data-copy="remove"></span></wa-input>
            <div class="perf-presets" role="group" data-copy-label="presets">
              ${PRESET_BATCH_COUNTS.map(
                (count) => `<wa-button
                  class="perf-preset"
                  appearance="plain"
                  size="xs"
                  data-batch-preset="${count}"
                  aria-pressed="false"
                >${count / 1_000}k</wa-button>`,
              ).join('')}
            </div>
            <span id="quantity-hint" class="perf-option-hint" role="alert" hidden></span>
          </div>

          <div class="perf-option-group perf-interactions" role="group" aria-labelledby="interaction-caption">
            <span class="perf-option-caption" id="interaction-caption">
              <span data-copy="interactionCaption"></span><small id="interaction-summary"></small>
            </span>
            ${INTERACTIONS.map(
              (key) =>
                `<wa-switch class="perf-switch" size="s" data-interaction="${key}" data-copy="${key}"></wa-switch>`,
            ).join('')}
            <wa-button
              id="clear-interactions"
              class="perf-clear-interactions"
              appearance="outlined"
              size="xs"
              data-copy="clearInteractions"
              disabled
            ></wa-button>
          </div>
        </div>
      </section>

      <section class="perf-grid">
        <div id="perf-stage" class="perf-stage" role="region" data-copy-label="canvasLabel">
          <div class="perf-stage-head">
            <span class="drawing-chip"><i aria-hidden="true"></i><span data-copy="stageChip"></span></span>
            <span class="perf-stage-count"><span id="stage-count">0</span> <span data-copy="entities"></span></span>
          </div>
          <div id="perf-canvas" class="perf-canvas"></div>
          <div id="empty-state" class="perf-empty">
            <span class="perf-empty-mark">${icons.target}</span>
            <strong data-copy="empty"></strong>
            <p id="empty-hint"></p>
          </div>
          <div class="perf-stage-foot">
            <span data-copy="stageHint"></span>
            <span class="zoom-readout"><i aria-hidden="true"></i><span id="perf-zoom">50%</span></span>
          </div>
        </div>

        <aside class="perf-side" data-copy-label="metricsLabel">
          <dl class="perf-metrics">
            <div>
              <dt data-copy="metricCount"></dt>
              <dd id="metric-count">0</dd>
            </div>
            <div>
              <dt data-copy="metricActions"></dt>
              <dd id="metric-actions">0</dd>
            </div>
            <div>
              <dt data-copy="metricRender"></dt>
              <dd><span id="metric-render">—</span><small>ms</small></dd>
            </div>
            <div>
              <dt data-copy="metricPrepare"></dt>
              <dd><span id="metric-prepare">—</span><small>ms</small></dd>
            </div>
          </dl>

          <section class="perf-card perf-run" aria-labelledby="run-title">
            <header>
              <h2 id="run-title" data-copy="runTitle"></h2>
              <wa-badge id="run-badge" pill></wa-badge>
            </header>
            <dl>
              <div>
                <dt data-copy="runAction"></dt>
                <dd id="run-action">—</dd>
              </div>
              <div>
                <dt>CadCanvas.render()</dt>
                <dd id="run-render">—</dd>
              </div>
              <div>
                <dt data-copy="runTotal"></dt>
                <dd id="run-total">—</dd>
              </div>
              <div>
                <dt data-copy="runMemory"></dt>
                <dd id="run-memory">—</dd>
              </div>
            </dl>
          </section>

          <section class="perf-card perf-notes" aria-labelledby="notes-title">
            <header>
              <h2 id="notes-title" data-copy="notesTitle"></h2>
              <span data-copy="info"></span>
            </header>
            <ul>
              <li id="notes-add"></li>
              <li id="notes-remove"></li>
              <li id="notes-interaction"></li>
              <li id="notes-timing"></li>
            </ul>
          </section>
        </aside>
      </section>
    </main>
  </div>
`

const canvasHost = getElement('perf-canvas', 'div')
const stageHost = getElement('perf-stage', 'div')
const addButton = getElement('add-batch', 'wa-button')
const deleteButton = getElement('delete-batch', 'wa-button')
const clearButton = getElement('clear-scene', 'wa-button')
const addActionLabel = getElement('add-action-label', 'strong')
const removeActionLabel = getElement('remove-action-label', 'strong')
const localeInput = getElement('perf-locale', 'select')
const emptyState = getElement('empty-state', 'div')
const emptyHint = getElement('empty-hint', 'p')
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
const notesAdd = getElement('notes-add', 'li')
const notesRemove = getElement('notes-remove', 'li')
const notesInteraction = getElement('notes-interaction', 'li')
const notesTiming = getElement('notes-timing', 'li')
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
let locale: DemoLocale = readDemoLocale()
let copy = perfCopy[locale]

type PerfStatus =
  | { kind: 'ready' }
  | { kind: 'running' | 'complete'; action: PerfAction; count: number }
  | { kind: 'preset'; count: number }
  | { kind: 'failed'; details: string }

interface PerfResult {
  action: PerfAction
  batchCount: number
  renderMs: number
  prepareMs: number
  totalMs: number
  memoryMb: number | null
}

let status: PerfStatus = { kind: 'ready' }
let lastResult: PerfResult | null = null
const initialMemoryMb = getMemoryMb()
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
  if (value >= 100) return formatCount(Math.round(value))
  return formatDecimal(value)
}

function formatDecimal(value: number): string {
  return value.toLocaleString(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

function formatCount(value: number): string {
  return value.toLocaleString(locale)
}

function updateLocalizedCopy(): void {
  document.documentElement.lang = locale
  document.title = copy.pageTitle
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute('content', copy.description)
  localeInput.value = locale

  for (const element of root.querySelectorAll<HTMLElement>('[data-copy]')) {
    element.textContent = copy[element.dataset.copy as PerfCopyTextKey]
  }
  for (const element of root.querySelectorAll<HTMLElement>(
    '[data-copy-label]',
  )) {
    element.setAttribute(
      'aria-label',
      copy[element.dataset.copyLabel as PerfCopyTextKey],
    )
  }
  for (const element of root.querySelectorAll<HTMLElement>(
    '[data-copy-input]',
  )) {
    element.setAttribute(
      'label',
      copy[element.dataset.copyInput as PerfCopyTextKey],
    )
  }
  // These two strings are fixed translations containing only trusted <code> markup.
  notesInteraction.innerHTML = copy.notesInteraction
  notesTiming.innerHTML = copy.notesTiming(
    formatCount(PERF_MIN_BATCH_SIZE),
    formatCount(PERF_MAX_BATCH_SIZE),
  )
}

function updateLocale(nextLocale: DemoLocale): void {
  locale = nextLocale
  copy = perfCopy[locale]
  updateLocalizedCopy()
  updateCounters()
  updateQuantityUi()
  updateInteractionUi()
  updateControls()
  updateZoom()
  updateResult()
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

function updateQuantityUi(): void {
  const addLabel = formatCount(batchSizes.add)
  const removeLabel = formatCount(batchSizes.remove)
  const addAction = copy.action('add', addLabel)
  addActionLabel.textContent = addAction
  removeActionLabel.textContent = copy.action('remove', removeLabel)
  emptyHint.textContent = copy.emptyHint(addAction)
  notesAdd.textContent = copy.notesAdd(addLabel)
  notesRemove.textContent = copy.notesRemove(removeLabel)

  const bothValid = invalidBatchKeys.size === 0
  for (const button of presetButtons) {
    const preset = Number(button.dataset.batchPreset)
    const label = copy.presetLabel(`${preset / 1_000}k`, formatCount(preset))
    const pressed =
      bothValid && batchSizes.add === preset && batchSizes.remove === preset
    button.setAttribute('aria-label', label)
    button.title = label
    button.setAttribute('aria-pressed', String(pressed))
    button.appearance = pressed ? 'filled' : 'plain'
    button.variant = pressed ? 'brand' : 'neutral'
  }

  const invalidKey = invalidBatchKeys.has('add')
    ? 'add'
    : invalidBatchKeys.has('remove')
      ? 'remove'
      : null
  quantityHint.hidden = invalidKey === null
  quantityHint.textContent =
    invalidKey === null
      ? ''
      : copy.invalidQuantity(
          invalidKey,
          formatCount(PERF_MIN_BATCH_SIZE),
          formatCount(PERF_MAX_BATCH_SIZE),
        )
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
  updateQuantityUi()
  updateControls()
}

function updateInteractionUi(): void {
  for (const input of interactionInputs) {
    const key = input.dataset.interaction
    if (isPerfInteractionKey(key)) input.checked = interactionState[key]
  }
  const activeKeys = INTERACTIONS.filter((key) => interactionState[key])
  interactionSummary.textContent =
    activeKeys.length === 0
      ? copy.interactionsOff
      : activeKeys.length === INTERACTIONS.length
        ? copy.interactionsOn
        : copy.activeInteractions(formatCount(activeKeys.length))
  clearInteractionsButton.disabled = activeKeys.length === 0
  stageHost.classList.toggle('is-interactive', activeKeys.length > 0)
  stageHost.dataset.interactions =
    activeKeys.length === 0 ? 'none' : activeKeys.join(',')
}

function applyCanvasInteractions(): void {
  const options: CadInteractionOptions = { ...interactionState }
  canvas.setInteractionOptions(options)
  updateInteractionUi()
}

function getStatusText(): string {
  switch (status.kind) {
    case 'ready':
      return copy.ready
    case 'preset':
      return copy.presetApplied(formatCount(status.count))
    case 'running':
      return copy.running(status.action, formatCount(status.count))
    case 'complete':
      return copy.complete(status.action, formatCount(status.count))
    case 'failed':
      return copy.failed(status.details)
  }
}

function updateControls(): void {
  addButton.disabled = busy || invalidBatchKeys.has('add')
  deleteButton.disabled =
    busy ||
    invalidBatchKeys.has('remove') ||
    currentCount === 0 ||
    currentCount < batchSizes.remove
  clearButton.disabled = busy || currentCount === 0
  controlNote.textContent = getStatusText()
}

function updateZoom(): void {
  zoomReadout.textContent = canvas.getViewport().zoom.toLocaleString(locale, {
    style: 'percent',
  })
}

function updateResult(): void {
  const memoryMb = lastResult ? lastResult.memoryMb : initialMemoryMb
  runMemory.textContent =
    memoryMb === null ? copy.memoryUnavailable : `${formatDecimal(memoryMb)} MB`
  if (!lastResult) {
    runBadge.textContent = copy.runWaiting
    return
  }
  const { action, batchCount, renderMs, prepareMs, totalMs } = lastResult
  runBadge.textContent = copy[action]
  runBadge.variant =
    action === 'add' ? 'success' : action === 'remove' ? 'danger' : 'neutral'
  runActionLabel.textContent = copy.action(action, formatCount(batchCount))
  runRender.textContent = `${formatMs(renderMs)} ms`
  runTotal.textContent = `${formatMs(totalMs)} ms`
  metricRender.textContent = formatMs(renderMs)
  metricPrepare.textContent = formatMs(prepareMs)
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
  status = { kind: 'running', action, count: batchCount }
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
    lastResult = {
      action,
      batchCount,
      renderMs,
      prepareMs,
      totalMs,
      memoryMb: getMemoryMb(),
    }
    status = { kind: 'complete', action, count: batchCount }
    updateResult()
  } catch (error) {
    status = {
      kind: 'failed',
      details: error instanceof Error ? error.message : String(error),
    }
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
    status = { kind: 'preset', count: preset }
    refreshBatchSizes()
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
  for (const key of INTERACTIONS) interactionState[key] = false
  applyCanvasInteractions()
})

canvasHost.addEventListener(
  'wheel',
  () => {
    requestAnimationFrame(updateZoom)
  },
  { passive: true },
)

localeInput.addEventListener('change', () => {
  const selected = localeInput.value
  if (selected !== 'en' && selected !== 'zh-CN') return
  saveDemoLocale(selected)
  updateLocale(selected)
})

function syncLocale(): void {
  const preference = readDemoLocale()
  if (preference !== locale) updateLocale(preference)
}

window.addEventListener('pageshow', syncLocale)
window.addEventListener('languagechange', syncLocale)
function syncStoredLocale(event: StorageEvent): void {
  if (event.key === demoLocaleStorageKey || event.key === null) syncLocale()
}
window.addEventListener('storage', syncStoredLocale)

updateLocale(locale)

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener('pageshow', syncLocale)
    window.removeEventListener('languagechange', syncLocale)
    window.removeEventListener('storage', syncStoredLocale)
    canvas.destroy()
  })
}
