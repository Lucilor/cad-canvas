import type { CadCanvas } from './CadCanvas'
import type {
  CadContextMenuActionContext,
  CadContextMenuButton,
  CadContextMenuContext,
  CadContextMenuLabel,
  CadContextMenuPredicate,
} from './contextMenu'
import type { CadPoint, CadScreenPoint } from './types'

/** A keyboard shortcut expressed as options instead of a string. */
export interface CadShortcutOptions {
  key: string
  ctrl?: boolean
  meta?: boolean
  alt?: boolean
  shift?: boolean
}

/** Accepts strings such as `Shift+H`, `Ctrl+Shift+G`, or `Escape`. */
export type CadShortcutInput = string | CadShortcutOptions

/** A validated shortcut and the text shown next to its context-menu item. */
export interface CadResolvedShortcut {
  readonly key: string
  readonly ctrl: boolean
  readonly meta: boolean
  readonly alt: boolean
  readonly shift: boolean
  readonly label: string
  readonly signature: string
}

/** Context passed to an action invoked from the entity context menu. */
export interface CadActionMenuContext extends CadContextMenuActionContext {
  source: 'contextMenu'
}

/** Context passed to an action invoked from the keyboard. */
export interface CadShortcutActionContext {
  source: 'shortcut'
  canvas: CadCanvas
  selectedIds: string[]
  targetIds: string[]
  originalEvent: KeyboardEvent
  point?: CadPoint
  screenPoint?: CadScreenPoint
}

export type CadActionContext = CadActionMenuContext | CadShortcutActionContext

export type CadActionLabel = string | ((context: CadActionContext) => string)

export type CadActionPredicate =
  boolean | ((context: CadActionContext) => boolean)

/**
 * Per-menu presentation overrides for an action. Accepts the same display and
 * visibility parameters as `registerContextMenuButton` (minus `id` and
 * `action`, which belong to the action itself). `disabled` here only affects
 * the menu entry; the top-level action `disabled` also guards its shortcut.
 */
export interface CadActionContextMenuConfig {
  label?: CadContextMenuLabel
  icon?: string
  danger?: boolean
  disabled?: CadContextMenuPredicate
  hidden?: CadContextMenuPredicate
  visible?: CadContextMenuPredicate
}

/**
 * An action that can be bound to a keyboard shortcut and/or added to the
 * entity context menu. Only actions with a truthy `contextMenu` appear in menus.
 */
export interface CadActionConfig {
  id: string
  /** May be async. Returned promises are observed and errors are logged. */
  action: (context: CadActionContext) => void | Promise<void>
  /** Menu label (or a label provider for dynamic labels). Defaults to id. */
  label?: CadActionLabel
  /** Leading menu icon. */
  icon?: string
  /** Renders the menu item with the danger style. */
  danger?: boolean
  /** Shortcut input, or false/null to explicitly disable one. */
  shortcut?: CadShortcutInput | false | null
  /**
   * Include the action in the context menu. `true` uses the top-level
   * `label`/`icon`/`danger`/`disabled`/`hidden`/`visible` values; an object
   * turns the menu entry on and may override any of those parameters with the
   * same semantics as `registerContextMenuButton`. Defaults to false.
   */
  contextMenu?: boolean | CadActionContextMenuConfig
  disabled?: CadActionPredicate
  hidden?: CadActionPredicate
  /** Menu visibility: only `true` shows the action's menu entry. Defaults to true. */
  visible?: CadActionPredicate
}

/** A registered action together with its normalized shortcut. */
export interface CadRegisteredAction {
  readonly config: CadActionConfig
  readonly shortcut?: CadResolvedShortcut
}

const MODIFIER_ALIASES: Readonly<
  Record<string, 'ctrl' | 'meta' | 'alt' | 'shift'>
> = {
  ctrl: 'ctrl',
  control: 'ctrl',
  meta: 'meta',
  cmd: 'meta',
  command: 'meta',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
}

const MODIFIER_KEY_NAMES = new Set([
  'control',
  'ctrl',
  'shift',
  'alt',
  'option',
  'altgraph',
  'meta',
  'cmd',
  'command',
  'win',
  'windows',
  'super',
  'os',
])

const KEY_ALIASES: Readonly<Record<string, string>> = {
  esc: 'Escape',
  escape: 'Escape',
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  del: 'Delete',
  insert: 'Insert',
  ins: 'Insert',
  space: ' ',
  spacebar: ' ',
  arrowup: 'ArrowUp',
  up: 'ArrowUp',
  arrowdown: 'ArrowDown',
  down: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  left: 'ArrowLeft',
  arrowright: 'ArrowRight',
  right: 'ArrowRight',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  clear: 'Clear',
  help: 'Help',
  printscreen: 'PrintScreen',
  pause: 'Pause',
  scrolllock: 'ScrollLock',
  numlock: 'NumLock',
  capslock: 'CapsLock',
  contextmenu: 'ContextMenu',
  plus: '+',
  add: '+',
  minus: '-',
  comma: ',',
  period: '.',
  slash: '/',
  backslash: '\\',
  semicolon: ';',
  quote: "'",
  backquote: '`',
  bracketleft: '[',
  bracketright: ']',
  equal: '=',
}

const MODIFIER_ORDER = ['ctrl', 'shift', 'alt', 'meta'] as const
const MODIFIER_LABELS: Readonly<
  Record<(typeof MODIFIER_ORDER)[number], string>
> = {
  ctrl: 'Ctrl',
  shift: 'Shift',
  alt: 'Alt',
  meta: 'Meta',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAsciiLetter(value: string): boolean {
  return value.length === 1 && /^[a-z]$/i.test(value)
}

function normalizeKey(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new TypeError(`${label} key must be a string`)
  }
  if (value === ' ') return ' '
  const token = value.trim()
  if (!token) throw new TypeError(`${label} key must be a non-empty string`)
  const lower = token.toLowerCase()
  if (MODIFIER_KEY_NAMES.has(lower)) {
    throw new TypeError(`${label} key must be a non-modifier key`)
  }
  const alias = KEY_ALIASES[lower]
  if (alias !== undefined) return alias
  const functionKey = /^f([1-9]|1[0-9]|2[0-4])$/.exec(lower)
  if (functionKey) return `F${functionKey[1]}`
  if (isAsciiLetter(token)) return token.toUpperCase()
  if ([...token].length === 1) return token
  throw new TypeError(`${label} has an unknown key "${token}"`)
}

function shortcutSignature(
  key: string,
  ctrl: boolean,
  meta: boolean,
  alt: boolean,
  shift: boolean,
): string {
  return `${key.toLowerCase()}|${ctrl ? 1 : 0}${meta ? 1 : 0}${alt ? 1 : 0}${shift ? 1 : 0}`
}

/**
 * Validates a shortcut input and returns its canonical key, modifier flags and
 * display label. Key matching follows `KeyboardEvent.key`, not `event.code`.
 */
export function resolveCadShortcut(
  input: CadShortcutInput,
  label = 'Shortcut',
): CadResolvedShortcut {
  const flags = { ctrl: false, meta: false, alt: false, shift: false }
  let rawKey: unknown

  if (typeof input === 'string') {
    const parts = input.split('+').map((part) => part.trim())
    rawKey = parts.pop()
    for (const part of parts) {
      if (!part) throw new TypeError(`${label} has an empty modifier`)
      const flag = MODIFIER_ALIASES[part.toLowerCase()]
      if (!flag)
        throw new TypeError(`${label} has an unknown modifier "${part}"`)
      if (flags[flag])
        throw new TypeError(`${label} repeats the ${part} modifier`)
      flags[flag] = true
    }
  } else if (isRecord(input)) {
    rawKey = input.key
    for (const flag of MODIFIER_ORDER) {
      const value = input[flag]
      if (value === undefined) continue
      if (typeof value !== 'boolean') {
        throw new TypeError(`${label} "${flag}" must be a boolean`)
      }
      flags[flag] = value
    }
  } else {
    throw new TypeError(`${label} must be a key string or options object`)
  }

  const key = normalizeKey(rawKey, label)
  const displayKey = key === ' ' ? 'Space' : key
  const text = MODIFIER_ORDER.filter((flag) => flags[flag])
    .map((flag) => MODIFIER_LABELS[flag])
    .concat(displayKey)
    .join('+')

  return {
    key,
    ...flags,
    label: text,
    signature: shortcutSignature(
      key,
      flags.ctrl,
      flags.meta,
      flags.alt,
      flags.shift,
    ),
  }
}

function isPredicate(value: unknown): value is CadActionPredicate {
  return typeof value === 'boolean' || typeof value === 'function'
}

function normalizeActionMenuConfig(
  input: Record<string, unknown>,
  name: string,
): CadActionContextMenuConfig {
  const config: CadActionContextMenuConfig = {}
  if (input.label !== undefined) {
    if (typeof input.label !== 'string' && typeof input.label !== 'function') {
      throw new TypeError(`${name} label must be a string or a function`)
    }
    if (typeof input.label === 'string' && !input.label.trim()) {
      throw new TypeError(`${name} label must not be empty`)
    }
    config.label = input.label as CadContextMenuLabel
  }
  if (input.icon !== undefined) {
    if (typeof input.icon !== 'string') {
      throw new TypeError(`${name} icon must be a string`)
    }
    config.icon = input.icon
  }
  if (input.danger !== undefined) {
    if (typeof input.danger !== 'boolean') {
      throw new TypeError(`${name} danger must be a boolean`)
    }
    config.danger = input.danger
  }
  for (const key of ['disabled', 'hidden', 'visible'] as const) {
    const value = input[key]
    if (value !== undefined && !isPredicate(value)) {
      throw new TypeError(`${name} ${key} must be a boolean or a function`)
    }
    if (value !== undefined) {
      config[key] = value as CadContextMenuPredicate
    }
  }
  return config
}

function normalizeActionConfig(input: CadActionConfig): CadActionConfig {
  if (!isRecord(input))
    throw new TypeError('CadCanvas action must be an object')
  if (typeof input.id !== 'string' || !input.id.trim()) {
    throw new TypeError('CadCanvas action id must be a non-empty string')
  }
  const id = input.id.trim()
  const name = `CadCanvas action "${id}"`
  if (typeof input.action !== 'function') {
    throw new TypeError(`${name} must provide an action function`)
  }
  if (
    input.label !== undefined &&
    typeof input.label !== 'string' &&
    typeof input.label !== 'function'
  ) {
    throw new TypeError(`${name} label must be a string or a function`)
  }
  if (typeof input.label === 'string' && !input.label.trim()) {
    throw new TypeError(`${name} label must not be empty`)
  }
  if (input.icon !== undefined && typeof input.icon !== 'string') {
    throw new TypeError(`${name} icon must be a string`)
  }
  if (input.danger !== undefined && typeof input.danger !== 'boolean') {
    throw new TypeError(`${name} danger must be a boolean`)
  }
  if (input.disabled !== undefined && !isPredicate(input.disabled)) {
    throw new TypeError(`${name} disabled must be a boolean or a function`)
  }
  if (input.hidden !== undefined && !isPredicate(input.hidden)) {
    throw new TypeError(`${name} hidden must be a boolean or a function`)
  }
  if (input.visible !== undefined && !isPredicate(input.visible)) {
    throw new TypeError(`${name} visible must be a boolean or a function`)
  }

  const config: CadActionConfig = { id, action: input.action }
  if (input.label !== undefined) config.label = input.label
  if (input.icon !== undefined) config.icon = input.icon
  if (input.danger !== undefined) config.danger = input.danger
  if (input.contextMenu === true || input.contextMenu === false) {
    config.contextMenu = input.contextMenu
  } else if (input.contextMenu === undefined) {
    config.contextMenu = false
  } else if (isRecord(input.contextMenu)) {
    config.contextMenu = normalizeActionMenuConfig(
      input.contextMenu,
      `${name} contextMenu`,
    )
  } else {
    throw new TypeError(
      `${name} contextMenu must be a boolean or an options object`,
    )
  }
  if (input.disabled !== undefined) config.disabled = input.disabled
  if (input.hidden !== undefined) config.hidden = input.hidden
  if (input.visible !== undefined) config.visible = input.visible
  if (
    input.shortcut !== undefined &&
    input.shortcut !== null &&
    input.shortcut !== false
  ) {
    resolveCadShortcut(input.shortcut, `${name} shortcut`)
    config.shortcut =
      typeof input.shortcut === 'object'
        ? { ...input.shortcut }
        : input.shortcut
  }
  return config
}

function cloneActionConfig(config: CadActionConfig): CadActionConfig {
  const clone: CadActionConfig = { id: config.id, action: config.action }
  if (config.label !== undefined) clone.label = config.label
  if (config.icon !== undefined) clone.icon = config.icon
  if (config.danger !== undefined) clone.danger = config.danger
  if (typeof config.contextMenu === 'object') {
    clone.contextMenu = { ...config.contextMenu }
  } else if (config.contextMenu !== undefined) {
    clone.contextMenu = config.contextMenu
  }
  if (config.disabled !== undefined) clone.disabled = config.disabled
  if (config.hidden !== undefined) clone.hidden = config.hidden
  if (config.visible !== undefined) clone.visible = config.visible
  if (config.shortcut !== undefined) {
    clone.shortcut =
      typeof config.shortcut === 'object' && config.shortcut !== null
        ? { ...config.shortcut }
        : config.shortcut
  }
  return clone
}

function evaluate(
  predicate: CadActionPredicate | undefined,
  fallback: boolean,
  context: CadActionContext,
): boolean {
  if (predicate === undefined) return fallback
  return typeof predicate === 'function' ? predicate(context) : predicate
}

function menuActionContext(
  context: CadContextMenuContext,
): CadActionMenuContext {
  const candidate = context as Partial<CadContextMenuActionContext>
  const close = candidate.close
  return {
    ...context,
    source: 'contextMenu',
    close:
      typeof close === 'function'
        ? () => {
            close()
          }
        : () => {},
  }
}

interface CadActionEntry extends CadRegisteredAction {
  readonly signature?: string
}

/**
 * Stores action configurations, resolves their shortcuts and converts
 * context-menu-enabled actions into CadCanvas context-menu buttons.
 */
export class CadActionRegistry {
  private readonly actions = new Map<string, CadActionEntry>()
  private readonly shortcuts = new Map<string, string>()

  /**
   * Registers an action. The returned dispose function only removes this exact
   * registration, so a stale disposer can't remove a later replacement.
   */
  register(input: CadActionConfig): () => boolean {
    const config = normalizeActionConfig(input)
    const name = `CadCanvas action "${config.id}"`
    if (this.actions.has(config.id)) {
      throw new RangeError(`${name} is already registered`)
    }

    let shortcut: CadResolvedShortcut | undefined
    if (
      config.shortcut !== undefined &&
      config.shortcut !== null &&
      config.shortcut !== false
    ) {
      shortcut = resolveCadShortcut(config.shortcut, `${name} shortcut`)
      const owner = this.shortcuts.get(shortcut.signature)
      if (owner !== undefined) {
        throw new RangeError(
          `CadCanvas shortcut "${shortcut.label}" is already assigned to action "${owner}"`,
        )
      }
    }

    const entry: CadActionEntry = shortcut
      ? { config, shortcut, signature: shortcut.signature }
      : { config }
    this.actions.set(config.id, entry)
    if (shortcut) this.shortcuts.set(shortcut.signature, config.id)

    return () => {
      if (this.actions.get(config.id) !== entry) return false
      this.actions.delete(config.id)
      if (shortcut && this.shortcuts.get(shortcut.signature) === config.id) {
        this.shortcuts.delete(shortcut.signature)
      }
      return true
    }
  }

  unregister(id: string): boolean {
    if (typeof id !== 'string') return false
    const key = id.trim()
    const entry = this.actions.get(key)
    if (!entry) return false
    this.actions.delete(key)
    if (
      entry.shortcut &&
      this.shortcuts.get(entry.shortcut.signature) === key
    ) {
      this.shortcuts.delete(entry.shortcut.signature)
    }
    return true
  }

  has(id: string): boolean {
    return typeof id === 'string' && this.actions.has(id.trim())
  }

  get(id: string): CadActionConfig | undefined {
    if (typeof id !== 'string') return undefined
    const entry = this.actions.get(id.trim())
    return entry ? cloneActionConfig(entry.config) : undefined
  }

  list(): CadActionConfig[] {
    return [...this.actions.values()].map((entry) =>
      cloneActionConfig(entry.config),
    )
  }

  /** Returns the registered action whose shortcut matches a keyboard event. */
  matchShortcut(event: KeyboardEvent): CadRegisteredAction | undefined {
    if (!event || typeof event.key !== 'string') return undefined
    const signature = shortcutSignature(
      event.key,
      event.ctrlKey === true,
      event.metaKey === true,
      event.altKey === true,
      event.shiftKey === true,
    )
    const id = this.shortcuts.get(signature)
    return id === undefined ? undefined : this.actions.get(id)
  }

  /**
   * Runs an action unless its `disabled` predicate says otherwise. Synchronous
   * exceptions and rejected promises are logged rather than escaping.
   */
  invoke(record: CadRegisteredAction, context: CadActionContext): boolean {
    if (evaluate(record.config.disabled, false, context)) return false
    return this.run(record, context)
  }

  private run(record: CadRegisteredAction, context: CadActionContext): boolean {
    try {
      const result = record.config.action(context)
      Promise.resolve(result).catch((error: unknown) => {
        console.error(`[CadCanvas] Action "${record.config.id}" failed:`, error)
      })
      return true
    } catch (error) {
      console.error(`[CadCanvas] Action "${record.config.id}" failed:`, error)
      return false
    }
  }

  /** Builds menu buttons for every action with a truthy `contextMenu`. */
  menuButtons(): CadContextMenuButton[] {
    const buttons: CadContextMenuButton[] = []
    for (const entry of this.actions.values()) {
      const config = entry.config
      if (!config.contextMenu) continue
      const menu =
        typeof config.contextMenu === 'object' ? config.contextMenu : {}
      const label = menu.label ?? config.label ?? config.id
      const disabled = menu.disabled ?? config.disabled
      const hidden = menu.hidden ?? config.hidden
      const visible = menu.visible ?? config.visible
      const button: CadContextMenuButton = {
        id: config.id,
        label: (context) => {
          const actionContext = menuActionContext(context)
          const text =
            typeof label === 'function'
              ? (label as (context: CadActionContext) => string)(actionContext)
              : label
          return text.trim() ? text : config.id
        },
        action: (context) => {
          const actionContext = menuActionContext(context)
          if (
            evaluate(
              disabled as CadActionPredicate | undefined,
              false,
              actionContext,
            )
          ) {
            return
          }
          this.run(entry, actionContext)
        },
      }
      const icon = menu.icon ?? config.icon
      if (icon !== undefined) button.icon = icon
      if (entry.shortcut) button.shortcut = entry.shortcut.label
      const danger = menu.danger ?? config.danger
      if (danger !== undefined) button.danger = danger
      if (disabled !== undefined) {
        button.disabled = (context) =>
          evaluate(
            disabled as CadActionPredicate | undefined,
            false,
            menuActionContext(context),
          )
      }
      if (hidden !== undefined) {
        button.hidden = (context) =>
          evaluate(
            hidden as CadActionPredicate | undefined,
            false,
            menuActionContext(context),
          )
      }
      if (visible !== undefined) {
        button.visible = (context) =>
          evaluate(
            visible as CadActionPredicate | undefined,
            false,
            menuActionContext(context),
          )
      }
      buttons.push(button)
    }
    return buttons
  }
}
