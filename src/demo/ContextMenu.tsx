import { useEffect, useLayoutEffect, useRef } from 'react'
import Dropdown from '@awesome.me/webawesome/dist/react/dropdown/index.js'
import DropdownItem from '@awesome.me/webawesome/dist/react/dropdown-item/index.js'
import {
  isCadResolvedContextMenuSeparatorData,
  type CadResolvedContextMenuEntry,
} from '../index'
import { useDemoText } from './locale'
import type { ContextMenuState } from './useCadDemo'

interface ContextMenuProps {
  menu: ContextMenuState | null
  returnFocusTo: { readonly current: HTMLElement | null }
  onAction(id: string): void
  onClose(): void
}

function menuItems(
  items: readonly CadResolvedContextMenuEntry[],
  nested = false,
) {
  const slot = nested ? 'submenu' : undefined
  return items.map((item, index) => {
    if (isCadResolvedContextMenuSeparatorData(item)) {
      return <hr key={`separator-${index}`} slot={slot} />
    }
    return (
      <DropdownItem
        key={item.id}
        slot={slot}
        value={item.id}
        aria-label={item.label}
        disabled={item.disabled}
        variant={item.danger ? 'danger' : 'default'}
      >
        {item.label}
        {item.icon && (
          <span slot="icon" aria-hidden="true">
            {item.icon}
          </span>
        )}
        {item.shortcut && (
          <span slot="details" className="workbench-menu-shortcut">
            {item.shortcut}
          </span>
        )}
        {item.items && menuItems(item.items, true)}
      </DropdownItem>
    )
  })
}

/** CadCanvas resolves the actions; Web Awesome owns menu navigation and dismissal. */
export function ContextMenu({
  menu,
  returnFocusTo,
  onAction,
  onClose,
}: ContextMenuProps) {
  const t = useDemoText()
  const rootRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLElementTagNameMap['wa-dropdown']>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const menuLabel = t('右键菜单', 'Context menu')
  const shown = menu !== null

  useLayoutEffect(() => {
    const previous = document.activeElement
    if (shown)
      previousFocusRef.current =
        previous instanceof HTMLElement && previous !== document.body
          ? previous
          : returnFocusTo.current
  }, [shown, returnFocusTo])

  useLayoutEffect(() => {
    const dropdown = dropdownRef.current
    if (!dropdown || !menu) return
    let active = true
    void dropdown.updateComplete.then(() => {
      if (!active) return
      const panel = dropdown.shadowRoot?.querySelector('[part="menu"]')
      panel?.setAttribute('aria-label', menuLabel)
      // Only the trigger and submenu items can be expanded, not the menu.
      panel?.removeAttribute('aria-expanded')
    })
    return () => {
      active = false
    }
  }, [menu, menuLabel])

  useEffect(() => {
    if (!shown) return
    const onWheel = (event: WheelEvent) => {
      if (rootRef.current && !event.composedPath().includes(rootRef.current))
        onClose()
    }
    window.addEventListener('wheel', onWheel, { capture: true, passive: true })
    window.addEventListener('resize', onClose)
    window.addEventListener('blur', onClose)
    return () => {
      window.removeEventListener('wheel', onWheel, true)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('blur', onClose)
    }
  }, [shown, onClose])

  if (!menu) return null
  const restoreFocus = () => {
    if (rootRef.current?.contains(document.activeElement)) {
      previousFocusRef.current?.focus({ preventScroll: true })
    }
  }
  return (
    <div
      ref={rootRef}
      className="workbench-context-menu"
      style={{ left: menu.x, top: menu.y }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Dropdown
        // Re-anchor a new invocation even if the old menu is still visible.
        key={`${menu.x}:${menu.y}`}
        ref={dropdownRef}
        open
        size="s"
        onWaAfterHide={() => {
          restoreFocus()
          onClose()
        }}
        onWaSelect={(event) => {
          const item = event.detail.item
          if (isDropdownItem(item) && item.value) {
            restoreFocus()
            onAction(item.value)
          }
        }}
      >
        <span
          slot="trigger"
          className="workbench-context-anchor"
          aria-hidden="true"
        />
        {menuItems(menu.data.items)}
      </Dropdown>
    </div>
  )
}

function isDropdownItem(
  item: Element,
): item is HTMLElementTagNameMap['wa-dropdown-item'] {
  return item.localName === 'wa-dropdown-item'
}
