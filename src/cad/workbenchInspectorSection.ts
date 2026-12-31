/** A titled property form group with the browser's native disclosure behavior. */
export function createCadInspectorSection(
  doc: Document,
  title: string,
  open = true,
) {
  const node = doc.createElement('details')
  node.className = 'cad-inspector-section'
  node.open = open
  const summary = doc.createElement('summary')
  const body = doc.createElement('div')
  body.className = 'cad-inspector-section-body'
  body.setAttribute('role', 'group')
  function setTitle(value: string) {
    summary.textContent = value
    body.setAttribute('aria-label', value)
  }
  setTitle(title)
  node.append(summary, body)
  return { node, body, setTitle }
}

export function normalizeCadInspectorSectionStates(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return
  const entries = Object.entries(value).filter(
    (entry): entry is [string, boolean] =>
      entry[0].trim() !== '' && typeof entry[1] === 'boolean',
  )
  return entries.length ? Object.fromEntries(entries) : undefined
}

export interface CadInspectorSectionOptions {
  initial?: Readonly<Record<string, boolean>>
  onChange?: (states: Record<string, boolean> | undefined) => void
}

const disclosureSelector =
  'details:is(.cad-inspector-section, .cad-inspector-entity)'

export function createCadInspectorSectionState(
  root: HTMLElement,
  options?: CadInspectorSectionOptions,
) {
  const states = new Map(Object.entries(options?.initial ?? {}))
  const groups = new WeakMap<
    HTMLDetailsElement,
    { key: string; defaultOpen: boolean; render?: () => void }
  >()

  function record(node: HTMLDetailsElement) {
    const group = groups.get(node)
    if (!group || node.open === (states.get(group.key) ?? group.defaultOpen))
      return false
    if (node.open === group.defaultOpen) states.delete(group.key)
    else states.set(group.key, node.open)
    return true
  }

  function save() {
    options?.onChange?.(states.size ? Object.fromEntries(states) : undefined)
  }

  return {
    bind(
      node: HTMLDetailsElement,
      key: string,
      defaultOpen = true,
      render?: () => void,
    ) {
      groups.set(node, { key, defaultOpen, render })
      node.open = states.get(key) ?? defaultOpen
      node.addEventListener('toggle', () => {
        if (!root.contains(node)) return
        if (record(node)) save()
        render?.()
      })
    },
    setAll(panel: HTMLElement, open: boolean) {
      if (open) {
        // Open lazy entity rows before collecting their form groups.
        for (const node of panel.querySelectorAll<HTMLDetailsElement>(
          'details.cad-inspector-entity',
        )) {
          if (node.open) continue
          node.open = true
          groups.get(node)?.render?.()
        }
      }
      let changed = false
      for (const node of panel.querySelectorAll<HTMLDetailsElement>(
        disclosureSelector,
      )) {
        node.open = open
        if (record(node)) changed = true
      }
      if (changed) save()
    },
    reset() {
      states.clear()
      for (const node of root.querySelectorAll<HTMLDetailsElement>(
        disclosureSelector,
      )) {
        const group = groups.get(node)
        if (group) node.open = group.defaultOpen
      }
    },
  }
}

export type CadInspectorSectionState = ReturnType<
  typeof createCadInspectorSectionState
>
