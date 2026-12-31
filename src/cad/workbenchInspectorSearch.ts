import type { CadWorkbenchLocale } from './workbenchLocale'

const titles =
  'summary, h1, h2, h3, h4, h5, h6, legend, label, wa-input, wa-select, wa-textarea, wa-checkbox, .cad-inspector-color'

export function getInspectorSearchTitles(panel: HTMLElement) {
  return Array.from(panel.querySelectorAll<HTMLElement>(titles)).flatMap(
    (target) => {
      if (target.closest('[hidden]')) return []
      let title: string | null
      if (target.localName.startsWith('wa-')) {
        const label = 'label' in target ? target.label : undefined
        title =
          (typeof label === 'string' && label) ||
          (target.localName === 'wa-checkbox' ? target.textContent : '')
      } else if (target.localName === 'label') {
        // A wrapping label can contain a select or textarea; their values aren't titles.
        const label = target.cloneNode(true) as HTMLElement
        for (const control of label.querySelectorAll('input, select, textarea'))
          control.remove()
        title = label.textContent
      } else if (target.classList.contains('cad-inspector-color')) {
        title = target.firstElementChild?.textContent ?? ''
      } else title = target.textContent
      if (!title?.trim()) return []
      const groups: string[] = []
      for (
        let parent = target.parentElement;
        parent && parent !== panel;
        parent = parent.parentElement
      ) {
        if (parent.localName !== 'details') continue
        const summary = parent.querySelector(':scope > summary')
        if (summary && summary !== target && summary.textContent?.trim())
          groups.unshift(summary.textContent.trim())
      }
      return [{ title: title.trim(), target, groups }]
    },
  )
}

interface SearchResult {
  title: string
  context: string
  select(): void
}

const labels = {
  en: { search: 'Search property titles', empty: 'No matching titles' },
  'zh-CN': { search: '搜索属性标题', empty: '未找到匹配的标题' },
}
let nextId = 0

export function createInspectorSearch(
  doc: Document,
  collect: () => SearchResult[],
) {
  const node = doc.createElement('div')
  const input = doc.createElement('input')
  const popup = doc.createElement('div')
  const list = doc.createElement('div')
  const empty = doc.createElement('div')
  const id = `cad-inspector-search-${++nextId}`
  node.className = 'cad-inspector-search'
  popup.className = 'cad-inspector-search-popup'
  popup.hidden = true
  list.id = id
  list.setAttribute('role', 'listbox')
  empty.className = 'cad-inspector-search-empty'
  empty.setAttribute('role', 'status')
  input.type = 'search'
  input.autocomplete = 'off'
  input.spellcheck = false
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-autocomplete', 'list')
  input.setAttribute('aria-controls', id)
  input.setAttribute('aria-expanded', 'false')
  popup.append(list, empty)
  node.append(input, popup)

  let locale: CadWorkbenchLocale = 'en'
  let results: SearchResult[] = []
  let options: HTMLElement[] = []
  let active = -1

  function close() {
    popup.hidden = true
    input.setAttribute('aria-expanded', 'false')
    input.removeAttribute('aria-activedescendant')
    results = []
    options = []
    list.replaceChildren()
  }

  function choose(result: SearchResult) {
    if (popup.hidden || !results.includes(result)) return
    close()
    input.value = ''
    result.select()
  }

  function update() {
    const query = input.value.trim().toLocaleLowerCase(locale)
    if (!query) {
      close()
      return
    }
    results = collect().filter(({ title }) =>
      title.toLocaleLowerCase(locale).includes(query),
    )
    active = -1
    input.removeAttribute('aria-activedescendant')
    options = results.map((result, index) => {
      const option = doc.createElement('div')
      option.id = `${id}-${index}`
      option.className = 'cad-inspector-search-option'
      option.setAttribute('role', 'option')
      option.setAttribute('aria-selected', 'false')
      const title = doc.createElement('span')
      title.textContent = result.title
      const context = doc.createElement('small')
      context.textContent = result.context
      option.append(title, context)
      option.addEventListener('click', () => choose(result))
      return option
    })
    list.replaceChildren(...options)
    popup.scrollTop = 0
    list.hidden = options.length === 0
    empty.hidden = options.length > 0
    popup.hidden = false
    input.setAttribute('aria-expanded', String(options.length > 0))
  }

  // Keep focus on the combobox until the result is activated, without blocking touch scrolling.
  list.addEventListener('mousedown', (event) => event.preventDefault())
  input.addEventListener('blur', close)
  input.addEventListener('focus', update)
  input.addEventListener('input', update)
  input.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return
    if (event.key === 'Escape' && !popup.hidden) {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (popup.hidden) update()
      if (!options.length || popup.hidden) return
      event.preventDefault()
      options[active]?.setAttribute('aria-selected', 'false')
      active =
        event.key === 'ArrowDown'
          ? Math.min(active + 1, options.length - 1)
          : active < 0
            ? options.length - 1
            : Math.max(active - 1, 0)
      const option = options[active]
      option.setAttribute('aria-selected', 'true')
      input.setAttribute('aria-activedescendant', option.id)
      const item = option.getBoundingClientRect()
      const viewport = popup.getBoundingClientRect()
      if (item.top < viewport.top) popup.scrollTop += item.top - viewport.top
      else if (item.bottom > viewport.bottom)
        popup.scrollTop += item.bottom - viewport.bottom
    } else if (event.key === 'Enter' && !popup.hidden && results.length) {
      event.preventDefault()
      choose(results[Math.max(0, active)])
    }
  })

  return {
    node,
    refresh() {
      if (popup.hidden) return false
      update()
      return true
    },
    setLocale(next: CadWorkbenchLocale) {
      locale = next
      input.placeholder = labels[next].search
      input.setAttribute('aria-label', labels[next].search)
      list.setAttribute('aria-label', labels[next].search)
      empty.textContent = labels[next].empty
    },
  }
}
