import type { CadCanvas, CadWorkbenchLocale } from '../index'
import { demoText } from './locale'

const fields = [
  ['drawingNumber', '图号', 'Drawing number'],
  ['revision', '版本', 'Revision'],
  ['notes', '备注', 'Notes'],
] as const

export function mountDemoDrawingPropertiesForm(
  doc: Document,
  canvas: Pick<
    CadCanvas,
    | 'workbench'
    | 'on'
    | 'getDocumentProperties'
    | 'setDocumentProperties'
    | 'runOperation'
  >,
  locale: CadWorkbenchLocale,
) {
  const workbench = canvas.workbench
  if (!workbench) return undefined

  const form = doc.createElement('form')
  form.className = 'demo-drawing-properties'
  const heading = doc.createElement('h3')
  const status = doc.createElement('p')
  status.className = 'cad-inspector-hint'
  status.setAttribute('role', 'status')
  const controls = fields.map(([key, zh, en]) => {
    const label = doc.createElement('label')
    const caption = doc.createElement('span')
    const input =
      key === 'notes'
        ? doc.createElement('textarea')
        : doc.createElement('input')
    label.className = 'cad-inspector-field'
    input.name = key
    if ('rows' in input) input.rows = 3
    else input.spellcheck = false
    label.append(caption, input)
    return { key, zh, en, label, caption, input, saved: '' }
  })
  form.append(heading, ...controls.map(({ label }) => label), status)

  let language = locale
  function setLocale(next: CadWorkbenchLocale) {
    language = next
    heading.textContent = demoText(next, '自定义属性', 'Custom properties')
    form.setAttribute('aria-label', heading.textContent)
    for (const { zh, en, caption } of controls)
      caption.textContent = demoText(next, zh, en)
    status.textContent = ''
  }

  function sync(resetDraft = false) {
    const properties = canvas.getDocumentProperties()
    for (const field of controls) {
      const value = properties[field.key]
      const next = typeof value === 'string' ? value : ''
      if (resetDraft || next !== field.saved) field.input.value = next
      field.saved = next
    }
  }

  form.addEventListener('input', () => {
    status.textContent = ''
  })
  form.addEventListener('submit', (event) => event.preventDefault())
  for (const field of controls) {
    const { key, input } = field
    function commit() {
      if (input.value === field.saved) return
      const value = input.value.trim()
      if (value === field.saved) {
        input.value = field.saved
        return
      }
      try {
        const properties = canvas.getDocumentProperties()
        if (value) properties[key] = value
        else delete properties[key]
        canvas.runOperation('inspector.updateDocument', () =>
          canvas.setDocumentProperties(properties),
        )
        status.textContent = ''
      } catch {
        status.textContent = demoText(
          language,
          '无法更新属性，请重试。',
          'Unable to update the property. Please try again.',
        )
      }
    }
    input.addEventListener('blur', commit)
    if (key !== 'notes') {
      input.addEventListener('keydown', (rawEvent) => {
        const event = rawEvent as KeyboardEvent
        if (event.key !== 'Enter' || event.isComposing) return
        event.preventDefault()
        event.stopPropagation()
        commit()
      })
    }
  }

  const remove = workbench.addInspectorForm('document', form)
  if (!remove) return undefined
  setLocale(locale)
  sync(true)
  const stop = canvas.on('documentChange', ({ reason }) => {
    sync(reason === 'import')
    status.textContent = ''
  })
  return {
    setLocale,
    destroy: () => {
      stop()
      remove()
    },
  }
}
