import * as React from 'react'
import '@awesome.me/webawesome/dist/components/select/select.js'
import '@awesome.me/webawesome/dist/components/checkbox/checkbox.js'
import WebAwesomeButton from '@awesome.me/webawesome/dist/react/button/index.js'
import type WaButton from '@awesome.me/webawesome/dist/components/button/button.js'

export { default as Option } from '@awesome.me/webawesome/dist/react/option/index.js'
export { default as Popover } from '@awesome.me/webawesome/dist/react/popover/index.js'

type ButtonProps = Omit<React.ComponentProps<typeof WebAwesomeButton>, 'ref'>

export function Button({
  'aria-haspopup': hasPopup,
  'aria-label': label,
  'aria-pressed': pressed,
  size = 'xs',
  ...props
}: ButtonProps) {
  const ref = React.useRef<WaButton>(null)
  React.useLayoutEffect(() => {
    const host = ref.current
    if (!host) return
    let active = true
    // The actual button owns the semantics inside the shadow root, not the host.
    void host.updateComplete.then(() => {
      if (!active) return
      host.button.ariaHasPopup =
        hasPopup === undefined ? null : String(hasPopup)
      host.button.ariaLabel = label ?? null
      host.button.ariaPressed = pressed === undefined ? null : String(pressed)
    })
    return () => {
      active = false
    }
  }, [hasPopup, label, pressed])
  return <WebAwesomeButton {...props} ref={ref} size={size} />
}

type SelectElement = HTMLElementTagNameMap['wa-select']
type CheckboxElement = HTMLElementTagNameMap['wa-checkbox']
type CustomControlProps<E extends HTMLElement> = React.Attributes &
  React.HTMLAttributes<E> & {
    size?: 'xs' | 's'
    onchange?: (event: Event & { currentTarget: E }) => void
  }

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'wa-select': CustomControlProps<SelectElement> & {
        value: string
        label: string
        disabled?: boolean
        placeholder?: string
      }
      'wa-checkbox': CustomControlProps<CheckboxElement> & {
        checked: boolean
      }
    }
  }
}
