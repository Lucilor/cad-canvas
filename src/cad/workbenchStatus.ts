import '@awesome.me/webawesome/dist/components/slider/slider.js'
import type { CadCanvas } from './CadCanvas'
import type { CadBounds } from './geometry'
import { MAX_CAD_ZOOM, MIN_CAD_ZOOM } from './viewport'
import type { CadWorkbenchLocale } from './workbenchLocale'
import { createCadMenuIcon } from './workbenchMenuIcons'
import {
  setWorkbenchButtonAria,
  workbenchButton,
  workbenchOption,
  workbenchSelect,
} from './workbenchControls'

const presets = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4]
const zoomStep = 1.25
const sliderMax = 1000
const logMin = Math.log(MIN_CAD_ZOOM)
const logSpan = Math.log(MAX_CAD_ZOOM) - logMin

export function cadZoomToSlider(zoom: number): number {
  return Math.round(((Math.log(zoom) - logMin) / logSpan) * sliderMax)
}

export function cadSliderToZoom(value: number): number {
  if (value <= 0) return MIN_CAD_ZOOM
  if (value >= sliderMax) return MAX_CAD_ZOOM
  return Math.exp(logMin + (value / sliderMax) * logSpan)
}

export function mountCadWorkbenchStatus(
  root: HTMLElement,
  host: HTMLElement,
  canvas: CadCanvas,
  getBounds: () => CadBounds | null,
  initialLocale: CadWorkbenchLocale,
  report: (error: unknown) => void,
) {
  const doc = root.ownerDocument
  const abort = new AbortController()
  const { signal } = abort
  const coordinates = doc.createElement('span')
  const coordinateText = doc.createElement('span')
  const mode = button('mode', 'select-all')
  const modeText = doc.createElement('span')
  const objectSnap = button('object-snap', 'snap')
  const objectSnapText = doc.createElement('span')
  const ortho = button('ortho', 'ortho')
  const orthoText = doc.createElement('span')
  const size = doc.createElement('span')
  const sizeText = doc.createElement('span')
  const fit = button('fit', 'fit')
  const zoom = doc.createElement('div')
  const preset = workbenchSelect(doc)
  preset.size = 'xs'
  const minus = button('minus', 'zoom-out')
  const slider = doc.createElement('wa-slider')
  slider.size = 'xs'
  const plus = button('plus', 'zoom-in')
  const options = presets.map((level) =>
    workbenchOption(doc, String(level), ''),
  )
  let locale = initialLocale
  let number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  let coordinate = createCoordinateFormatter(locale)
  let percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 1,
  })
  let pointer: { x: number; y: number } | undefined
  let bounds: CadBounds | null = null
  let pending = false

  root.hidden = true
  root.className = 'cad-workbench-status'
  root.setAttribute('role', 'toolbar')
  root.setAttribute('focusgroup', 'toolbar wrap')
  coordinates.className = 'cad-workbench-status-coordinates'
  size.className = 'cad-workbench-status-size'
  zoom.className = 'cad-workbench-status-zoom'
  zoom.setAttribute('role', 'group')
  icon(coordinates, 'pointer')
  icon(size, 'dimensions')
  coordinates.append(coordinateText)
  mode.append(modeText)
  objectSnap.append(objectSnapText)
  setWorkbenchButtonAria(objectSnap, 'aria-keyshortcuts', 'F3')
  ortho.append(orthoText)
  setWorkbenchButtonAria(ortho, 'aria-keyshortcuts', 'F8')
  size.append(sizeText)
  slider.min = 0
  slider.max = sliderMax
  slider.setAttribute('focusgroup', 'none')
  preset.setAttribute('focusgroup', 'none')
  preset.append(...options)
  zoom.append(preset, minus, slider, plus)
  root.append(coordinates, mode, objectSnap, ortho, size, fit, zoom)

  function t(zh: string, en: string): string {
    return locale === 'zh-CN' ? zh : en
  }
  function icon(node: HTMLElement, key: string, slot?: string) {
    const item = createCadMenuIcon(doc, key)
    if (item) {
      if (slot) item.setAttribute('slot', slot)
      node.append(item)
    }
  }
  function button(key: string, symbol: string) {
    const node = workbenchButton(doc)
    node.className = `cad-workbench-status-${key}`
    icon(node, symbol, 'start')
    return node
  }
  function label(node: HTMLElementTagNameMap['wa-button'], text: string) {
    setWorkbenchButtonAria(node, 'aria-label', text)
    node.title = text
  }
  function createCoordinateFormatter(locale: CadWorkbenchLocale) {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  }
  function updateCoordinates() {
    let text = 'X —  Y —'
    if (pointer) {
      const rect = host.getBoundingClientRect()
      if (
        pointer.x >= rect.left &&
        pointer.x <= rect.right &&
        pointer.y >= rect.top &&
        pointer.y <= rect.bottom
      ) {
        const [x, y] = canvas.screenToCad({
          x: pointer.x - rect.left,
          y: pointer.y - rect.top,
        })
        text = `X ${coordinate.format(x)}  Y ${coordinate.format(y)}`
      }
    }
    if (coordinateText.textContent !== text) coordinateText.textContent = text
  }
  function updateSize() {
    sizeText.textContent = bounds
      ? `${number.format(bounds.maxX - bounds.minX)} × ${number.format(bounds.maxY - bounds.minY)}`
      : '— × —'
    setWorkbenchButtonAria(fit, 'aria-disabled', String(bounds === null))
  }
  function refreshBounds() {
    bounds = getBounds()
    updateSize()
  }
  function scheduleBounds() {
    if (root.hidden || pending) return
    pending = true
    queueMicrotask(() => {
      pending = false
      if (!signal.aborted && !root.hidden) refreshBounds()
    })
  }
  function updateMode() {
    const multi = canvas.getSelectionMode() === 'multiple'
    modeText.textContent = multi
      ? t('多选', 'Multi-select')
      : t('单选', 'Single-select')
    setWorkbenchButtonAria(mode, 'aria-pressed', String(multi))
  }
  function updateDraftingModes() {
    setWorkbenchButtonAria(
      objectSnap,
      'aria-pressed',
      String(canvas.getObjectSnapEnabled()),
    )
    setWorkbenchButtonAria(
      ortho,
      'aria-pressed',
      String(canvas.getOrthoEnabled()),
    )
  }
  function updateZoom() {
    const level = canvas.getViewport().zoom
    const text = percent.format(level)
    const isPreset = presets.includes(level)
    preset.placeholder = text
    preset.value = isPreset ? String(level) : null
    slider.value = cadZoomToSlider(level)
    setWorkbenchButtonAria(
      minus,
      'aria-disabled',
      String(level <= MIN_CAD_ZOOM),
    )
    setWorkbenchButtonAria(plus, 'aria-disabled', String(level >= MAX_CAD_ZOOM))
  }
  function setZoom(level: number) {
    if (Number.isFinite(level) && level > 0)
      canvas.setViewport({ ...canvas.getViewport(), zoom: level })
  }
  function action(node: HTMLElementTagNameMap['wa-button'], run: () => void) {
    node.addEventListener(
      'click',
      () => {
        if (node.getAttribute('aria-disabled') === 'true') return
        try {
          run()
        } catch (error) {
          report(error)
        }
      },
      { signal },
    )
  }
  action(mode, () =>
    canvas.setSelectionMode(
      canvas.getSelectionMode() === 'multiple' ? 'single' : 'multiple',
    ),
  )
  action(objectSnap, () =>
    canvas.setObjectSnapEnabled(!canvas.getObjectSnapEnabled()),
  )
  action(ortho, () => canvas.setOrthoEnabled(!canvas.getOrthoEnabled()))
  action(fit, () => canvas.fitToView())
  action(minus, () => setZoom(canvas.getViewport().zoom / zoomStep))
  action(plus, () => setZoom(canvas.getViewport().zoom * zoomStep))
  preset.addEventListener('change', () => setZoom(Number(preset.value)), {
    signal,
  })
  slider.addEventListener(
    'input',
    () => setZoom(cadSliderToZoom(slider.value)),
    { signal },
  )
  host.addEventListener(
    'pointermove',
    ({ clientX: x, clientY: y }) => {
      if (root.hidden) return
      pointer = { x, y }
      updateCoordinates()
    },
    { signal, passive: true },
  )
  host.addEventListener(
    'pointerleave',
    () => {
      pointer = undefined
      if (!root.hidden) updateCoordinates()
    },
    { signal, passive: true },
  )
  const listeners = [
    canvas.on('selectionModeChange', () => {
      if (!root.hidden) updateMode()
    }),
    canvas.on('draftingChange', () => {
      if (!root.hidden) updateDraftingModes()
    }),
    canvas.on('viewportChange', () => {
      if (root.hidden) return
      updateCoordinates()
      updateZoom()
    }),
    ...(
      [
        'entitiesChange',
        'documentChange',
        'layersChange',
        'blocksChange',
        'dragEnd',
      ] as const
    ).map((event) => canvas.on(event, scheduleBounds)),
  ]
  function setLocale(next: CadWorkbenchLocale) {
    locale = next
    number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
    coordinate = createCoordinateFormatter(locale)
    percent = new Intl.NumberFormat(locale, {
      style: 'percent',
      maximumFractionDigits: 1,
    })
    root.setAttribute('aria-label', t('画布状态栏', 'Canvas status bar'))
    coordinates.title = t(
      '当前坐标（图纸单位）',
      'Current coordinates (drawing units)',
    )
    size.title = t(
      '可见图纸大小（图纸单位）',
      'Visible drawing size (drawing units)',
    )
    label(mode, t('多选模式', 'Multi-select mode'))
    objectSnapText.textContent = t('对象捕捉', 'Object Snap')
    objectSnap.title = `${objectSnapText.textContent} (F3)`
    orthoText.textContent = t('正交模式', 'Ortho')
    ortho.title = `${orthoText.textContent} (F8)`
    label(fit, t('适应视图', 'Fit to view'))
    zoom.setAttribute('aria-label', t('缩放控制', 'Zoom controls'))
    preset.label = t('缩放比例', 'Zoom level')
    preset.title = preset.label
    label(minus, t('缩小', 'Zoom out'))
    slider.label = t('缩放滑块', 'Zoom slider')
    slider.title = slider.label
    slider.valueFormatter = (value) => percent.format(cadSliderToZoom(value))
    label(plus, t('放大', 'Zoom in'))
    for (const [index, option] of options.entries())
      option.textContent = percent.format(presets[index])
    if (!root.hidden) {
      updateCoordinates()
      updateSize()
      updateMode()
      updateZoom()
    }
  }
  setLocale(locale)
  return {
    setLocale,
    setVisible(visible: boolean) {
      if (root.hidden === !visible) return
      root.hidden = !visible
      pointer = undefined
      if (visible) {
        refreshBounds()
        updateCoordinates()
        updateMode()
        updateDraftingModes()
        updateZoom()
      }
    },
    destroy() {
      abort.abort()
      for (const dispose of listeners) dispose()
    },
  }
}
