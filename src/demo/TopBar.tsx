import { useId } from 'react'
import { ArrowIcon, BrandIcon } from './icons'
import type { CadWorkbenchLocale } from '../index'
import { useDemoText } from './locale'
import {
  workbenchModuleGroups,
  type WorkbenchModules,
} from './workbenchModules'
import type { DemoWorkbenchTheme } from './workbenchTheme'

interface TopBarProps {
  locale: CadWorkbenchLocale
  onSetLocale(locale: CadWorkbenchLocale): void
  theme: DemoWorkbenchTheme
  onSetTheme(theme: DemoWorkbenchTheme): void
  modules: WorkbenchModules
  onSetModule(id: keyof WorkbenchModules, visible: boolean): void
  onResetModules(): void
}

export function TopBar({
  modules,
  onSetModule,
  onResetModules,
  locale,
  onSetLocale,
  theme,
  onSetTheme,
}: TopBarProps) {
  const settingsId = useId()
  const t = useDemoText()
  return (
    <header className="workbench-header">
      <div className="workbench-titlebar">
        <a
          href="/"
          className="workbench-brand"
          aria-label={t('CadCanvas 首页', 'CadCanvas home')}
        >
          <BrandIcon />
          <strong>CadCanvas</strong>
        </a>
        <span className="workbench-edition">
          {t('二维绘图工作台', '2D drafting workspace')}
        </span>
        <nav
          className="workbench-nav"
          aria-label={t('工作台导航', 'Workspace navigation')}
        >
          <a href="/perf.html">{t('性能测试', 'Performance')}</a>
          <a
            href="https://www.leaferjs.com/"
            target="_blank"
            rel="noreferrer"
            className="workbench-leafer"
          >
            Leafer UI <ArrowIcon />
          </a>
          <button
            type="button"
            popoverTarget={settingsId}
            className="workbench-view-button"
          >
            {t('界面设置', 'Settings')}
          </button>
        </nav>
        <div
          id={settingsId}
          popover="auto"
          aria-label={t('界面设置', 'Settings')}
          className="workbench-settings"
        >
          <div className="workbench-settings-heading">
            <strong>{t('界面设置', 'Settings')}</strong>
            <button
              type="button"
              popoverTarget={settingsId}
              popoverTargetAction="hide"
              aria-label={t('关闭界面设置', 'Close settings')}
            >
              ×
            </button>
          </div>
          <label className="workbench-locale">
            <span>{t('语言', 'Language')}</span>
            <select
              value={locale}
              onChange={(event) =>
                onSetLocale(event.target.value === 'en' ? 'en' : 'zh-CN')
              }
            >
              <option value="zh-CN" lang="zh-CN">
                简体中文
              </option>
              <option value="en" lang="en">
                English
              </option>
            </select>
          </label>
          <label className="workbench-locale">
            <span>{t('工作台配色', 'Workbench theme')}</span>
            <select
              value={theme.colorScheme}
              onChange={(event) =>
                onSetTheme({
                  ...theme,
                  colorScheme:
                    event.target.value === 'light' ? 'light' : 'dark',
                })
              }
            >
              <option value="dark">{t('深色', 'Dark')}</option>
              <option value="light">{t('浅色', 'Light')}</option>
            </select>
          </label>
          <label className="workbench-locale">
            <span>{t('强调色', 'Accent color')}</span>
            <input
              type="color"
              value={
                theme.accent ||
                (theme.colorScheme === 'light' ? '#0369a1' : '#7dd3fc')
              }
              onInput={(event) =>
                onSetTheme({ ...theme, accent: event.currentTarget.value })
              }
            />
          </label>
          {theme.accent && (
            <button
              type="button"
              className="workbench-reset"
              onClick={() => onSetTheme({ ...theme, accent: '' })}
            >
              {t('恢复默认强调色', 'Reset accent color')}
            </button>
          )}
          {workbenchModuleGroups.map(({ label, english, modules: group }) => (
            <fieldset key={label}>
              <legend>{t(label, english)}</legend>
              {group.map(([id, name, en]) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={modules[id]}
                    onChange={(event) => onSetModule(id, event.target.checked)}
                  />
                  {t(name, en)}
                </label>
              ))}
            </fieldset>
          ))}
          <button
            type="button"
            className="workbench-reset"
            onClick={onResetModules}
          >
            {t('恢复默认布局', 'Restore default layout')}
          </button>
        </div>
      </div>
    </header>
  )
}
