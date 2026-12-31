import { expect, test } from 'bun:test'
import { renderSiteHeader } from '../src/site/header'
import { normalizeSiteTheme, resolveSiteTheme } from '../src/site/theme'

test('all three pages share the same header navigation and preference controls', () => {
  const headers = [
    renderSiteHeader('demo', './', 'en'),
    renderSiteHeader('performance', './', 'en'),
    renderSiteHeader('wiki', '../../', 'zh-CN'),
  ]
  for (const [header, page] of headers.map(
    (html, index) => [html, ['demo', 'performance', 'wiki'][index]] as const,
  )) {
    expect(header).toContain('class="cad-site-header"')
    expect(header).toContain(`aria-current="page" data-site-copy="${page}"`)
    expect(header.match(/aria-current="page"/g)).toHaveLength(1)
    expect(header).toContain('<select data-site-language>')
    expect(header).toContain('<select data-site-theme>')
    expect(
      Array.from(
        header.matchAll(/value="(system|light|dark)"/g),
        (match) => match[1],
      ),
    ).toEqual(['system', 'light', 'dark'])
  }
  expect(headers[0]).toContain('value="en" selected')
  expect(headers[2]).toContain('value="zh-CN" selected')
  expect(headers[2]).toContain('跟随系统')
})

test('an explicit site theme takes priority over system appearance', () => {
  expect(normalizeSiteTheme(null)).toBe('system')
  expect(normalizeSiteTheme('invalid')).toBe('system')
  expect(resolveSiteTheme('system', true)).toBe('dark')
  expect(resolveSiteTheme('system', false)).toBe('light')
  expect(resolveSiteTheme(normalizeSiteTheme('dark'), false)).toBe('dark')
  expect(resolveSiteTheme(normalizeSiteTheme('light'), true)).toBe('light')
})
