import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import {
  isCadResolvedContextMenuSeparatorData,
  type CadResolvedContextMenuEntry,
} from '../index'
import type { ContextMenuState } from './useCadDemo'

interface ContextMenuProps {
  menu: ContextMenuState | null
  onAction(id: string): void
  onClose(): void
}

interface MenuPanelProps {
  items: readonly CadResolvedContextMenuEntry[]
  onAction(id: string): void
  onClose(): void
  onBack?: () => void
  nested?: boolean
}

const ITEM_CLASS =
  'flex w-full items-center gap-2.5 rounded-md border-0 bg-transparent px-2.5 py-2 text-left text-[13px] leading-none font-medium outline-none transition-colors duration-100 enabled:hover:bg-[rgba(56,189,248,0.16)] enabled:hover:text-[#f8fafc] focus-visible:bg-[rgba(56,189,248,0.2)] focus-visible:text-white disabled:cursor-default disabled:opacity-35'

const PANEL_CLASS =
  'min-w-51 max-w-77.5 rounded-[11px] border border-[rgba(141,180,214,0.24)] bg-[#0f1a2b]/98 p-1.5 text-[#dbe7f5] shadow-[0_22px_55px_rgba(0,0,0,0.5),0_4px_14px_rgba(0,0,0,0.32)] backdrop-blur-md'

function focusableButtons(panel: HTMLElement): HTMLButtonElement[] {
  return [
    ...panel.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'),
  ].filter(
    (button) => !button.disabled && button.closest('[role="menu"]') === panel,
  )
}

function focusButton(button: HTMLButtonElement | undefined): void {
  if (button) button.focus({ preventScroll: true })
}

function MenuPanel({
  items,
  onAction,
  onClose,
  onBack,
  nested = false,
}: MenuPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [openSubmenuId, setOpenSubmenuId] = useState<string | null>(null)
  const [openLeft, setOpenLeft] = useState(false)

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    if (nested) {
      const rect = panel.getBoundingClientRect()
      if (rect.right > window.innerWidth - 8) setOpenLeft(true)
      focusButton(focusableButtons(panel)[0])
    } else {
      const first = focusableButtons(panel)[0]
      if (first) first.focus({ preventScroll: true })
      else panel.focus({ preventScroll: true })
    }
  }, [nested])

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const panel = panelRef.current
    if (!panel) return
    event.stopPropagation()
    const active = document.activeElement
    const buttons = focusableButtons(panel)
    const current = buttons.findIndex(
      (button) => button === active || button.contains(active),
    )
    switch (event.key) {
      case 'Escape':
        event.preventDefault()
        event.stopPropagation()
        if (nested && onBack) onBack()
        else onClose()
        break
      case 'Tab':
        event.preventDefault()
        onClose()
        break
      case 'ArrowDown': {
        event.preventDefault()
        event.stopPropagation()
        setOpenSubmenuId(null)
        focusButton(buttons[(current + 1 + buttons.length) % buttons.length])
        break
      }
      case 'ArrowUp': {
        event.preventDefault()
        event.stopPropagation()
        setOpenSubmenuId(null)
        focusButton(buttons[(current - 1 + buttons.length) % buttons.length])
        break
      }
      case 'Home':
        event.preventDefault()
        event.stopPropagation()
        setOpenSubmenuId(null)
        focusButton(buttons[0])
        break
      case 'End':
        event.preventDefault()
        event.stopPropagation()
        setOpenSubmenuId(null)
        focusButton(buttons.at(-1))
        break
      case 'ArrowRight': {
        const item = items.find(
          (entry) =>
            !isCadResolvedContextMenuSeparatorData(entry) &&
            entry.id === active?.getAttribute('data-menu-id'),
        )
        if (
          item &&
          !isCadResolvedContextMenuSeparatorData(item) &&
          item.items
        ) {
          event.preventDefault()
          event.stopPropagation()
          setOpenSubmenuId(item.id)
        }
        break
      }
      case 'ArrowLeft':
        if (nested && onBack) {
          event.preventDefault()
          event.stopPropagation()
          onBack()
        }
        break
    }
  }

  return (
    <div
      ref={panelRef}
      role="menu"
      tabIndex={-1}
      aria-label={nested ? '子菜单' : '右键菜单'}
      className={`${PANEL_CLASS} relative`}
      onKeyDown={handleKeyDown}
    >
      {items.map((item, index) => {
        if (isCadResolvedContextMenuSeparatorData(item)) {
          return (
            <div
              key={`separator-${index}`}
              role="separator"
              className="mx-1.5 my-1 h-px bg-[rgba(148,176,208,0.16)]"
            />
          )
        }
        const children = item.items
        const hasChildren = children !== undefined && children.length > 0
        const submenuOpen = hasChildren && openSubmenuId === item.id
        const danger = item.danger && !item.disabled
        return (
          <div
            key={item.id}
            className="relative"
            onMouseEnter={() => {
              if (hasChildren) setOpenSubmenuId(item.id)
              else setOpenSubmenuId(null)
            }}
            onMouseLeave={() => {
              if (hasChildren) setOpenSubmenuId(null)
            }}
          >
            <button
              type="button"
              role="menuitem"
              data-menu-id={item.id}
              data-danger={danger ? 'true' : undefined}
              className={`${ITEM_CLASS} ${danger ? 'text-[#fda4af]' : ''} ${submenuOpen ? 'bg-[rgba(56,189,248,0.16)] text-[#f8fafc]' : ''}`}
              disabled={item.disabled}
              aria-haspopup={hasChildren ? 'menu' : undefined}
              aria-expanded={hasChildren ? submenuOpen : undefined}
              onClick={() => {
                if (hasChildren) setOpenSubmenuId(submenuOpen ? null : item.id)
                else onAction(item.id)
              }}
            >
              <span
                aria-hidden="true"
                className="grid size-4.5 flex-none place-items-center text-[15px] leading-none opacity-90"
              >
                {item.icon ?? ''}
              </span>
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.shortcut ? (
                <span className="flex-none font-mono text-[10px] font-medium text-[#8ea5bd]">
                  {item.shortcut}
                </span>
              ) : null}
              {hasChildren ? (
                <span
                  aria-hidden="true"
                  className="flex-none text-[12px] text-[#8ea5bd]"
                >
                  ▸
                </span>
              ) : null}
            </button>
            {hasChildren && submenuOpen ? (
              <div
                className={`absolute top-0 z-10 ${openLeft ? 'right-full pr-1.5' : 'left-full pl-1.5'}`}
              >
                <MenuPanel
                  items={children}
                  onAction={onAction}
                  onClose={onClose}
                  onBack={() => {
                    setOpenSubmenuId(null)
                    window.requestAnimationFrame(() => {
                      panelRef.current
                        ?.querySelector<HTMLButtonElement>(
                          `button[data-menu-id="${CSS.escape(item.id)}"]`,
                        )
                        ?.focus({ preventScroll: true })
                    })
                  }}
                  nested
                />
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

/** Application-owned context menu UI. CadCanvas only supplies resolved data. */
export function ContextMenu({ menu, onAction, onClose }: ContextMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || !menu) return
    const rect = root.getBoundingClientRect()
    const left = Math.max(
      8,
      Math.min(menu.x, window.innerWidth - rect.width - 8),
    )
    const top = Math.max(
      8,
      Math.min(menu.y, window.innerHeight - rect.height - 8),
    )
    root.style.left = `${left}px`
    root.style.top = `${top}px`
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const onPointerDown = (event: PointerEvent): void => {
      const root = rootRef.current
      if (
        root &&
        event.target instanceof Node &&
        !root.contains(event.target)
      ) {
        onClose()
      }
    }
    const onWheel = (event: WheelEvent): void => {
      const root = rootRef.current
      if (
        root &&
        event.target instanceof Node &&
        !root.contains(event.target)
      ) {
        onClose()
      }
    }
    const onResize = (): void => onClose()
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('wheel', onWheel, { capture: true, passive: true })
    window.addEventListener('resize', onResize)
    window.addEventListener('blur', onResize)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('wheel', onWheel, true)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('blur', onResize)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [menu, onClose])

  if (!menu || typeof document === 'undefined') return null
  return createPortal(
    <div
      ref={rootRef}
      className="fixed z-2147483000"
      style={{ left: menu.x, top: menu.y }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <MenuPanel
        items={menu.data.items}
        onAction={onAction}
        onClose={onClose}
      />
    </div>,
    document.body,
  )
}
