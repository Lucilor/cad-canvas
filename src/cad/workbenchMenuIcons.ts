const outlineIcons: Readonly<Record<string, string>> = {
  import: 'M2 5h5l2 2h7l-2 7H2z M2 6V3h5l2 2h5v2',
  save: 'M3 2h10l3 3v11H2V2z M5 2v5h7V2 M5 16v-6h8v6',
  image: 'M2 3h14v12H2z M2 13l4-4 3 3 3-4 4 5 M6 6h.1',
  copy: 'M6 2h10v11H6z M12 13v3H2V6h4',
  move: 'M9 1v16 M1 9h16 M6 4l3-3 3 3 M6 14l3 3 3-3 M4 6l-3 3 3 3 M14 6l3 3-3 3',
  rotate: 'M14 5a6 6 0 1 0 1 7 M14 1v4h-4',
  mirror: 'M9 2v14 M6 4 2 14h4z M12 4l4 10h-4z',
  trim: 'M6 2v14 M2 11l8-4 M12 6l4-2 M11 9l4 3 M15 9l-4 3',
  extend: 'M14 2v14 M2 9h10 M9 6l3 3-3 3',
  paste: 'M6 4H3v12h12V4h-3 M6 2h6v4H6z',
  delete: 'M2 5h14 M7 5V2h4v3 M4 5l1 11h8l1-11 M7.5 8v5 M10.5 8v5',
  'select-all': 'M6 2H2v4 M12 2h4v4 M16 12v4h-4 M6 16H2v-4 M6 6h6v6H6z',
  'clear-selection':
    'M6 2H2v4 M12 2h4v4 M16 12v4h-4 M6 16H2v-4 M7 7l4 4 M11 7l-4 4',
  'expand-all': 'M3 8h12 M6 5l3-3 3 3 M3 10h12 M6 13l3 3 3-3',
  'collapse-all': 'M3 8h12 M6 2l3 3 3-3 M3 10h12 M6 16l3-3 3 3',
  zoom: 'M12 12l4 4 M13 8a5 5 0 1 1-10 0a5 5 0 1 1 10 0',
  fit: 'M7 3H3v4 M11 3h4v4 M15 11v4h-4 M7 15H3v-4 M6 6h6v6H6z',
  'zoom-in': 'M12 12l4 4 M13 8a5 5 0 1 1-10 0a5 5 0 1 1 10 0 M6 8h4 M8 6v4',
  'zoom-out': 'M12 12l4 4 M13 8a5 5 0 1 1-10 0a5 5 0 1 1 10 0 M6 8h4',
  'actual-size': 'M6 2H2v4 M12 2h4v4 M16 12v4h-4 M6 16H2v-4 M7 7l2-1v6 M7 12h4',
  snap: 'M4 4h10v10H4z M9 1v3 M9 14v3 M1 9h3 M14 9h3',
  ortho: 'M3 3v12h12 M3 10h5v5',
  pointer: 'M4 2l9 8-5 1-4 4z',
  dimensions: 'M4 4h10v10H4z M2 4h4 M4 2v4 M12 14h4 M14 12v4',
  check: 'M3 9l4 4 8-8',
  line: 'M2 16 16 2 M1.5 15.5h1v1h-1z M15.5 1.5h1v1h-1z',
  polyline: 'M2 15h9a4 4 0 0 0 0-8H8 M2 14.5v1 M8 6.5v1',
  circle: 'M9 1.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 1 0 0-15 M9 9l3-3',
  arc: 'M2 16A14 14 0 0 1 16 2 M2 15.5v1 M15.5 2h1',
  rectangle: 'M2 4h14v10H2z',
  text: 'M2 16 9 2l7 14 M5 11h8',
  dimension: 'M2 3v12 M16 3v12 M2 8h14 M5 6 2 8l3 2 M13 6l3 2-3 2',
  leader: 'M2 15l6-7h7 M2 15h4 M2 15v-4',
}

export function createCadMenuIcon(
  doc: Document,
  icon: string,
): SVGSVGElement | undefined {
  if (!Object.hasOwn(outlineIcons, icon)) return
  const namespace = 'http://www.w3.org/2000/svg'
  const svg = doc.createElementNS(namespace, 'svg')
  svg.setAttribute('viewBox', '0 0 18 18')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  const path = doc.createElementNS(namespace, 'path')
  path.setAttribute('d', outlineIcons[icon])
  path.setAttribute('fill', 'none')
  path.setAttribute('stroke', 'currentColor')
  path.setAttribute('stroke-width', '1.25')
  path.setAttribute('stroke-linecap', 'round')
  path.setAttribute('stroke-linejoin', 'round')
  svg.append(path)
  return svg
}
