import { Leafer } from 'leafer-ui'
import { HTML } from '@leafer-in/html'
import type { CadCanvas } from './CadCanvas'
import type { CadBounds } from './geometry'
import {
  renderCadInspector,
  type CadInspectorField,
} from './workbenchInspector'
import {
  mountCadInspectorTabs,
  type CadInspectorFormOptions,
  type CadInspectorTab,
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
import {
  createCadWorkbenchTheme,
  type CadWorkbenchTheme,
} from './workbenchTheme'

export type CadWorkbenchModule = 'menu' | 'inspector' | 'statusBar'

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
}

export function mountCadWorkbench(
  shell: HTMLElement,
  host: HTMLElement,
  canvas: CadCanvas,
  getBounds: () => CadBounds | null,
  options: CadWorkbenchOptions,
): CadWorkbench & { destroy(): void } {
  let locale = resolveCadWorkbenchLocale(options.locale)
  const modules = new Map(
    (['menu', 'inspector', 'statusBar'] as const).map((module) => {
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
  style.textContent = cadWorkbenchStyles + cadWorkbenchStatusStyles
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
  const menu = document.createElement('nav')
  const inspector = document.createElement('aside')
  inspector.className = 'cad-workbench-inspector'
  const inspectorTabs = isModuleEnabled('inspector')
    ? mountCadInspectorTabs(
        inspector,
        canvas,
        scheduleInspector,
        getBounds,
        report,
      )
    : undefined
  const status = document.createElement('div')
  status.className = 'cad-workbench-error'
  status.setAttribute('role', 'alert')
  const summary = document.createElement('span')
  const message = document.createElement('span')
  const errorText = document.createElement('span')
  errorText.append(summary, ' ', message)
  const dismiss = document.createElement('button')
  dismiss.type = 'button'
  status.hidden = true
  dismiss.onclick = () => {
    status.hidden = true
  }
  status.append(errorText, dismiss)
  const statusBar = document.createElement('div')
  const elements = { menu, inspector, statusBar }
  for (const [module] of modules) {
    elements[module].hidden = true
    if (isModuleEnabled(module)) html.dom.append(elements[module])
  }
  html.dom.append(status)
  leafer.add(html)

  let destroyed = false
  let pending = false
  let forceInspector = false
  let mountedMenu: ReturnType<typeof renderCadWorkbenchMenu> | undefined
  let bottomBar: ReturnType<typeof mountCadWorkbenchStatus> | undefined
  const menuSize = new ResizeObserver(() => {
    if (menu.hidden || menu.offsetHeight === 0) return
    shell.style.setProperty(
      '--cad-measured-menu-height',
      `${menu.offsetHeight}px`,
    )
  })
  if (isModuleEnabled('menu')) menuSize.observe(menu)
  const statusSize = new ResizeObserver(() => {
    if (statusBar.hidden || statusBar.offsetHeight === 0) return
    shell.style.setProperty(
      '--cad-measured-status-height',
      `${statusBar.offsetHeight}px`,
    )
  })
  if (isModuleEnabled('statusBar')) statusSize.observe(statusBar)
  const listeners: (() => void)[] = []
  function updateLanguageLabels() {
    const messages = workbenchMessages[locale]
    html.dom.lang = locale
    menu.setAttribute('aria-label', messages.commands)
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
        inspectorTabs?.refresh((fields) => {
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
    } else if (module === 'inspector') {
      inspector.hidden = !visible
      shell.toggleAttribute('data-inspector-visible', visible)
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
    menuSize.disconnect()
    statusSize.disconnect()
    bottomBar?.destroy()
    mountedMenu?.destroy()
    for (const dispose of listeners) dispose()
    leafer.destroy(true)
  }
  try {
    theme.setTheme(options.theme)
    updateLanguageLabels()
    for (const [module, config] of modules) {
      setModuleVisible(module, config.visible !== false, false)
    }
    for (const event of [
      'selectionChange',
      'entitiesChange',
      'layersChange',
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
      if (!destroyed) theme.setTheme(next)
    },
    getLocale: () => locale,
    setLocale(next) {
      if (destroyed) return
      const resolved = resolveCadWorkbenchLocale(next)
      if (resolved === locale) return
      locale = resolved
      updateLanguageLabels()
      bottomBar?.setLocale(locale)
      if (!menu.hidden) {
        const active = menu.ownerDocument.activeElement
        const focusedGroup = menu.contains(active)
          ? active?.closest<HTMLElement>('[data-menu-group]')?.dataset.menuGroup
          : undefined
        mountedMenu?.destroy()
        mountMenu()
        if (focusedGroup) {
          Array.from(menu.querySelectorAll<HTMLElement>('[data-menu-group]'))
            .find((group) => group.dataset.menuGroup === focusedGroup)
            ?.querySelector('button')
            ?.focus({ preventScroll: true })
        }
      }
      forceInspector = true
      scheduleInspector()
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
    destroy,
  }
}
