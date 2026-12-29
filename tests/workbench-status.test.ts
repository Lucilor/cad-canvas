import { expect, test } from 'bun:test'
import type { CadCanvas } from '../src/cad/CadCanvas'
import { MAX_CAD_ZOOM, MIN_CAD_ZOOM } from '../src/cad/viewport'
import {
  cadSliderToZoom,
  cadZoomToSlider,
  mountCadWorkbenchStatus,
} from '../src/cad/workbenchStatus'

test('status zoom slider covers the full CAD zoom range logarithmically', () => {
  const min = cadZoomToSlider(MIN_CAD_ZOOM)
  const max = cadZoomToSlider(MAX_CAD_ZOOM)
  expect(cadSliderToZoom(min)).toBe(MIN_CAD_ZOOM)
  expect(cadSliderToZoom(max)).toBe(MAX_CAD_ZOOM)
  expect(cadSliderToZoom((min + max) / 2)).toBeCloseTo(
    Math.sqrt(MIN_CAD_ZOOM * MAX_CAD_ZOOM),
  )
  for (let i = min; i <= max; i += 10) {
    expect(cadZoomToSlider(cadSliderToZoom(i))).toBe(i)
  }
})

test('status bar drafting buttons toggle and reflect canvas drafting modes', () => {
  class Node {
    readonly ownerDocument = {
      createElement: () => new Node(),
      createElementNS: () => new Node(),
    }
    readonly children: Node[] = []
    readonly attributes = new Map<string, string>()
    className = ''
    textContent = ''
    hidden = false
    private onClick?: () => void

    append(...children: Node[]) {
      this.children.push(...children)
    }
    setAttribute(name: string, value: string) {
      this.attributes.set(name, value)
    }
    getAttribute(name: string) {
      return this.attributes.get(name)
    }
    addEventListener(type: string, callback: () => void) {
      if (type === 'click') this.onClick = callback
    }
    click() {
      this.onClick?.()
    }
  }

  const root = new Node()
  const listeners = new Map<string, () => void>()
  let snapEnabled = true
  let orthoEnabled = false
  const canvas = {
    getSelectionMode: () => 'single',
    getViewport: () => ({ zoom: 1 }),
    getObjectSnapEnabled: () => snapEnabled,
    getOrthoEnabled: () => orthoEnabled,
    setObjectSnapEnabled(enabled: boolean) {
      snapEnabled = enabled
      listeners.get('draftingChange')?.()
    },
    setOrthoEnabled(enabled: boolean) {
      orthoEnabled = enabled
      listeners.get('draftingChange')?.()
    },
    on(event: string, listener: () => void) {
      listeners.set(event, listener)
      return () => listeners.delete(event)
    },
  }
  const status = mountCadWorkbenchStatus(
    root as unknown as HTMLElement,
    new Node() as unknown as HTMLElement,
    canvas as unknown as CadCanvas,
    () => null,
    'zh-CN',
    (error) => {
      throw error
    },
  )
  status.setVisible(true)
  const [, mode, snap, ortho] = root.children
  expect(mode.className).toBe('cad-workbench-status-mode')
  expect(snap.children.at(-1)?.textContent).toBe('对象捕捉')
  expect(ortho.children.at(-1)?.textContent).toBe('正交模式')
  expect(snap.getAttribute('aria-pressed')).toBe('true')
  expect(ortho.getAttribute('aria-pressed')).toBe('false')

  snap.click()
  ortho.click()
  expect(snapEnabled).toBe(false)
  expect(orthoEnabled).toBe(true)
  expect(snap.getAttribute('aria-pressed')).toBe('false')
  expect(ortho.getAttribute('aria-pressed')).toBe('true')

  canvas.setObjectSnapEnabled(true)
  expect(snap.getAttribute('aria-pressed')).toBe('true')
  status.setVisible(false)
  canvas.setOrthoEnabled(false)
  status.setVisible(true)
  expect(ortho.getAttribute('aria-pressed')).toBe('false')
  status.setLocale('en')
  expect(snap.children.at(-1)?.textContent).toBe('Object Snap')
  expect(ortho.children.at(-1)?.textContent).toBe('Ortho')
  status.destroy()
  expect(listeners.has('draftingChange')).toBe(false)
})
