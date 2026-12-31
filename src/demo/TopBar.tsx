import { useEffect, useId, useRef } from 'react'
import type { CadWorkbenchLocale } from '../index'
import { renderSiteHeaderContent } from '../site/header'
import { bindSiteHeader } from '../site/preferences'
import type { SiteColorScheme } from '../site/theme'
import { readDemoLocale } from './localePreference'
import { useDemoText } from './locale'
import {
  workbenchModuleGroups,
  type WorkbenchModules,
} from './workbenchModules'
import type { DemoWorkbenchTheme } from './workbenchTheme'
import { Button, Popover } from './controls'

interface TopBarProps {
  onSetLocale(locale: CadWorkbenchLocale): void
  onSetColorScheme(colorScheme: SiteColorScheme): void
  theme: DemoWorkbenchTheme
  onSetAccent(accent: string): void
  modules: WorkbenchModules
  onSetModule(id: keyof WorkbenchModules, visible: boolean): void
  onResetModules(): void
  onResetSettings(): void
}

export function TopBar({
  modules,
  onSetModule,
  onResetModules,
  onResetSettings,
  onSetLocale,
  onSetColorScheme,
  theme,
  onSetAccent,
}: TopBarProps) {
  const settingsId = useId()
  const t = useDemoText()
  const siteContent = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = siteContent.current
    if (!element) return
    element.innerHTML = renderSiteHeaderContent('demo', './', readDemoLocale())
    return bindSiteHeader(element, ({ locale, scheme }) => {
      onSetLocale(locale)
      onSetColorScheme(scheme)
    })
  }, [onSetLocale, onSetColorScheme])

  return (
    <header className="cad-site-header" data-site-header>
      <div className="cad-site-content" ref={siteContent} />
      <Button
        id={settingsId}
        className="workbench-settings-trigger"
        appearance="filled-outlined"
      >
        {t('设置', 'Settings')}
      </Button>
      <Popover
        for={settingsId}
        placement="bottom-end"
        distance={10}
        withoutArrow
        aria-label={t('界面设置', 'Settings')}
        className="workbench-settings"
      >
        <div className="workbench-settings-heading">
          <strong>{t('界面设置', 'Settings')}</strong>
          <Button
            appearance="plain"
            className="workbench-close"
            data-popover="close"
            aria-label={t('关闭界面设置', 'Close settings')}
          >
            <span aria-hidden="true">×</span>
          </Button>
        </div>
        <label className="workbench-color-setting">
          <span>{t('强调色', 'Accent color')}</span>
          <input
            type="color"
            value={
              theme.accent ||
              (theme.colorScheme === 'light' ? '#0369a1' : '#7dd3fc')
            }
            onInput={(event) => onSetAccent(event.currentTarget.value)}
          />
        </label>
        {theme.accent && (
          <Button appearance="outlined" onClick={() => onSetAccent('')}>
            {t('恢复默认强调色', 'Reset accent color')}
          </Button>
        )}
        {workbenchModuleGroups.map(({ label, english, modules: group }) => (
          <fieldset key={label}>
            <legend>{t(label, english)}</legend>
            {group.map(([id, name, en]) => (
              <wa-checkbox
                key={id}
                size="s"
                checked={modules[id]}
                onchange={(event) =>
                  onSetModule(id, event.currentTarget.checked)
                }
              >
                {t(name, en)}
              </wa-checkbox>
            ))}
          </fieldset>
        ))}
        <Button appearance="outlined" onClick={onResetModules}>
          {t('恢复默认布局', 'Restore default layout')}
        </Button>
        <Button appearance="outlined" onClick={onResetSettings}>
          {t('恢复默认设置', 'Restore default settings')}
        </Button>
      </Popover>
    </header>
  )
}
