import { describe, expect, it } from 'bun:test'
import { testUuid } from './helpers'

import { CadLine } from '../src/cad/entities/CadLine'
import {
  cloneCadEntity,
  validateEntity,
  validateInteractionOptions,
  validateStateStyles,
} from '../src/cad/validators'

const lineInput = {
  id: testUuid('line-1'),
  type: 'line',
  start: [0, 0] as [number, number],
  end: [10, 0] as [number, number],
}

describe('validateInteractionOptions', () => {
  it('uses enabled interactions and safe thresholds by default', () => {
    expect(validateInteractionOptions(undefined)).toEqual({
      hover: true,
      click: true,
      doubleClick: true,
      drag: true,
      contextMenu: true,
      boxSelect: true,
      pan: true,
      zoom: true,
      hitTolerance: 6,
      dragThreshold: 4,
    })
    expect(validateInteractionOptions(true)).toEqual(
      validateInteractionOptions(undefined),
    )
  })

  it('disables every interaction and navigation switch with false but keeps thresholds', () => {
    expect(validateInteractionOptions(false)).toEqual({
      hover: false,
      click: false,
      doubleClick: false,
      drag: false,
      contextMenu: false,
      boxSelect: false,
      pan: false,
      zoom: false,
      hitTolerance: 6,
      dragThreshold: 4,
    })
  })

  it('merges partial overrides and accepts zero thresholds', () => {
    expect(
      validateInteractionOptions({
        drag: false,
        pan: false,
        zoom: false,
        hitTolerance: 0,
        dragThreshold: 0,
      }),
    ).toEqual({
      hover: true,
      click: true,
      doubleClick: true,
      drag: false,
      contextMenu: true,
      boxSelect: true,
      pan: false,
      zoom: false,
      hitTolerance: 0,
      dragThreshold: 0,
    })
  })

  it('rejects malformed interaction switches and thresholds', () => {
    expect(() => validateInteractionOptions(null)).toThrow(
      'Invalid CadCanvas interaction: expected a boolean or an object',
    )
    expect(() => validateInteractionOptions([])).toThrow(TypeError)
    expect(() => validateInteractionOptions({ hover: 'yes' })).toThrow(
      'Invalid CadCanvas interaction.hover: expected a boolean',
    )
    expect(() => validateInteractionOptions({ pan: 'yes' })).toThrow(
      'Invalid CadCanvas interaction.pan: expected a boolean',
    )
    expect(() => validateInteractionOptions({ zoom: 1 })).toThrow(
      'Invalid CadCanvas interaction.zoom: expected a boolean',
    )
    expect(() => validateInteractionOptions({ dragThreshold: -1 })).toThrow(
      'Invalid CadCanvas interaction.dragThreshold: expected a finite number >= 0',
    )
    expect(() =>
      validateInteractionOptions({ hitTolerance: Number.NaN }),
    ).toThrow(TypeError)
    expect(() => validateInteractionOptions({ hitTolerance: '6' })).toThrow(
      TypeError,
    )
  })
})

describe('validateStateStyles', () => {
  it('normalizes optional hover, selected, and dragging layers', () => {
    expect(validateStateStyles(undefined)).toEqual({})
    expect(
      validateStateStyles({
        hover: { stroke: '#ffffff', strokeWidth: 2 },
        selected: { color: '#123456', opacity: 0.8 },
        dragging: { lineCap: 'round', lineJoin: 'bevel' },
      }),
    ).toEqual({
      hover: { stroke: '#ffffff', strokeWidth: 2 },
      selected: { color: '#123456', opacity: 0.8 },
      dragging: { lineCap: 'round', lineJoin: 'bevel' },
    })
  })

  it('rejects malformed state layers and style values', () => {
    expect(() => validateStateStyles(null)).toThrow(
      'Invalid CadCanvas stateStyles: expected an object',
    )
    expect(() => validateStateStyles({ hover: null })).toThrow(
      'Invalid CadCanvas stateStyles: hover must be an object',
    )
    expect(() => validateStateStyles({ selected: { stroke: '' } })).toThrow(
      'Invalid CadCanvas stateStyles: selected.stroke must be a non-empty string',
    )
    expect(() => validateStateStyles({ selected: { color: ' ' } })).toThrow(
      'Invalid CadCanvas stateStyles: selected.color must be a non-empty string',
    )
    expect(() => validateStateStyles({ dragging: { opacity: 1.2 } })).toThrow(
      'Invalid CadCanvas stateStyles: dragging.opacity must be between 0 and 1',
    )
    expect(() => validateStateStyles({ hover: { strokeWidth: 0 } })).toThrow(
      'Invalid CadCanvas stateStyles: hover.strokeWidth must be greater than 0',
    )
  })
})
describe('entity interaction fields', () => {
  it('validates and clones per-entity interaction options and state styles', () => {
    const validated = validateEntity({
      ...lineInput,
      visible: false,
      interaction: {
        hover: false,
        drag: false,
        pan: false,
        zoom: false,
        hitTolerance: 2,
        dragThreshold: 0,
      },
      style: { stroke: '#111111' },
      hoverStyle: { stroke: '#222222' },
      selectedStyle: { stroke: '#333333' },
      draggingStyle: { stroke: '#444444', opacity: 0.5 },
    })

    expect(validated).toMatchObject({
      visible: false,
      interaction: {
        hover: false,
        drag: false,
        pan: false,
        zoom: false,
        hitTolerance: 2,
        dragThreshold: 0,
      },
      hoverStyle: { stroke: '#222222' },
      selectedStyle: { stroke: '#333333' },
      draggingStyle: { stroke: '#444444', opacity: 0.5 },
    })

    const cloned = cloneCadEntity(validated)
    expect(cloned).toEqual(validated)
    expect(cloned).not.toBe(validated)
    expect(cloned.interaction).not.toBe(validated.interaction)
    expect(cloned.hoverStyle).not.toBe(validated.hoverStyle)
    expect(cloned.selectedStyle).not.toBe(validated.selectedStyle)
    expect(cloned.draggingStyle).not.toBe(validated.draggingStyle)
  })

  it('keeps false as a whole-entity switch and leaves omitted options unset', () => {
    expect(
      validateEntity({ ...lineInput, interaction: false }).interaction,
    ).toBe(false)
    const validated = validateEntity(lineInput)
    expect(validated.interaction).toBeUndefined()
    expect(validated.hoverStyle).toBeUndefined()
  })

  it('rejects invalid switches, thresholds, and removed fields with entity context', () => {
    const prefix = `Invalid CAD entity "${testUuid('line-1')}": `
    expect(() => validateEntity({ ...lineInput, interaction: 1 })).toThrow(
      `${prefix}interaction: expected a boolean or an object`,
    )
    expect(() =>
      validateEntity({ ...lineInput, interaction: { hover: 'yes' } }),
    ).toThrow(`${prefix}interaction.hover: expected a boolean`)
    expect(() =>
      validateEntity({ ...lineInput, interaction: { hitTolerance: -1 } }),
    ).toThrow(
      `${prefix}interaction.hitTolerance: expected a finite number >= 0`,
    )
    expect(() =>
      validateEntity({ ...lineInput, interaction: { clickable: true } }),
    ).toThrow(`${prefix}interaction: unknown field clickable`)
    const removed = { ...lineInput, draggable: false }
    expect(() => validateEntity(removed)).toThrow(
      `${prefix}unknown field draggable`,
    )
    expect(() =>
      validateEntity({ ...lineInput, hoverStyle: { opacity: -0.1 } }),
    ).toThrow(`${prefix}hoverStyle.opacity must be between 0 and 1`)
    expect(() =>
      validateEntity({ ...lineInput, draggingStyle: 'highlight' }),
    ).toThrow(`${prefix}draggingStyle must be an object`)
  })
})

describe('CadLine interaction metadata', () => {
  it('leaves omitted interaction options unset', () => {
    const line = new CadLine(lineInput)
    expect(line.interaction).toBeUndefined()
    expect(line.toObject().interaction).toBeUndefined()
    expect(line.hoverStyle).toBeUndefined()
  })

  it('stores interaction options and state styles defensively in clones', () => {
    const source = {
      id: testUuid('styled-line'),
      start: [0, 0] as [number, number],
      end: [10, 0] as [number, number],
      interaction: {
        click: false,
        drag: false,
        pan: false,
        hitTolerance: 3,
      },
      hoverStyle: { stroke: '#00d4ff', strokeWidth: 2 },
      selectedStyle: { stroke: '#ffffff' },
      draggingStyle: { opacity: 0.5 },
    }
    const line = new CadLine(source)
    source.interaction.drag = true
    source.hoverStyle.stroke = '#000000'

    expect(line.interaction).toEqual({
      click: false,
      drag: false,
      pan: false,
      hitTolerance: 3,
    })
    expect(line.hoverStyle).toEqual({ stroke: '#00d4ff', strokeWidth: 2 })

    const clone = line.clone()
    clone.hoverStyle = { stroke: '#ff0000' }
    if (typeof clone.interaction === 'object') {
      clone.interaction.drag = true
    }
    expect(line.hoverStyle).toEqual({ stroke: '#00d4ff', strokeWidth: 2 })
    expect(clone.hoverStyle).toEqual({ stroke: '#ff0000' })
    expect(clone.selectedStyle).toEqual({ stroke: '#ffffff' })
    expect(clone.draggingStyle).toEqual({ opacity: 0.5 })
    expect(line.interaction).toEqual({
      click: false,
      drag: false,
      pan: false,
      hitTolerance: 3,
    })
    expect(clone.toObject()).toMatchObject({
      interaction: {
        click: false,
        drag: true,
        pan: false,
        hitTolerance: 3,
      },
      selectedStyle: { stroke: '#ffffff' },
    })

    const disabled = new CadLine({ ...lineInput, interaction: false })
    expect(disabled.interaction).toBe(false)
    expect(disabled.toObject().interaction).toBe(false)
  })
})
