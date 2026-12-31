import { Leafer } from 'leafer-ui'
import { HTML } from '@leafer-in/html'
import '@awesome.me/webawesome/dist/components/callout/callout.js'
import { installCadWebAwesomeTheme } from '../webAwesomeTheme'
import type { CadCanvas } from './CadCanvas'
import type { CadColorInput } from './color'
import type { CadBounds } from './geometry'
import { normalizeCommonColors } from './workbenchColorPicker'
import { workbenchButton } from './workbenchControls'
import { mountCadDimensionStyles } from './workbenchDimensionStyles'
import {
  renderCadInspector,
  type CadInspectorField,
} from './workbenchInspector'
import {
  mountCadInspectorLayout,
  type CadInspectorDockSide,
  type CadInspectorLayoutOptions,
} from './workbenchInspectorLayout'
import {
  mountCadInspectorTabs,
  type CadInspectorFormOptions,
  type CadInspectorTab,
  type CadInspectorTabOptions,
} from './workbenchInspectorTabs'
import {
  renderCadWorkbenchMenu,
  type CadWorkbenchMenuOptions,
} from './workbenchMenu'
import {
  resolveCadWorkbenchLocale,
  workbenchMessages,
  type CadWorkbenchLocale,
} from './workbenchLocale'
import { cadWorkbenchStyles } from './workbenchStyles'
import { mountCadWorkbenchStatus } from './workbenchStatus'
import { cadWorkbenchStatusStyles } from './workbenchStatusStyles'
import { mountCadWorkbenchToolbar } from './workbenchToolbar'
import { cadWorkbenchToolbarStyles } from './workbenchToolbarStyles'
import {
  createCadWorkbenchTheme,
  type CadWorkbenchTheme,
} from './workbenchTheme'

export {
  normalizeCadInspectorLayout,
  type CadInspectorLayout,
} from './workbenchInspectorLayout'

export type CadWorkbenchModule = 'menu' | 'toolbar' | 'inspector' | 'statusBar'

export const cadWorkbenchModules = [
  'menu',
  'toolbar',
  'inspector',
  'statusBar',
] as const satisfies readonly CadWorkbenchModule[]

export interface CadWorkbenchModuleOptions {
  /** Whether this module is available. Defaults to true. */
  enabled?: boolean
  /** Initial visibility, when enabled. Defaults to true. */
  visible?: boolean
}

export interface CadWorkbenchOptions extends CadWorkbenchMenuOptions {
  /** Language of the built-in UI. Defaults to English. */
  locale?: CadWorkbenchLocale
  /** Instance-local palette for the built-in workbench. */
  theme?: CadWorkbenchTheme
  /** Modules are enabled and visible by default. A boolean sets initial visibility only. */
  modules?: Partial<
    Record<CadWorkbenchModule, boolean | CadWorkbenchModuleOptions>
  >
  /** Called on actual visibility changes after initialization. */
  onModuleVisibilityChange?: (
    module: CadWorkbenchModule,
    visible: boolean,
  ) => void
  inspectorFields?: readonly CadInspectorField[]
  /** Replace the preset swatches with concrete ACI indices (1–255) or RGB colors. */
  commonColors?: readonly CadColorInput[]
  /** The workbench also displays an inline error when an operation fails. */
  onError?: (error: unknown) => void
}

export interface CadWorkbench {
  getLocale(): CadWorkbenchLocale
  /** Change the workbench language without replacing the drawing or selection. */
  setLocale(locale: CadWorkbenchLocale): void
  getTheme(): CadWorkbenchTheme
  /** Replace the palette, or restore defaults when omitted. */
  setTheme(theme?: CadWorkbenchTheme): void
  isModuleEnabled(module: CadWorkbenchModule): boolean
  isModuleVisible(module: CadWorkbenchModule): boolean
  /** Return the mounted module's root, including when hidden. */
  getModuleElement(module: CadWorkbenchModule): HTMLElement | undefined
  /** Mount a caller-owned form after the built-in fields; returns a removal callback. */
  addInspectorForm(
    tab: CadInspectorTab,
    form: HTMLElement,
    options?: CadInspectorFormOptions,
  ): (() => void) | undefined
  /** Has no effect on a disabled module. */
  setModuleVisible(module: CadWorkbenchModule, visible: boolean): void
  /** Re-read inspector fields after external extension state changes. */
  refreshInspector(): void
  /** Dock the inspector on the selected side. Has no effect when disabled. */
  dockInspector(side: CadInspectorDockSide): void
  /** Restore the inspector's default right-docked position and size. */
  resetInspectorLayout(): void
}

export function mountCadWorkbench(
  shell: HTMLElement,
  host: HTMLElement,
  canvas: CadCanvas,
  getBounds: () => CadBounds | null,
  options: CadWorkbenchOptions,
  drafting: import('./workbenchCreate').CadCreateDrafting,
  settings?: {
    inspectorLayout?: CadInspectorLayoutOptions
    inspectorTab?: CadInspectorTabOptions
    onLocaleChange?: (locale: CadWorkbenchLocale) => void
    onThemeChange?: (theme: CadWorkbenchTheme) => void
  },
): CadWorkbench & { resetInspectorPreferences(): void; destroy(): void } {
  let locale = resolveCadWorkbenchLocale(options.locale)
  const commonColors = normalizeCommonColors(options.commonColors)
  const modules = new Map(
    cadWorkbenchModules.map((module) => {
      const config = options.modules?.[module]
      return [
        module,
        typeof config === 'object' ? { ...config } : { visible: config },
      ] as const
    }),
  )
  const isModuleEnabled = (module: CadWorkbenchModule) =>
    modules.get(module)?.enabled !== false
  const style = document.createElement('style')
  style.textContent =
    cadWorkbenchStyles + cadWorkbenchStatusStyles + cadWorkbenchToolbarStyles
  const overlay = document.createElement('div')
  overlay.className = 'cad-workbench-overlay'
  shell.append(style, overlay)

  // An identity-space Leafer scene keeps HTML out of viewport transforms,
  // hit testing and snapshot export of the drawing scene.
  const leafer = new Leafer({
    view: overlay,
    width: 1,
    height: 1,
    hittable: false,
  })
  const html = new HTML({ hittable: false })
  html.dom.className = 'cad-workbench-chrome'
  const theme = createCadWorkbenchTheme(html.dom.style)
  installCadWebAwesomeTheme(shell)
  function setTheme(next?: CadWorkbenchTheme) {
    theme.setTheme(next)
    const dark = theme.getTheme().colorScheme === 'dark'
    shell.classList.toggle('wa-dark', dark)
    shell.classList.toggle('wa-light', !dark)
  }
  const menu = document.createElement('nav')
  const toolbar = document.createElement('div')
  const inspector = document.createElement('aside')
  inspector.className = 'cad-workbench-inspector'
  let inspectorLayout: ReturnType<typeof mountCadInspectorLayout> | undefined
  let inspectorTabs: ReturnType<typeof mountCadInspectorTabs> | undefined
  const status = document.createElement('wa-callout')
  status.variant = 'danger'
  status.size = 's'
  status.className = 'cad-workbench-error'
  status.setAttribute('role', 'alert')
  const summary = document.createElement('span')
  const message = document.createElement('span')
  const errorText = document.createElement('span')
  errorText.append(summary, ' ', message)
  const dismiss = workbenchButton(document)
  status.hidden = true
  dismiss.onclick = () => {
    status.hidden = true
  }
  status.append(errorText, dismiss)
  const statusBar = document.createElement('div')
  const elements = { menu, toolbar, inspector, statusBar }
  for (const [module] of modules) {
    elements[module].hidden = true
    if (isModuleEnabled(module)) html.dom.append(elements[module])
  }
  html.dom.append(status)
  leafer.add(html)
  const dimensionStyles = mountCadDimensionStyles(html.dom, canvas)
  const openDimensionStyles = () => dimensionStyles.open(locale)
  const openEntityDimensionStyles = (entityId: string) =>
    dimensionStyles.open(locale, entityId)

  let destroyed = false
  let pending = false
  let forceInspector = false
  let mountedMenu: ReturnType<typeof renderCadWorkbenchMenu> | undefined
  let mountedToolbar: ReturnType<typeof mountCadWorkbenchToolbar> | undefined
  let bottomBar: ReturnType<typeof mountCadWorkbenchStatus> | undefined
  let chromeSizeFrame: number | undefined
  const chromeSize = new ResizeObserver(() => {
    if (chromeSizeFrame !== undefined) return
    // These offsets resize the observed canvas host. Write them in the next
    // frame rather than invalidating a shallower observer during delivery.
    chromeSizeFrame = requestAnimationFrame(() => {
      chromeSizeFrame = undefined
      const menuHeight = menu.hidden ? 0 : menu.offsetHeight
      const toolbarHeight = toolbar.hidden ? 0 : toolbar.offsetHeight
      const statusHeight = statusBar.hidden ? 0 : statusBar.offsetHeight
      updateChromeHeight('--cad-measured-menu-height', menuHeight)
      updateChromeHeight('--cad-measured-toolbar-height', toolbarHeight)
      updateChromeHeight('--cad-measured-status-height', statusHeight)
    })
  })
  function updateChromeHeight(property: string, height: number) {
    if (height === 0) return
    const value = `${height}px`
    if (shell.style.getPropertyValue(property) !== value)
      shell.style.setProperty(property, value)
  }
  if (isModuleEnabled('menu')) chromeSize.observe(menu, { box: 'border-box' })
  if (isModuleEnabled('toolbar'))
    chromeSize.observe(toolbar, { box: 'border-box' })
  if (isModuleEnabled('statusBar'))
    chromeSize.observe(statusBar, { box: 'border-box' })
  const listeners: (() => void)[] = []
  function updateLanguageLabels() {
    const messages = workbenchMessages[locale]
    html.dom.lang = locale
    menu.setAttribute('aria-label', messages.commands)
    inspectorLayout?.setLocale(locale)
    inspectorTabs?.setLocale(locale)
    dismiss.textContent = messages.dismiss
    summary.textContent = messages.error
  }
  function mountMenu() {
    mountedMenu = renderCadWorkbenchMenu(
      menu,
      canvas,
      options,
      report,
      locale,
      isModuleEnabled,
      openDimensionStyles,
    )
  }
  function report(error: unknown) {
    if (destroyed) return
    message.textContent = error instanceof Error ? error.message : String(error)
    status.hidden = false
    options.onError?.(error)
  }
  function scheduleInspector() {
    if (pending || destroyed || inspector.hidden) return
    pending = true
    queueMicrotask(() => {
      pending = false
      if (destroyed || inspector.hidden) return
      try {
        inspectorTabs?.refresh((fields, sections) => {
          const force = forceInspector
          forceInspector = false
          try {
            renderCadInspector(
              fields,
              canvas,
              options.inspectorFields ?? [],
              report,
              force,
              locale,
              commonColors,
              openEntityDimensionStyles,
              sections,
            )
          } catch (error) {
            fields.replaceChildren()
            throw error
          }
        })
      } catch (error) {
        report(error)
      }
    })
  }
  function setModuleVisible(
    module: CadWorkbenchModule,
    visible: boolean,
    notify = true,
  ) {
    if (
      destroyed ||
      !isModuleEnabled(module) ||
      elements[module].hidden === !visible
    )
      return
    if (module === 'menu') {
      if (visible) mountMenu()
      else {
        mountedMenu?.destroy()
        mountedMenu = undefined
      }
      menu.hidden = !visible
      shell.toggleAttribute('data-menu-visible', visible)
    } else if (module === 'toolbar') {
      if (visible && !mountedToolbar)
        mountedToolbar = mountCadWorkbenchToolbar(
          toolbar,
          canvas,
          options,
          locale,
          report,
          { host, chrome: html.dom, drafting },
        )
      if (!visible) mountedToolbar?.cancelCreation()
      toolbar.hidden = !visible
      shell.toggleAttribute('data-toolbar-visible', visible)
    } else if (module === 'inspector') {
      inspector.hidden = !visible
      shell.toggleAttribute('data-inspector-visible', visible)
      inspectorLayout?.setVisible(visible)
      if (visible) scheduleInspector()
    } else {
      if (visible && !bottomBar) {
        bottomBar = mountCadWorkbenchStatus(
          statusBar,
          host,
          canvas,
          getBounds,
          locale,
          report,
        )
      }
      bottomBar?.setVisible(visible)
      shell.toggleAttribute('data-status-bar-visible', visible)
    }
    mountedMenu?.refresh()
    if (notify) options.onModuleVisibilityChange?.(module, visible)
  }
  function destroy() {
    if (destroyed) return
    destroyed = true
    chromeSize.disconnect()
    if (chromeSizeFrame !== undefined) cancelAnimationFrame(chromeSizeFrame)
    inspectorLayout?.destroy()
    bottomBar?.destroy()
    mountedMenu?.destroy()
    mountedToolbar?.destroy()
    dimensionStyles.close()
    for (const dispose of listeners) dispose()
    leafer.destroy(true)
  }
  try {
    if (isModuleEnabled('inspector')) {
      inspectorLayout = mountCadInspectorLayout(
        shell,
        host,
        inspector,
        settings?.inspectorLayout,
      )
      inspectorTabs = mountCadInspectorTabs(
        inspectorLayout.body,
        canvas,
        scheduleInspector,
        getBounds,
        report,
        commonColors,
        settings?.inspectorTab,
      )
    }
    setTheme(options.theme)
    updateLanguageLabels()
    for (const [module, config] of modules) {
      setModuleVisible(module, config.visible !== false, false)
    }
    for (const event of [
      'selectionChange',
      'entitiesChange',
      'layersChange',
      'dimensionStyleChange',
      'documentChange',
      'dragEnd',
    ] as const) {
      if (isModuleEnabled('inspector'))
        listeners.push(canvas.on(event, scheduleInspector))
    }
  } catch (error) {
    destroy()
    throw error
  }
  return {
    getTheme: theme.getTheme,
    setTheme(next) {
      if (destroyed) return
      setTheme(next)
      settings?.onThemeChange?.(theme.getTheme())
    },
    getLocale: () => locale,
    setLocale(next) {
      if (destroyed) return
      const resolved = resolveCadWorkbenchLocale(next)
      if (resolved === locale) return
      dimensionStyles.close()
      locale = resolved
      updateLanguageLabels()
      bottomBar?.setLocale(locale)
      mountedToolbar?.setLocale(locale)
      if (!menu.hidden) {
        const active = (menu.getRootNode() as Document | ShadowRoot)
          .activeElement
        const focusedGroup = menu.contains(active)
          ? active?.closest<HTMLElement>('[data-menu-group]')?.dataset.menuGroup
          : undefined
        mountedMenu?.destroy()
        mountMenu()
        if (focusedGroup) {
          const trigger = Array.from(
            menu.querySelectorAll<HTMLElement>('[data-menu-group]'),
          )
            .find((group) => group.dataset.menuGroup === focusedGroup)
            ?.querySelector('wa-button')
          if (trigger)
            void trigger.updateComplete.then(() => {
              if (trigger.isConnected) trigger.focus({ preventScroll: true })
            })
        }
      }
      forceInspector = true
      scheduleInspector()
      settings?.onLocaleChange?.(locale)
    },
    isModuleEnabled: (module) => !destroyed && isModuleEnabled(module),
    isModuleVisible: (module) => !destroyed && !elements[module].hidden,
    getModuleElement: (module) =>
      !destroyed && isModuleEnabled(module) ? elements[module] : undefined,
    addInspectorForm: (tab, form, options) =>
      destroyed ? undefined : inspectorTabs?.addForm(tab, form, options),
    setModuleVisible: (module, visible) => setModuleVisible(module, visible),
    refreshInspector() {
      forceInspector = true
      scheduleInspector()
    },
    dockInspector(side) {
      if (!destroyed) inspectorLayout?.dock(side)
    },
    resetInspectorLayout() {
      if (!destroyed) inspectorLayout?.reset()
    },
    resetInspectorPreferences() {
      if (!destroyed) inspectorTabs?.reset()
    },
    destroy,
  }
}
