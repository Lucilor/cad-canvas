import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { useCadDemo } from './useCadDemo'
import { TopBar } from './TopBar'
import { Sidebar, type InspectorPanel } from './Sidebar'
import { Stage } from './Stage'
import { ContextMenu } from './ContextMenu'
import {
  defaultDemoLocale,
  DemoLocaleContext,
  demoLocaleStorageKey,
  demoText,
  readDemoLocale,
} from './locale'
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
    setLocale(defaultDemoLocale)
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
    try {
      window.localStorage.setItem(demoLocaleStorageKey, locale)
    } catch {
      // A storage error does not prevent live switching.
    }
  }, [locale])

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
          onSetLocale={setLocale}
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
