import {
  aciToRgb,
  CAD_COLOR_BY_BLOCK,
  CAD_COLOR_BY_LAYER,
  parseLayerColor,
  rgbToHex,
  serializeCadColor,
  type CadColorInput,
  type CadSerializedColor,
} from './color'
import {
  setWorkbenchButtonAria,
  workbenchButton,
  workbenchInput,
} from './workbenchControls'
import type { CadWorkbenchLocale } from './workbenchLocale'

const text = {
  en: {
    common: 'Common colors',
    indexed: 'Indexed colors (ACI)',
    rgb: 'True color (RGB)',
    mode: 'Color mode',
    empty: 'No common colors configured.',
    inherit: 'Inheritance',
    byLayer: 'ByLayer',
    byBlock: 'ByBlock',
    unset: 'Default',
    apply: 'Apply',
    cancel: 'Cancel',
    pick: 'Choose color',
    hex: 'Hex color',
    invalid: 'Enter #RGB or #RRGGBB.',
  },
  'zh-CN': {
    common: '常用颜色',
    indexed: '索引颜色（ACI）',
    rgb: '真彩颜色（RGB）',
    mode: '颜色模式',
    empty: '未配置常用颜色。',
    inherit: '继承',
    byLayer: '随图层',
    byBlock: '随块',
    unset: '默认',
    apply: '应用',
    cancel: '取消',
    pick: '选择颜色',
    hex: '十六进制颜色',
    invalid: '请输入 #RGB 或 #RRGGBB。',
  },
} as const

export function normalizeCommonColors(
  colors: readonly CadColorInput[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 250, 252, 254],
): readonly CadSerializedColor[] {
  return [
    ...new Set(
      colors.map((color) =>
        serializeCadColor(parseLayerColor(color, 'Common color')),
      ),
    ),
  ]
}

function colorLabel(
  value: CadSerializedColor | undefined,
  locale: CadWorkbenchLocale,
) {
  const t = text[locale]
  if (value === undefined) return t.unset
  if (value === CAD_COLOR_BY_LAYER) return t.byLayer
  if (value === CAD_COLOR_BY_BLOCK) return t.byBlock
  return typeof value === 'number' ? `ACI ${value}` : value
}

function colorHex(value: CadSerializedColor | undefined) {
  if (typeof value === 'string') return value
  return value && value < CAD_COLOR_BY_LAYER
    ? rgbToHex(aciToRgb(value))
    : undefined
}

interface PickerOptions {
  anchor: HTMLElement
  locale: CadWorkbenchLocale
  label: string
  value: CadSerializedColor | undefined
  commonColors?: readonly CadColorInput[]
  allowInheritance?: boolean
  onChange(value: CadSerializedColor | undefined): void
}

const styles = `
.cad-color-picker {
  box-sizing: border-box;
  width: min(28rem, calc(100% - 2rem)); max-height: calc(100% - 2rem);
  padding: 1rem; margin: auto; overflow: auto; overscroll-behavior: contain;
  color: var(--wa-color-text-normal, CanvasText);
  background: var(--wa-color-surface-raised, Canvas);
  border: 1px solid var(--wa-color-surface-border, GrayText);
  border-radius: var(--wa-border-radius-l, .75rem);
  font: 0.875rem/1.45 system-ui, sans-serif;
  pointer-events: auto;
}
.cad-color-picker::backdrop { background: rgb(0 0 0 / .55); }
.cad-color-picker h2 { margin: 0 0 .75rem; font-size: 1.15rem; }
.cad-color-picker fieldset { border: 0; padding: 0; margin: .75rem 0; min-width: 0; }
.cad-color-picker legend { margin-bottom: .4rem; padding: 0; }
.cad-color-picker-modes, .cad-color-picker-actions { display: flex; flex-wrap: wrap; gap: .4rem; }
.cad-color-picker-actions { justify-content: flex-end; margin-top: .75rem; }
.cad-color-picker-rgb { display: flex; align-items: end; gap: .5rem; margin-top: .75rem; }
.cad-color-picker-rgb input { block-size: 2rem; inline-size: 3rem; }
.cad-color-picker-rgb wa-input { flex: 1; min-inline-size: 0; }
.cad-color-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(1.5rem, 1fr));
  gap: .3rem; max-height: min(14rem, 34vh); padding: .25rem; overflow-y: auto;
}
.cad-color-grid label { position: relative; display: grid; cursor: pointer; }
.cad-color-grid input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: inherit; }
.cad-color-grid span, .cad-color-preview {
  box-sizing: border-box; border: 1px solid #888; border-radius: .2rem;
  background: var(--cad-chip, transparent);
}
.cad-color-grid span { height: 1.5rem; }
.cad-color-grid input:checked + span { box-shadow: inset 0 0 0 2px white, inset 0 0 0 4px black; }
.cad-color-grid input:focus-visible + span { outline: 2px solid currentColor; outline-offset: 1px; }
.cad-color-picker-current { display: flex; align-items: center; gap: .4rem; margin-top: .75rem; }
.cad-color-preview { display: inline-block; width: 1em; height: 1em; vertical-align: -.15em; margin-inline-end: .35em; }
`

let nextDialog = 0

export function openCadColorPicker(options: PickerOptions): void {
  const { anchor, locale, label, value, allowInheritance, onChange } = options
  if (!anchor.isConnected) return
  const doc = anchor.ownerDocument
  const scope = anchor.closest('.cad-workbench-shell, .workbench') ?? doc.body
  if (scope.querySelector(':scope > .cad-color-picker[open]')) return
  const common = normalizeCommonColors(options.commonColors)
  const t = text[locale]
  const dialog = doc.createElement('dialog')
  dialog.className = 'cad-color-picker'
  dialog.lang = locale
  const heading = doc.createElement('h2')
  heading.id = `cad-color-picker-${++nextDialog}`
  heading.textContent = label
  heading.tabIndex = -1
  heading.autofocus = true
  dialog.setAttribute('aria-labelledby', heading.id)
  const style = doc.createElement('style')
  style.textContent = styles
  const modes = doc.createElement('div')
  modes.className = 'cad-color-picker-modes'
  modes.setAttribute('role', 'group')
  modes.setAttribute('aria-label', t.mode)
  const content = doc.createElement('div')
  const current = doc.createElement('div')
  current.className = 'cad-color-picker-current'
  current.setAttribute('role', 'status')
  const actions = doc.createElement('div')
  actions.className = 'cad-color-picker-actions'
  const cancel = workbenchButton(doc, 'outlined')
  cancel.textContent = t.cancel
  const apply = workbenchButton(doc, 'outlined')
  apply.textContent = t.apply
  apply.variant = 'brand'
  actions.append(cancel, apply)
  dialog.append(style, heading, modes, content, current, actions)

  type Mode = 'common' | 'indexed' | 'rgb'
  let mode: Mode =
    value === undefined || common.includes(value) || !colorHex(value)
      ? 'common'
      : typeof value === 'number'
        ? 'indexed'
        : 'rgb'
  let draft = value
  let rgb: HTMLElementTagNameMap['wa-input'] | undefined
  function select(next: CadSerializedColor | undefined) {
    draft = next
    renderPreview()
  }
  function choice() {
    if (mode !== 'rgb' || !rgb) return draft
    try {
      return serializeCadColor(parseLayerColor(rgb.value))
    } catch {
      return undefined
    }
  }
  function renderPreview() {
    const next = choice()
    const preview = doc.createElement('span')
    const hex = colorHex(next)
    preview.className = 'cad-color-preview'
    if (hex) preview.style.setProperty('--cad-chip', hex)
    const invalid = mode === 'rgb' && next === undefined
    current.replaceChildren(
      preview,
      invalid ? t.invalid : colorLabel(next, locale),
    )
    apply.disabled = invalid || (next === undefined && !allowInheritance)
  }
  const modeButtons = new Map<Mode, HTMLElementTagNameMap['wa-button']>()
  for (const name of ['common', 'indexed', 'rgb'] as const) {
    const button = workbenchButton(doc, 'outlined')
    button.textContent = t[name]
    button.addEventListener('click', () => {
      if (mode === name) return
      mode = name
      renderMode()
    })
    modeButtons.set(name, button)
    modes.append(button)
  }
  function renderMode() {
    rgb = undefined
    for (const [name, button] of modeButtons) {
      button.variant = mode === name ? 'brand' : 'neutral'
      setWorkbenchButtonAria(button, 'aria-pressed', String(mode === name))
    }
    if (mode === 'rgb') {
      const editor = workbenchInput(doc)
      rgb = editor
      editor.label = t.hex
      editor.spellcheck = false
      editor.value = colorHex(draft) ?? '#000000'
      const visual = doc.createElement('input')
      visual.type = 'color'
      visual.value = editor.value
      visual.setAttribute('aria-label', t.rgb)
      editor.addEventListener('input', () => {
        const next = choice()
        editor.toggleAttribute('aria-invalid', next === undefined)
        if (typeof next === 'string') {
          visual.value = next
          draft = next
        }
        renderPreview()
      })
      visual.addEventListener('input', () => {
        editor.value = visual.value
        editor.removeAttribute('aria-invalid')
        select(visual.value)
      })
      const row = doc.createElement('div')
      row.className = 'cad-color-picker-rgb'
      row.append(editor, visual)
      content.replaceChildren(row)
    } else {
      const colors =
        mode === 'common'
          ? common
          : Array.from({ length: 255 }, (_, i) => i + 1)
      if (!colors.length) {
        const message = doc.createElement('p')
        message.textContent = t.empty
        content.replaceChildren(message)
      } else {
        const group = doc.createElement('fieldset')
        const legend = doc.createElement('legend')
        legend.textContent = t[mode]
        const grid = doc.createElement('div')
        grid.className = 'cad-color-grid'
        for (const color of colors) {
          const swatch = doc.createElement('label')
          const input = doc.createElement('input')
          const chip = doc.createElement('span')
          const description = colorLabel(color, locale)
          swatch.title = description
          input.type = 'radio'
          input.name = heading.id
          input.checked = draft === color
          input.setAttribute('aria-label', description)
          input.addEventListener('change', () => select(color))
          chip.style.setProperty('--cad-chip', colorHex(color) ?? '')
          swatch.append(input, chip)
          grid.append(swatch)
        }
        group.append(legend, grid)
        content.replaceChildren(group)
        const checked = grid.querySelector<HTMLInputElement>('input:checked')
        if (checked)
          grid.scrollTop =
            checked.offsetTop - grid.offsetTop - grid.clientHeight / 2
      }
    }
    renderPreview()
  }
  if (allowInheritance) {
    const inheritance = doc.createElement('fieldset')
    const legend = doc.createElement('legend')
    legend.textContent = t.inherit
    const buttons = doc.createElement('div')
    buttons.className = 'cad-color-picker-modes'
    for (const inherited of [
      undefined,
      CAD_COLOR_BY_LAYER,
      CAD_COLOR_BY_BLOCK,
    ]) {
      const button = workbenchButton(doc, 'outlined')
      button.textContent = colorLabel(inherited, locale)
      button.addEventListener('click', () => {
        draft = inherited
        if (mode === 'rgb') mode = 'common'
        renderMode()
      })
      buttons.append(button)
    }
    inheritance.append(legend, buttons)
    dialog.insertBefore(inheritance, current)
  }
  cancel.addEventListener('click', () => dialog.close())
  dialog.addEventListener('keydown', (event) => {
    // Drawing shortcuts must not run while the user is editing a color.
    event.stopPropagation()
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault()
      dialog.close()
    }
  })
  apply.addEventListener('click', () => {
    const next = choice()
    if (mode === 'rgb' && next === undefined) return
    dialog.close()
    if (
      next !== value &&
      anchor.isConnected &&
      (allowInheritance || next !== undefined)
    )
      onChange(next)
  })
  dialog.addEventListener('close', () => dialog.remove(), { once: true })
  scope.append(dialog)
  dialog.showModal()
  renderMode()
}

export function createCadColorField(
  doc: Document,
  options: Omit<PickerOptions, 'anchor'> & { disabled?: boolean },
) {
  const { label, locale } = options
  const wrapper = doc.createElement('div')
  const caption = doc.createElement('span')
  caption.textContent = label
  const button = workbenchButton(doc, 'outlined')
  button.disabled = options.disabled ?? false
  button.setAttribute('aria-haspopup', 'dialog')
  wrapper.className = 'cad-inspector-field cad-inspector-color'
  wrapper.append(caption, button)
  const chip = doc.createElement('span')
  chip.setAttribute('aria-hidden', 'true')
  const summary = doc.createElement('span')
  button.append(chip, summary)
  let value: CadSerializedColor | undefined
  let initialized = false
  function sync(next: CadSerializedColor | undefined) {
    if (initialized && next === value) return
    initialized = true
    value = next
    // The same representation stays intact even when ACI and RGB look alike.
    const hex = colorHex(value)
    chip.setAttribute(
      'style',
      `display:inline-block;width:1em;height:1em;vertical-align:-.15em;margin-inline-end:.35em;border:1px solid #888;border-radius:.2em;background:${hex ?? 'transparent'}`,
    )
    const description = colorLabel(value, locale)
    summary.textContent = description
    setWorkbenchButtonAria(
      button,
      'aria-label',
      `${label}: ${description} — ${text[locale].pick}`,
    )
  }
  sync(options.value)
  button.addEventListener('click', () =>
    openCadColorPicker({ ...options, anchor: button, value }),
  )
  return { wrapper, button, sync }
}
