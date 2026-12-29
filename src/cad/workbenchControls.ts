import '@awesome.me/webawesome/dist/components/button/button.js'
import '@awesome.me/webawesome/dist/components/checkbox/checkbox.js'
import '@awesome.me/webawesome/dist/components/input/input.js'
import '@awesome.me/webawesome/dist/components/select/select.js'
import '@awesome.me/webawesome/dist/components/textarea/textarea.js'

export function workbenchButton(
  doc: Document,
  appearance: 'plain' | 'outlined' = 'plain',
) {
  const button = doc.createElement('wa-button')
  button.size = 'xs'
  button.appearance = appearance
  return button
}

export function workbenchInput(doc: Document) {
  const input = doc.createElement('wa-input')
  input.size = 's'
  return input
}

export function workbenchSelect(doc: Document) {
  const select = doc.createElement('wa-select')
  select.size = 's'
  return select
}

export function workbenchOption(doc: Document, value: string, label: string) {
  const option = doc.createElement('wa-option')
  option.value = value
  option.textContent = label
  return option
}

/** WaButton's accessible button is inside its shadow root. */
export function setWorkbenchButtonAria(
  button: HTMLElementTagNameMap['wa-button'],
  name: `aria-${string}`,
  value: string,
) {
  button.setAttribute(name, value)
  if (button.button) button.button.setAttribute(name, value)
  else if (button.updateComplete) {
    void button.updateComplete.then(() => {
      button.button?.setAttribute(name, button.getAttribute(name) ?? value)
    })
  }
}
