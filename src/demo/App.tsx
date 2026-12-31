import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { useCadDemo } from './useCadDemo'
import { TopBar } from './TopBar'
import { Sidebar, type InspectorPanel } from './Sidebar'
import { Stage } from './Stage'
import { ContextMenu } from './ContextMenu'
import { DemoLocaleContext, demoText } from './locale'
import {
  demoLocaleStorageKey,
  readDemoLocale,
  resetDemoLocale,
  saveDemoLocale,
} from './localePreference'
import {
  defaultWorkbenchModules,
  readWorkbenchModules,
  type WorkbenchModules,
  workbenchStorageKey,
} from './workbenchModules'
import './workbench.css'
import {
  defaultWorkbenchTheme,
  readWorkbenchTheme,
  workbenchThemeStorageKey,
} from './workbenchTheme'

export function App() {
  const [modules, setModules] = useState(readWorkbenchModules)
  const [panel, setPanel] = useState<InspectorPanel | null>(null)
  const [locale, setLocale] = useState(readDemoLocale)
  const [theme, setTheme] = useState(readWorkbenchTheme)
  const setModule = useCallback(
    (id: keyof WorkbenchModules, visible: boolean) => {
      setModules((current) =>
        current[id] === visible ? current : { ...current, [id]: visible },
      )
    },
    [],
  )
  const resetDemoPreferences = useCallback(() => {
    setModules(defaultWorkbenchModules)
    setLocale(resetDemoLocale())
    setTheme(defaultWorkbenchTheme)
  }, [])
  const demo = useCadDemo(
    modules,
    setPanel,
    locale,
    setModule,
    theme,
    resetDemoPreferences,
  )
  const { actions } = demo

  useEffect(() => {
    try {
      window.localStorage.setItem(workbenchStorageKey, JSON.stringify(modules))
    } catch {
      // The settings remain usable when browser storage is blocked.
    }
  }, [modules])

  useEffect(() => {
    document.documentElement.lang = locale
    document.title = demoText(
      locale,
      'CAD 绘图工作台 · CadCanvas',
      'CAD drafting workspace · CadCanvas',
    )
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        'content',
        demoText(
          locale,
          '基于 Leafer UI 的 TypeScript CAD 实体渲染器。',
          'A TypeScript CAD entity renderer built on Leafer UI.',
        ),
      )
  }, [locale])

  useEffect(() => {
    const refresh = () => setLocale(readDemoLocale())
    const onStorage = (event: StorageEvent) => {
      if (event.key === demoLocaleStorageKey || event.key === null) refresh()
    }
    window.addEventListener('pageshow', refresh)
    window.addEventListener('languagechange', refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('languagechange', refresh)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(
        workbenchThemeStorageKey,
        JSON.stringify(theme),
      )
    } catch {
      // The theme remains usable when browser storage is blocked.
    }
  }, [theme])

  return (
    <DemoLocaleContext.Provider value={locale}>
      <div
        className={`workbench wa-${theme.colorScheme} font-sans`}
        style={
          theme.accent
            ? ({ '--accent': theme.accent } as CSSProperties)
            : undefined
        }
      >
        <TopBar
          modules={modules}
          locale={locale}
          onSetLocale={(nextLocale) => {
            saveDemoLocale(nextLocale)
            setLocale(nextLocale)
          }}
          theme={theme}
          onSetTheme={setTheme}
          onSetModule={setModule}
          onResetModules={() => {
            demo.resetInspectorLayout()
            setModules(defaultWorkbenchModules)
          }}
          onResetSettings={demo.resetSettings}
        />
        <main
          className="workbench-main"
          aria-label={demoText(locale, 'CAD 工作区', 'CAD workspace')}
        >
          <Stage demo={demo} modules={modules} />
          {panel === null ? null : (
            <Sidebar
              panel={panel}
              demo={demo}
              onClose={() => setPanel(null)}
              onSelect={setPanel}
            />
          )}
        </main>
        {actions ? (
          <ContextMenu
            menu={demo.contextMenu}
            returnFocusTo={demo.hostRef}
            onAction={actions.invokeContextMenuAction}
            onClose={actions.dismissContextMenu}
          />
        ) : null}
      </div>
    </DemoLocaleContext.Provider>
  )
}
