import { useId } from 'react'
import { ArrowIcon, BrandIcon } from './icons'
import type { CadWorkbenchLocale } from '../index'
import { useDemoText } from './locale'
import {
  workbenchModuleGroups,
  type WorkbenchModules,
} from './workbenchModules'
import type { DemoWorkbenchTheme } from './workbenchTheme'
import { Button, Option, Popover } from './controls'

interface TopBarProps {
  locale: CadWorkbenchLocale
  onSetLocale(locale: CadWorkbenchLocale): void
  theme: DemoWorkbenchTheme
  onSetTheme(theme: DemoWorkbenchTheme): void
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
          href="./"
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
          <a href="./perf.html">{t('性能测试', 'Performance')}</a>
          <a href="./wiki/">{t('API 文档', 'API Wiki')}</a>
          <a
            href="https://www.leaferjs.com/"
            target="_blank"
            rel="noreferrer"
            className="workbench-leafer"
          >
            Leafer UI <ArrowIcon />
          </a>
          <Button id={settingsId} appearance="filled-outlined">
            {t('界面设置', 'Settings')}
          </Button>
        </nav>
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
          <wa-select
            size="xs"
            className="workbench-inline-select"
            label={t('语言', 'Language')}
            value={locale}
            onchange={(event) =>
              onSetLocale(event.currentTarget.value === 'en' ? 'en' : 'zh-CN')
            }
          >
            <Option value="zh-CN" lang="zh-CN">
              简体中文
            </Option>
            <Option value="en" lang="en">
              English
            </Option>
          </wa-select>
          <wa-select
            size="xs"
            className="workbench-inline-select"
            label={t('工作台配色', 'Workbench theme')}
            value={theme.colorScheme}
            onchange={(event) =>
              onSetTheme({
                ...theme,
                colorScheme:
                  event.currentTarget.value === 'light' ? 'light' : 'dark',
              })
            }
          >
            <Option value="dark">{t('深色', 'Dark')}</Option>
            <Option value="light">{t('浅色', 'Light')}</Option>
          </wa-select>
          <label className="workbench-color-setting">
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
            <Button
              appearance="outlined"
              onClick={() => onSetTheme({ ...theme, accent: '' })}
            >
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
      </div>
    </header>
  )
}
