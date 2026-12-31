import type {
  CadAutoInvertColor,
  CadDraftingOptions,
  CadInteractionOptions,
  CadLineWeightSettings,
  CadSelectionMode,
  CadStateStyles,
  CadStyle,
} from './types'
import type { CadWorkbenchModule, CadWorkbenchOptions } from './workbench'
import { cadWorkbenchModules } from './workbench'
import {
  normalizeCadInspectorLayout,
  type CadInspectorLayout,
} from './workbenchInspectorLayout'
import {
  normalizeCadInspectorTab,
  type CadInspectorTab,
} from './workbenchInspectorTabs'
import { normalizeCadInspectorSectionStates } from './workbenchInspectorSection'
import type { CadWorkbenchLocale } from './workbenchLocale'
import {
  createCadWorkbenchTheme,
  type CadWorkbenchTheme,
} from './workbenchTheme'
import {
  validateAutoInvertColor,
  validateDefaultStyle,
  validateInteractionOptions,
  validateSelectionMode,
  validateStateStyles,
} from './validators'

/** Versioned preference snapshot, independent of the CAD document. */
export interface CadCanvasSettings {
  version: 1
  background?: string
  autoInvertColor?: CadAutoInvertColor
  defaultStyle?: Partial<CadStyle>
  stateStyles?: CadStateStyles
  lineWeightSettings?: CadLineWeightSettings
  interaction?: Required<CadInteractionOptions>
  drafting?: CadDraftingOptions
  selectionMode?: CadSelectionMode
  moduleVisibility?: Partial<Record<CadWorkbenchModule, boolean>>
  locale?: CadWorkbenchLocale
  theme?: CadWorkbenchTheme
  inspectorLayout?: CadInspectorLayout
  inspectorTab?: CadInspectorTab
  /** Inspector disclosure states that differ from their defaults, by section key. */
  inspectorSectionStates?: Record<string, boolean>
}

export interface CadCanvasSettingsStorage {
  /** Return a parsed settings object, or null/undefined if one has not been saved. */
  load(key: string): unknown
  /** Receive a detached settings snapshot. */
  save(key: string, settings: CadCanvasSettings): void
}

export interface CadCanvasPersistenceOptions {
  /** Full storage key. Defaults to a namespaced key for the provided canvas or container id. */
  key?: string
  /** Defaults to JSON in the owning window's localStorage. */
  storage?: CadCanvasSettingsStorage
}

type SettingsPatch = Omit<CadCanvasSettings, 'version'>

const defaultLineWeightSettings: CadLineWeightSettings = {
  visible: false,
  defaultLayerWeight: 0.25,
  scale: 1,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isSettingsStorage(value: unknown): value is CadCanvasSettingsStorage {
  return (
    isRecord(value) &&
    typeof value.load === 'function' &&
    typeof value.save === 'function'
  )
}

export function readLineWeightSettings(
  update: unknown,
  current = defaultLineWeightSettings,
): CadLineWeightSettings {
  if (!isRecord(update))
    throw new TypeError('Lineweight settings must be an object')
  const {
    visible = current.visible,
    defaultLayerWeight = current.defaultLayerWeight,
    scale = current.scale,
  } = update
  if (typeof visible !== 'boolean')
    throw new TypeError('Lineweight visibility must be a boolean')
  if (
    typeof defaultLayerWeight !== 'number' ||
    !Number.isFinite(defaultLayerWeight) ||
    defaultLayerWeight < 0
  ) {
    throw new RangeError(
      'Default layer lineweight must be finite and non-negative',
    )
  }
  if (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0) {
    throw new RangeError('Lineweight scale must be finite and positive')
  }
  return { visible, defaultLayerWeight, scale }
}

function normalizeSettings(value: unknown): CadCanvasSettings {
  const settings: CadCanvasSettings = { version: 1 }
  if (!isRecord(value) || value.version !== 1) return settings
  const inputSettings = value

  // Each setting is independent: bad data must not prevent a drawing from
  // opening or discard other valid preferences in the same snapshot.
  function read<K extends keyof SettingsPatch>(
    key: K,
    normalize: (input: unknown) => SettingsPatch[K],
  ) {
    try {
      const raw = inputSettings[key]
      if (raw === undefined) return
      const result = normalize(raw)
      if (result !== undefined) settings[key] = result
    } catch {
      // Fall back to the corresponding constructor option.
    }
  }

  read('background', (input) =>
    typeof input === 'string' && input.trim() ? input : undefined,
  )
  read(
    'autoInvertColor',
    (input) => validateAutoInvertColor(input, undefined).option,
  )
  read('defaultStyle', validateDefaultStyle)
  read('stateStyles', validateStateStyles)
  read('lineWeightSettings', readLineWeightSettings)
  read('interaction', validateInteractionOptions)
  read('selectionMode', validateSelectionMode)
  read('drafting', (input) => {
    if (!isRecord(input)) return
    const drafting: CadDraftingOptions = {}
    for (const key of ['objectSnapEnabled', 'orthoEnabled'] as const) {
      if (typeof input[key] === 'boolean') drafting[key] = input[key]
    }
    return drafting
  })
  read('moduleVisibility', (input) => {
    if (!isRecord(input)) return
    const visibility: CadCanvasSettings['moduleVisibility'] = {}
    for (const module of cadWorkbenchModules) {
      if (typeof input[module] === 'boolean') visibility[module] = input[module]
    }
    return visibility
  })
  read('locale', (input) =>
    input === 'en' || input === 'zh-CN' ? input : undefined,
  )
  read('theme', (input) => {
    if (!isRecord(input)) return
    const theme = createCadWorkbenchTheme({
      setProperty() {},
      removeProperty: () => '',
    })
    theme.setTheme(input as CadWorkbenchTheme)
    return theme.getTheme()
  })
  read('inspectorLayout', normalizeCadInspectorLayout)
  read('inspectorTab', normalizeCadInspectorTab)
  read('inspectorSectionStates', normalizeCadInspectorSectionStates)
  return settings
}

export function createCadSettingsPersistence(
  container: HTMLElement,
  canvasId: string | undefined,
  options: unknown,
) {
  if (options === false) return undefined
  if (options !== undefined && !isRecord(options)) {
    throw new TypeError('CadCanvas persistence must be false or an object')
  }
  const id = canvasId ?? container.id
  const key =
    options?.key === undefined
      ? id
        ? `cadcanvas:settings:v1:id:${id}`
        : 'cadcanvas:settings:v1:default'
      : options.key
  if (typeof key !== 'string' || !key.trim()) {
    throw new TypeError('CadCanvas persistence key must be a non-empty string')
  }
  const storageKey = key
  const custom = options?.storage
  if (custom !== undefined && !isSettingsStorage(custom)) {
    throw new TypeError(
      'CadCanvas persistence storage requires load and save methods',
    )
  }
  const getStorage = () =>
    (container.ownerDocument?.defaultView ?? globalThis.window)?.localStorage
  const storage: CadCanvasSettingsStorage = custom ?? {
    load(key) {
      const text = getStorage()?.getItem(key)
      return text == null ? undefined : JSON.parse(text)
    },
    save(key, settings) {
      getStorage()?.setItem(key, JSON.stringify(settings))
    },
  }

  let current: CadCanvasSettings = { version: 1 }
  try {
    current = normalizeSettings(storage.load(key))
  } catch {
    // Disabled browser storage or adapter read failures are non-fatal.
  }
  let stored = JSON.stringify(current)
  function save() {
    try {
      const next = JSON.stringify(current)
      if (next === stored) return
      storage.save(storageKey, JSON.parse(next))
      stored = next
    } catch {
      // Quota or adapter write failures do not undo a successful edit.
    }
  }
  return {
    initial: current,
    update(patch: SettingsPatch): void {
      current = {
        ...current,
        ...patch,
        ...(patch.moduleVisibility && {
          moduleVisibility: {
            ...current.moduleVisibility,
            ...patch.moduleVisibility,
          },
        }),
      }
      save()
    },
    reset(): void {
      current = { version: 1 }
      save()
    },
  }
}

export function restoreWorkbenchOptions(
  options: CadWorkbenchOptions,
  persistence: ReturnType<typeof createCadSettingsPersistence>,
): CadWorkbenchOptions {
  if (!persistence) return options
  const { initial } = persistence
  const restoredModules = { ...options.modules }
  for (const module of cadWorkbenchModules) {
    const visible = initial.moduleVisibility?.[module]
    if (visible === undefined) continue
    const option = restoredModules[module]
    restoredModules[module] = {
      ...(typeof option === 'object' && option),
      visible,
    }
  }
  return {
    ...options,
    locale: initial.locale ?? options.locale,
    theme: initial.theme ?? options.theme,
    modules: restoredModules,
    onModuleVisibilityChange(module, visible) {
      persistence.update({ moduleVisibility: { [module]: visible } })
      options.onModuleVisibilityChange?.(module, visible)
    },
  }
}
