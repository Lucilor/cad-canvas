import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from 'react'
import { useCadDemo } from './useCadDemo'
import { TopBar } from './TopBar'
import { Sidebar, type InspectorPanel } from './Sidebar'
import { Stage } from './Stage'
import { ContextMenu } from './ContextMenu'
import { DemoLocaleContext, demoText } from './locale'
import { readDemoLocale } from './localePreference'
import { readSiteColorScheme, resetSitePreferences } from '../site/preferences'
import {
  defaultWorkbenchModules,
  readWorkbenchModules,
  type WorkbenchModules,
  workbenchStorageKey,
} from './workbenchModules'
import './workbench.css'
import {
  defaultWorkbenchTheme,
  readWorkbenchAccent,
  workbenchThemeStorageKey,
} from './workbenchTheme'

export function App() {
  const [modules, setModules] = useState(readWorkbenchModules)
  const [panel, setPanel] = useState<InspectorPanel | null>(null)
  const [locale, setLocale] = useState(readDemoLocale)
  const [colorScheme, setColorScheme] = useState(readSiteColorScheme)
  const [accent, setAccent] = useState(readWorkbenchAccent)
  const theme = useMemo(() => ({ colorScheme, accent }), [colorScheme, accent])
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
    resetSitePreferences()
    setAccent(defaultWorkbenchTheme.accent)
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
    try {
      window.localStorage.setItem(
        workbenchThemeStorageKey,
        JSON.stringify({ accent }),
      )
    } catch {
      // The theme remains usable when browser storage is blocked.
    }
  }, [accent])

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
          onSetLocale={setLocale}
          onSetColorScheme={setColorScheme}
          theme={theme}
          onSetAccent={setAccent}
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
