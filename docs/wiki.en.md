# CadCanvas API Reference

CadCanvas is a [Leafer UI](https://www.leaferjs.com/) library for rendering, interacting with, and editing 2D CAD entities. Coordinates use CAD units with Y pointing up; the Y axis is flipped only at the rendering boundary.

<a id="getting-started"></a>

## Installation and quick start

Install the package in a browser project:

```bash
npm install @lucilor/cad-canvas@beta
# Or
bun add @lucilor/cad-canvas@beta
```

This reference tracks the [repository's `main` branch](https://github.com/Lucilor/cad-canvas/tree/main). The npm `beta` tag may lag behind the source and may not yet include newer features documented here, such as undo and redo.

The library entry targets browser ESM. Leafer UI needs a DOM and Canvas, so the package cannot be imported directly in Node.js.

```ts
import { CadCanvas, CadCircle, CadLine, CadPolyline } from '@lucilor/cad-canvas'

const host = document.getElementById('drawing')
if (!host) throw new Error('Drawing container not found')

const frame = new CadPolyline({
  points: [
    [80, 80],
    [920, 80],
    [920, 720],
    [80, 720],
  ],
  closed: true,
  style: { stroke: '#93c5fd', strokeWidth: 1.5 },
})

const bore = new CadCircle({
  center: [500, 400],
  radius: 120,
  style: { stroke: '#67e8f9', strokeWidth: 2 },
})

const centerline = new CadLine({
  start: [80, 400],
  end: [920, 400],
  style: { stroke: '#64748b', opacity: 0.7 },
})

const entities = [frame, centerline, bore]

const canvas = new CadCanvas(host, {
  entities,
  background: '#0b111a',
  defaultStyle: { stroke: '#67e8f9', strokeWidth: 1.25, lineJoin: 'round' },
})

canvas.fitToView()

// Transform in place, then resubmit the entities to redraw.
bore.translate(24, 0).rotate(15).scale(1.08)
canvas.render(entities)

// Release Leafer, listeners and internal DOM when finished.
// canvas.destroy()
```

Give the container an explicit width and height, for example `width: 100%; height: 480px`. CadCanvas adds a host node at `width/height: 100%` and uses the container's `clientWidth` and `clientHeight` for the drawing surface.

The constructor and `render()` validate and deep-copy the current geometry. Changes to your original entity instances do not redraw the canvas: call `canvas.render(entities)` to submit the new snapshots. `getEntities()` returns deep copies of the current entity instances that you can transform and submit again. Pointer edits affect the canvas's internal copies; use `event.entity` / `event.delta` from `dragEnd` or call `getEntities()` to synchronize application data.

<a id="entities"></a>

## Entity classes

Construct each entity from its geometry fields without a `type` discriminator, for example `new CadCircle({ center, radius, style })`. The base class manages `type`, `visible`, styles, interaction settings, and organization metadata. The optional `id` defaults to a UUID v4; any explicit non-empty string such as `profile:stepped` is preserved. Each entity owns its own JSON `properties` object.

| Class | `type` | Geometry fields | Meaning |
| --- | --- | --- | --- |
| `CadLine` | `'line'` | `start`, `end` | Segment between two points. |
| `CadPolyline` | `'polyline'` | `points`, `closed?` | At least two points; `closed: true` closes the shape. |
| `CadSpline` | `'spline'` | `points`, `closed?` | A uniform cubic Catmull–Rom spline interpolates at least two points; `closed: true` closes it smoothly. |
| `CadCircle` | `'circle'` | `center`, `radius` | Circle. |
| `CadArc` | `'arc'` | `center`, `radius`, `startAngle`, `endAngle` | Angles in degrees, measured counterclockwise from CAD +X. The sweep is counterclockwise from start to end; equal angles mean a full circle. |
| `CadEllipse` | `'ellipse'` | `center`, `radiusX`, `radiusY`, `rotation?` | `rotation` is in counterclockwise CAD degrees. |
| `CadMText` | `'mtext'` | `position`, `text`, `height`, `width?` | Plain-text MTEXT with `\n`, wrapping, nine-point anchoring, rotation, font and line-height control. |
| `CadDimension` | `'dimension'` | `dimensionType`, definition points and dimension-line location | Composite `linear`, `aligned`, or `angular` dimension. |

Coordinates, radii, and text size use CAD units. `radius`, `radiusX`, `radiusY`, `height`, `width`, and `lineHeight` must be greater than zero, otherwise construction throws `CadEntityError`. Constructor types are `CadLineProps`, `CadPolylineProps`, `CadSplineProps`, `CadCircleProps`, `CadArcProps`, `CadEllipseProps`, `CadMTextProps`, and `CadDimensionProps`.

```ts
const note = new CadMText({
  position: [100, 80],
  text: 'Machine foundation\nDesign review',
  height: 4,
  width: 36,
  rotation: 30,
  align: 'middle-center',
  fontFamily: 'sans-serif',
  lineHeight: 1.2,
  color: 'ByLayer',
})
```

MTEXT `position` is the nine-point anchor. `align` accepts `top-left` (default), `top-center`, `top-right`, `middle-left`, `middle-center`, `middle-right`, `bottom-left`, `bottom-center`, or `bottom-right`. Omit `width` to disable automatic wrapping; explicit `\n` always breaks a line. `lineHeight` is a multiplier of text height and defaults to `1.2`. Only plain text and line breaks are supported, not DXF rich text or formatting escapes. Text fill takes `style.fill` first and otherwise uses the resolved CAD `color` / `style.stroke`. Empty and whitespace-only text are valid; empty text retains a placeholder bound one line high and triggers a validation `console.warn`.

Each dimension has one entity ID and is one interaction unit. The dimension line or arc, two extension lines, arrows, and text are internal children, not additional entities in the document. A linear dimension measures the projected distance along its rotated measurement axis, an aligned dimension measures the distance between the two points, and an angular dimension displays the smaller angle between the rays.

```ts
const length = new CadDimension({
  dimensionType: 'linear',
  start: [100, 100],
  end: [300, 100],
  dimensionLinePoint: [100, 60],
  axis: 'horizontal',
  dimOverride: {
    dimblk: '',
    dimasz: 6,
    dimtxt: 8,
  },
})

const aligned = new CadDimension({
  dimensionType: 'aligned',
  start: [100, 100],
  end: [240, 180],
  dimensionLinePoint: [80, 210],
})

const angle = new CadDimension({
  dimensionType: 'angular',
  center: [400, 200],
  start: [500, 200],
  end: [400, 300],
  radius: 60,
  textOverride: '90°',
})
```

`textOverride` replaces the generated measurement text, `textPosition` sets its center in CAD coordinates, and `textRotation` sets its absolute direction in degrees counterclockwise from CAD +X. These are not style properties. `rotation` on a linear dimension rotates its measurement reference so that it survives a transform without changing what it measures; `axis: 'vertical'` adds 90° to that reference.

<a id="dimension-styles"></a>

### Dimension styles

The built-in workbench's **Drafting → Dimension Styles…** can create, duplicate, edit, activate, or apply a style to selected editable dimensions. Editing a named style updates dimensions that reference it. Style APIs and document JSON use [CAD DIMSTYLE property names](https://ezdxf.readthedocs.io/en/stable/tables/dimstyle_table_entry.html#dimstyle), which also appear in the workbench:

| Property | Meaning |
| --- | --- |
| `dimblk` | Arrow at both ends. `''` = closed filled, `OPEN` = open, `OBLIQUE` = short slash. |
| `dimasz` | Arrow size. |
| `dimtxt` | Text height. |
| `dimexo` | Extension-line offset from the measurement point. |
| `dimexe` | Extension-line length beyond the dimension line. |
| `dimgap` | Text gap. CadCanvas retains a signed text-center offset; it does not model all CAD text layout conventions. |
| `dimscale` | Overall dimension scale, a finite positive number, default `1`. Scales arrow size, text height, extension-line offset/extension, and text gap without changing the measured value. |

These are the only supported variables for named styles and entity overrides. Reference a named style with `dimensionStyleId`; use `dimOverride` (`CadDimensionOverride`) to override fields. For example, `dimOverride.dimtxt` takes precedence over the style's `dimtxt`. The effective `dimscale` scales both inherited and overridden lengths.

For a selected dimension, **Properties → General → Dimension style** displays and changes the reference. Switching styles or choosing no named style changes only that entity: it neither switches the active drawing style nor removes `dimOverride`. The editor can change the named style for all referencing entities or change only the selected entity's overrides. Blank override fields inherit the named style, or the drawing defaults if there is no named style.

```ts
const detail = canvas.addDimensionStyle({
  name: 'Detail dimensions',
  dimblk: 'OPEN',
  dimasz: 3,
  dimtxt: 5,
  dimexo: 1,
})
canvas.setActiveDimensionStyle(detail.id) // Applies to new workbench dimensions.
canvas.applyDimensionStyle(canvas.getSelectedIds(), detail.id)
canvas.updateDimensionStyle(detail.id, { dimtxt: 6 })
```

- `getDimensionStyles()` and `getDimensionStyle(id)` return independent copies. `updateDimensionStyle(id, patch)` updates top-level fields; use `undefined` to clear a field and restore its default. Names are case-insensitive, and renaming preserves the ID. `getActiveDimensionStyleId()` returns the current style ID.
- `removeDimensionStyle(id)` cannot remove the active style, a referenced style, or built-in `Standard`. `Standard` can be edited but not renamed. Its ID is `CAD_STANDARD_DIMENSION_STYLE_ID`.
- Pass an explicit `dimensionStyleId` when creating dimensions programmatically; omitting it applies only that entity's `dimOverride` and default values. The `dimOverride` on `getResolvedData()` contains merged, scaled properties, while `toObject()` returns only the entity's overrides. Style definitions, the active style, references, and overrides are stored in the drawing JSON. Unsupported extra fields in dimension entities, named styles and `dimOverride` are ignored on read, not migrated; recognized values and subtype geometry still undergo validation.

Select a standalone dimension to show its text-center grip. Click once to move it and once to place it. Only the text moves; the measured value, dimension line, extension lines and arrows stay in place. This grip supports object snap and ortho, and `Escape` restores the prior position. Its new CAD position is saved as `textPosition`; set `dimension.textPosition = undefined` to restore automatic placement. Groups and block instances still have only one movement grip for the whole unit.

```ts
type CadPoint = [x: number, y: number]
type CadMirrorAxis = 'x' | 'y' | { point: CadPoint; angle: number }

abstract class CadEntity {
  readonly id: string
  readonly type: CadEntityType
  readonly element: Line | Ellipse | Text | Group | Path
  properties: CadDocumentProperties
  visible: boolean
  layer: string
  color?: CadColor
  lineType?: CadLineType
  lineWeight?: CadLineWeight
  style?: CadStyle
  interaction?: CadInteractionConfig
  hoverStyle?: CadStyle
  selectedStyle?: CadStyle
  draggingStyle?: CadStyle
  resetIds(): this
  clone(options?: CadCloneOptions): CadEntity
  toObject(): CadEntityData
  translate(dx: number, dy: number): this
  rotate(angle: number, origin?: CadPoint): this
  scale(factor: number, origin?: CadPoint): this
  mirror(axis: CadMirrorAxis): this
  setTransform(
    transform?: IMatrixData,
    resize?: boolean,
    transition?: ITransition,
    boundsType?: IBoundsType,
  ): void
  getTransform(relative?: ILocationType | ILeaf | CadEntity): IMatrixData
  transform(
    transform?: IMatrixData,
    resize?: boolean,
    transition?: ITransition,
    boundsType?: IBoundsType,
  ): void
  getBounds(
    type?: IBoundsType,
    relative?: ILocationType | ILeaf | CadEntity,
  ): IBoundsData
  getLayoutBounds(
    type?: IBoundsType,
    relative?: ILocationType | ILeaf | CadEntity,
    unscale?: boolean,
  ): ILayoutBoundsData
  getLayoutPoints(
    type?: IBoundsType,
    relative?: ILocationType | ILeaf | CadEntity,
  ): IPointData[]
}
```

- `element` is the native Leafer `Line`, `Path`, `Ellipse`, `Text`, or `Group` that represents the entity and stays in sync with its geometry. `CadSpline` uses a cubic Bézier `Path`; `CadDimension` uses a `Group` for its components. `getTransform`, `getBounds`, `getLayoutBounds`, and `getLayoutPoints` delegate to `element` with Leafer signatures and semantics; bounds default to `type = 'box'` and `relative = 'world'`. `relative` also accepts another `CadEntity`. `setTransform` and `transform` preserve the Leafer signature but validate the matrix and write geometry back immediately so that `toObject()` and `clone()` keep the result. See [Transforms](#transforms).
- `clone(options?)` deep-copies the same entity class and preserves its ID unless `{ resetId: true }` is supplied for the copy. `resetIds()` changes the instance's UUID in place and returns `this`. Resetting an internal entity delivered by a canvas event also updates block member, selection, hover, and gesture references; resetting a `getEntities()` copy has no canvas effect. `toObject()` returns plain `CadEntityData` containing the current ID and custom properties, suitable for serialization or geometry helpers.
- `properties` is an independent plain JSON object. An empty object is omitted in `toObject()` and JSON but is always an object on the class instance. Inputs, clones, reads, and exports validate and deep-copy this data; invalid runtime modifications throw the next time an operation validates it.
- `interaction` defaults to all capabilities enabled. Use `false` to turn off hover, click, double-click, context menu, drag, and box selection, or an object for per-capability control. `interaction: { drag: false }` disables dragging without disabling selection. See [Interaction and events](#interaction-and-events).
- `layer` defaults to `'0'` and must name a known layer. Optional `color` activates CAD resolution; omitting it leaves the style's stroke unchanged. `lineType` and `lineWeight` control [CAD line properties](#line-types-and-weights).
- `groupId`, `blockInstanceId`, and `blockName` are maintained by methods such as `group()` and `insertBlock()` and copied by `clone()` and `createCadEntity()`. Block definitions flatten this metadata away. Use the canvas API to organize entities rather than writing those fields directly.
- `visible` defaults to `true`. Hidden entities can be selected programmatically but are not rendered, picked, box-selected, or included in `fitToView()`, and their state styles are not drawn.
- Geometry can be read directly (`line.start`, `polyline.points`, `ellipse.rotation`, `mtext.text`). `CadEllipse.rotation` normalizes to `(-90, 90]`; mirroring MTEXT transforms the anchor and text direction without flipping its glyphs.
- Plain-data types include `CadLineData`, `CadPolylineData`, `CadSplineData`, `CadCircleData`, `CadArcData`, `CadEllipseData`, `CadMTextData`, `CadLinearDimensionData`, `CadAlignedDimensionData`, and `CadAngularDimensionData`, combined in `CadEntityData`. Legacy names such as `CadLineEntity` alias the corresponding data types. `CadDimensionData` and `CadDimensionEntity` are unions of the three dimension subtypes.
- `createCadEntity(input)` and `createCadEntities(input)` accept class instances and plain objects, including mixtures in the plural form, and return validated deep copies including interaction metadata. CadCanvas uses them for `entities` and `render()`.

<a id="transforms"></a>

### Transforms

```ts
const arc = new CadArc({
  center: [100, 100],
  radius: 60,
  startAngle: 20,
  endAngle: 160,
})

arc.translate(24, 0).rotate(15, [100, 100]).scale(1.12)
const copy = arc.clone().mirror({ point: [100, 100], angle: 30 })
```

- `translate(dx, dy)` moves the entity along the CAD axes.
- `rotate(angle, origin = [0, 0])` rotates counterclockwise in degrees. Line, polyline and spline points rotate; a circle or arc's center rotates, and arc angles or ellipse rotation update accordingly.
- `scale(factor, origin = [0, 0])` uniformly scales around `origin`; `factor` must be finite and in `(0, 1_000_000]`. Radii and ellipse axes scale; arc angles are unchanged. Dimensions update `dimOverride.dimscale` to scale arrows, text height and gap, and extension-line sizes without rewriting each underlying length.
- `mirror(axis)` reflects about `'x'` (flips Y), `'y'` (flips X), or a line through `{ point, angle }` where `angle` is in degrees. Arcs reorder their angles for a correct counterclockwise sweep; full circles remain full circles and ellipse rotation renormalizes.
- All four methods mutate in place and return `this`. They do not redraw the canvas; submit your updated entities with `render()` or write one back with `updateEntity()`.
- `setTransform(matrix, …)` and `transform(matrix, …)` write the affine transform `{ a, b, c, d, e, f }` back to the geometry and synchronize `element` immediately, so queries, serialization, cloning, and later transforms see the result. Lines, polylines, and splines accept any finite affine matrix. Circles and arcs accept uniform scaling, rotation, reflection, and their combinations, but not non-uniform scaling, skew, or degenerate transforms. An ellipse accepts any non-degenerate affine matrix and expresses its result as new radii and normalized rotation. Omit the matrix for a no-op. Compatibility parameters `resize`, `transition`, and `boundsType` have no effect.
- Invalid ordinary transform parameter types throw `TypeError`. Non-finite values, out-of-range scales or geometry, and invalid or unsupported matrices throw `RangeError`. A failed call never leaves a partial geometry edit.

<a id="styles"></a>

### Styles

```ts
interface CadStyle {
  stroke?: string // Outline color; defaults to '#1f2937'.
  fill?: string // Fill for closed shapes; no fill by default.
  strokeWidth?: number // CSS pixels; defaults to 1.
  lineCap?: 'butt' | 'round' | 'square' // Defaults to 'butt'.
  lineJoin?: 'miter' | 'round' | 'bevel' // Defaults to 'miter'.
  opacity?: number // 0..1; defaults to 1.
}
```

Styles merge field by field. Entity `style` takes precedence over `defaultStyle`; if the entity has CAD `color` but no explicit `style.stroke`, that resolved color replaces the default stroke. Fill applies to closed polylines, closed splines, circles and ellipses; arcs and open curves only have an outline. Dimensions use general entity/layer/states colors; use DIMSTYLE variables such as `dimtxt` to change dimension-specific appearance.

```ts
interface CadStateStyle extends CadStyle {
  color?: string // CSS shorthand for both stroke and fill.
}

interface CadStateStyles {
  hover?: CadStateStyle
  selected?: CadStateStyle
  dragging?: CadStateStyle
}

const selectedArc = new CadArc({
  center: [0, 0],
  radius: 80,
  startAngle: 20,
  endAngle: 160,
  // Overrides canvas selected styling for this entity.
  selectedStyle: { stroke: '#ffffff', strokeWidth: 3 },
})

const canvas = new CadCanvas(host, {
  entities: [selectedArc],
  stateStyles: {
    hover: { stroke: '#d9f7ff', strokeWidth: 2.8 },
    selected: { stroke: '#ffffff', strokeWidth: 3.2 },
    dragging: { stroke: '#ffe08a', fill: '#2c3444', strokeWidth: 3.6 },
  },
})
```

After base styling, hover, selected, and dragging styles apply in that order. For each active state, the canvas `stateStyles` layer applies before the entity's `hoverStyle`, `selectedStyle`, or `draggingStyle`. Multiple states can apply together; later layers override only specified fields, with dragging highest. A canvas state layer may use `color` as shorthand for both `stroke` and `fill`; explicit `stroke` or `fill` in the same layer wins. Stroke widths are in CSS pixels and stay legible while zooming.

<a id="line-types-and-weights"></a>

### CAD line types and lineweights

`lineType` and `lineWeight` are persistent CAD data on entities, layers, and block instances. `CadLineType` accepts `Continuous`, `Dashed`, `Dotted`, `DashDot`, `ByLayer`, and `ByBlock`. `CadLineWeight` accepts a finite non-negative number in millimeters or `ByLayer` / `ByBlock`. `parseCadLineType()` and `parseCadLineWeight()` validate and normalize input, trimming and matching strings case-insensitively.

An omitted property or `ByLayer` uses the entity's layer; `ByBlock` uses the block reference value. A reference with an omitted property or `ByLayer` uses its insertion layer. An unresolved line type falls back to `Continuous`, and an unresolved weight falls back to `defaultLayerWeight`.

```ts
canvas.addLayer({ name: 'CENTER', lineType: 'DashDot', lineWeight: 0.35 })
canvas.addEntity({
  type: 'line',
  start: [0, 0],
  end: [100, 0],
  layer: 'CENTER',
  lineType: 'ByLayer',
  lineWeight: 'ByLayer',
})
canvas.setLineWeightSettings({ visible: true, scale: 1.5 })
```

`lineWeightSettings` defaults to `{ visible: false, defaultLayerWeight: 0.25, scale: 1 }`. When enabled, the resolved CAD lineweight replaces base `strokeWidth`; state styles can still override it. Weight `0` renders at 1 CSS pixel; other weights convert using `lineWeight * (96 / 25.4) * scale`. `getLineWeightSettings()` returns a snapshot; `setLineWeightSettings(update)` merges changes, redraws, and saves preferences. The fallback weight must be finite and non-negative, and `scale` must be finite and positive. The workbench provides **View → Lineweight Settings…**. Rendering-only `strokeWidth` is not saved in the drawing JSON; use `lineWeight` for persistent CAD width.

<a id="custom-rendering"></a>

### Custom rendering

`entityRenderer` can use entity geometry and `properties` to customize its Leafer UI display. A redraw passes `CadEntityRenderContext`, where `defaultView` is the prepared built-in node and `style` is the resolved style including CAD colors, interaction styles, and contrast adjustment.

```ts
import { CadCanvas, CadLine } from '@lucilor/cad-canvas'
import { Text } from 'leafer-ui'

const line = new CadLine({
  start: [0, 0],
  end: [500, 0],
  properties: { name: 'Main beam' }, // Store custom application fields in properties.
})

const canvas = new CadCanvas(host, {
  entities: [line],
  entityRenderer: ({ entity, defaultView, style }) => {
    if (!(entity instanceof CadLine)) return defaultView

    const [startX, startY] = entity.start
    const [endX, endY] = entity.end
    return [
      defaultView,
      {
        node: new Text({
          text: String(entity.properties?.name ?? ''),
          x: (startX + endX) / 2,
          y: (startY + endY) / 2 + 12,
          // CAD Y points up, Leafer Text local Y points down; flip to keep text upright.
          scaleY: -1,
          around: 'center',
          fill: style.stroke,
        }),
        // Make the label interactive; CAD grips stay at the line ends and midpoint.
        interaction: { drag: true },
      },
    ]
  },
})
```

```ts
interface CadEntityRenderContext {
  entity: CadEntity // Treat the current entity as read-only; use CRUD to edit.
  defaultView: IUI // Built-in Leafer view with current styles applied.
  style: CadResolvedStyle // { stroke, fill, strokeWidth, lineCap, lineJoin, opacity }
  canvas: CadCanvas // Current canvas.
}

interface CadEntityRenderPart {
  readonly node: IUI
  readonly interaction?: CadInteractionConfig // Omit for display only; false still blocks hits below.
}
type CadEntityRenderEntry = IUI | CadEntityRenderPart
type CadEntityRenderResult =
  | CadEntityRenderEntry
  | readonly CadEntityRenderEntry[]
  | null
  | undefined
  | void
type CadEntityRenderer = (context: CadEntityRenderContext) => CadEntityRenderResult
```

- Returning an `IUI` node replaces the built-in display. Multiple entries are put in a group named after the entity ID and may mix plain nodes and `{ node, interaction? }`. `undefined` and `null` keep `defaultView`; `[]` leaves the CAD geometry available for picking without rendering display nodes. Top-level nodes and wrapper groups are `hittable: false`: Leafer's default event handling does not replace CadCanvas hit testing.
- Create fresh nodes each callback or use that call's `defaultView`. Do not cache or share the same Leafer instance across renders or entities. The renderer can run on construction, `render()`, CRUD, or relevant style/selection changes. It does not run for hidden entities or hidden layers. Cloning the canvas retains the renderer function.
- `style` reflects the default style, entity style, CAD color, active state styles, and `autoInvertColor`. Use it to draw labels or other parts with consistent colors and widths.
- Plain `IUI` nodes are display-only. Supplying `interaction` explicitly in a part (including `{}`) registers the actually hittable paths or glyphs of that node and its children, not the entire bounding box or transparent gaps. CAD picking, grip placement, box selection and fitting still use the entity geometry; `[]` does not make the entity unselectable. Give a custom closed shape an effective fill if its interior must be pickable.
- `{ node, interaction: {} }` and `{ node, interaction: true }` register the part without disabling capabilities. `{ node, interaction: false }` registers a blocker that does not enable hover, click, or drag and does not pass the hit through. Explicit part settings override entity settings, and numeric thresholds fall back through entity and canvas; canvas booleans remain master switches. When a part overlays a real CAD grip, its `drag` can enable or disable that grip even if the entity says otherwise. Parts do not create arbitrary new grips, and pressing on the entity body does not move it. Every member must allow dragging for a group or block movement grip.
- `getEntityRenderer()` returns the current function or `undefined`. `setEntityRenderer(renderer)` replaces it and redraws immediately; `setEntityRenderer(undefined)` restores the built-in views. Supplying a non-function, invalid Leafer node, or invalid/unknown part interaction configuration fails with `TypeError`. Rendering failures preserve the previous completed scene. A failed replacement also retains the existing renderer and hit areas. A constructor failure cleans up the created host DOM.
- Renderers are runtime configuration and do not enter `exportDocument()` / `exportToJson()`. Store application data such as names in `properties`, and provide your renderer again after loading to restore the custom display.

<a id="layers-and-colors"></a>

### CAD layers and colors

An entity's `layer` names a layer in an independent table. Unless supplied explicitly, layer `'0'` is created with ACI 7. Specify initial layers with `layers`. `render()` never creates a layer automatically; a reference to an unknown layer throws `RangeError`.

```ts
import {
  CadCanvas,
  CAD_COLOR_BY_BLOCK,
  aciToRgb,
  rgbToAci,
} from '@lucilor/cad-canvas'

const canvas = new CadCanvas(host, {
  layers: [
    { name: '0', color: 7 },
    {
      name: 'WALLS',
      color: 2,
      properties: { discipline: 'structural' },
    },
    { name: 'CENTER', color: '#64748b', locked: true },
  ],
  entities: [
    { type: 'line', start: [0, 0], end: [500, 0], layer: 'WALLS' },
    { type: 'line', start: [0, 0], end: [0, 260], layer: 'CENTER' },
  ],
})

canvas.getLayer('WALLS')?.color // 2
canvas.getLayer('WALLS')?.properties.discipline // 'structural'
canvas.updateLayer('WALLS', { properties: { discipline: 'architecture' } })
canvas.updateLayer('WALLS', { visible: false }) // Hide the layer.
canvas.updateLayer('CENTER', { locked: false }) // Unlock the layer.
canvas.addLayer({ name: 'DIM', color: { r: 255, g: 128, b: 0 } })
canvas.removeLayer('DIM') // Only allowed when no entity or definition references it.
canvas.renameLayer('WALLS', 'WALLS-STR') // Or use updateLayer('CENTER', { name: 'AXIS' }).
```

- `CadLayerData` is `{ id?, name, properties?, color?, lineType?, lineWeight?, visible?, locked? }`. The ID defaults to UUID v4; explicit non-empty strings are preserved. `CadLayer` has read-only layer fields and supports `resetIds()`. `properties` defaults to `{}` and is validated and deep-copied at construction, clone, query, `toObject()` and export. Invalid values throw `TypeError`; empty properties are omitted in output. `clone(update?, { resetId? }?)` keeps the ID by default and can update the name, which is trimmed and must not be empty. `toObject()` returns an independent validated snapshot with its ID.
- `getLayers()` / `getLayer(name)` query; `addLayer(layer)`, `updateLayer(name, patch)`, `renameLayer(name, newName)`, and `removeLayer(name)` maintain the table. Supported patch fields are `name`, `properties`, `color`, `lineType`, `lineWeight`, `visible`, and `locked`. `properties` is replaced as a whole; omit it to keep it unchanged or pass `{}` to clear it. Unknown or duplicate layers and removing layers referenced by an entity or block definition throw `RangeError`. Renaming keeps identity and table order and updates active entities, definition members, block references, and clipboard snapshots. Layer `'0'` cannot be removed or renamed. Non-string names throw `TypeError`, whitespace-only names `RangeError`.
- A hidden layer (`visible: false`) is not drawn or included in picking, box selection, or fitting. A locked layer (`locked: true`) is visible but not hoverable, clickable, box-selectable, or draggable. Hiding or locking immediately removes affected entities from selection and hover, possibly dispatching `selectionChange`; showing or unlocking does not restore the previous selection.
- A layer color must be ACI `1..255`, `#rgb`/`#rrggbb`, or an RGB object `{ r, g, b }`; ByLayer and ByBlock are not layer colors. The default is ACI 7. Changing layer color redraws; an explicit entity or state stroke takes precedence.
- Entity `color` also accepts ACI `0` (ByBlock) and `256` (ByLayer). Omit it to use the style chain only. Concrete ACI/RGB values apply directly; ByLayer resolves from the entity's layer, and ByBlock from its block reference. Outside a block, ByBlock falls back to ACI 7 (white). If the entity omits `style.stroke`, resolved CAD color overrides `defaultStyle.stroke` before state styles are applied.
- `autoInvertColor` is off by default. Use `true` or `{ referenceColor?, threshold? }` to compare final strokes and fills (including state styles and dimension components) against a reference with WCAG contrast. Below the threshold, try the RGB complement; if contrast is still too low, choose the more contrasting of black and white. The reference defaults to `background`, or may be another opaque CSS color. `threshold` must be finite and at least `1`, default `CAD_COLOR_CONTRAST_THRESHOLD` (`1.2`). Invalid options throw `TypeError`; unparseable colors, `none`, `transparent`, and translucent entity colors are not changed. Cloning retains the option; `getAutoInvertColor()` and `setAutoInvertColor(value)` read or update it.
- `CadColor` is a normalized ACI number or frozen `{ r, g, b }`. `CadColorInput` additionally accepts hex strings and case-insensitive `'ByLayer'` / `'ByBlock'`. `parseCadColor` and `parseLayerColor` validate and normalize; `resolveCadColor(color, { layerColor, blockColor })` resolves inheritance; `serializeCadColor` returns `CadSerializedColor` (ACI number or lowercase `#rrggbb`). Other exports include `CAD_ACI_RGB`, `aciToRgb`, `rgbToAci`, `rgbToHex`, `CAD_COLOR_BY_BLOCK`, `CAD_COLOR_BY_LAYER`, and `CAD_DEFAULT_ACI_COLOR`. `rgbToAci` uses Euclidean RGB distance and returns the lowest matching index for duplicate colors. CSS parsing (`parseCssColor`), WCAG contrast (`getColorContrast`), RGB complement (`invertRgbColor`), and contrast adjustment use the [`color`](https://www.npmjs.com/package/color) library; ACI and layer/block lookup are CadCanvas logic.

<a id="workbench"></a>

## Built-in workbench: menu, toolbar, inspector, and status bar

Use `ui: true` to mount the built-in workbench, or `ui: false` (the default) for just the canvas. The workbench uses [Web Awesome](https://webawesome.com/) with scoped theme styles, no React or separate style import required. The menu, toolbar, inspector and status bar use [Leafer HTML elements](https://github.com/leaferjs/ai-docs/blob/cd9ef87bf0e0a1b2abfc66799ea919c9ee964dc7/plugin/in/html/HTML.md) on a separate screen-space layer, unaffected by drawing zoom or pan and excluded from drawing or image exports.

The toolbar sits below the menu, is visible by default, and can be toggled from **View → Toolbar**. It groups **Draw**, **Modify**, and **Annotate** tools. View and drafting-aid actions remain available in the menu or status bar. Modify offers Move, Copy, Rotate, Mirror, Trim, and Extend; Edit menu copy/paste are separate clipboard commands.

- **Move / Copy:** Select objects and specify a base point and destination. Copy supports repeated placements; press `Enter` to finish. **Rotate:** Choose the base point and pick a direction or type an angle. **Mirror:** Pick two points on the axis, then choose whether to retain the originals.
- **Trim / Extend:** Select boundaries and press `Enter`, or use all visible boundaries by confirming without a selection. Click the side of the target to change. Targets include lines, polylines and arcs; Trim also supports closed polylines and circles. Block members cannot be trimmed or extended separately. `Esc` cancels the active command but keeps already completed changes.
- Follow the drawing/annotation prompts to pick points. A polyline needs at least two vertices before `Enter` or **Finish**. For text, enter content and then its insertion point. A leader uses an arrow point, elbow and endpoint; it is stored as a polyline with arrow segments.
- **Dimensions:** The menu supports linear, aligned (the default), and angular dimensions. Linear and aligned dimensions use two points followed by the dimension line location. Linear dimensions select a horizontal measurement if the line is placed above/below the points and vertical if placed left/right. Points already aligned horizontally or vertically take that axis. Angular dimensions use the vertex, a point on each ray, and the arc position. Newly drawn dimensions use the active named style.
- A command panel shows available parameters and focuses its first field. Pick a point or enter absolute drawing coordinates `X`, `Y` and press `Enter`. Move and Copy also accept a distance; rotation angles use degrees. In continuous polyline/copy commands, pressing `Enter` with parameters blank finishes the command.
- The Circle and Arc dropdowns choose construction modes. Circle supports center + radius, center + diameter, two points, three points, tangent–tangent–radius, and three tangents. Tangent tools pick lines, polyline segments, circles or arcs, using the extended line or full circle. Arc supports three points, start/center/end permutations, angle, chord length, tangent direction, radius and continuation. Continue follows the end tangent of the most recently drawn line, open polyline, or arc.
- The workbench previews point input and supports object snap, including existing segments of the in-progress polyline. Ortho constrains lines, polylines, leaders, and the measurement segment of non-angular dimensions. Newly drawn closed shapes are outline-only; existing fills are not changed. Completing the command selects the new entity. `Esc` or **Cancel** abandons creation without adding an entity.

```ts
import { CadCanvas, CAD_WORKBENCH_MENU_IDS } from '@lucilor/cad-canvas'

const canvas = new CadCanvas(host, {
  ui: {
    locale: 'zh-CN',
    commonColors: [7, 1, '#2f80ed', { r: 18, g: 160, b: 115 }],
    modules: {
      menu: { enabled: true },
      toolbar: { enabled: true, visible: true },
      inspector: { enabled: true, visible: false },
      statusBar: { enabled: true, visible: true },
    },
    menus: [{
      id: 'project',
      label: ({ locale }) => locale === 'zh-CN' ? '项目' : 'Project',
      items: [{
        id: 'project.clear-selection',
        label: ({ locale }) => locale === 'zh-CN' ? '取消选择' : 'Clear selection',
        disabled: ({ selectedIds }) => selectedIds.length === 0,
        action: ({ canvas }) => { canvas.setSelectedIds([]) },
      }],
    }],
    menuOverrides: {
      [CAD_WORKBENCH_MENU_IDS.fit]: {
        label: ({ locale }) => locale === 'zh-CN' ? '适应图纸（留边 64 px）' : 'Fit drawing (64 px margin)',
        action: ({ canvas }) => { canvas.fitToView(64) },
      },
      [CAD_WORKBENCH_MENU_IDS.exportPng]: false,
    },
    inspectorFields: [{
      id: 'project.note',
      render({ entity, editable, update, locale }) {
        const label = document.createElement('label')
        label.textContent = locale === 'zh-CN' ? '备注 ' : 'Note '
        const input = document.createElement('input')
        const note = entity.properties.note
        input.value = typeof note === 'string' ? note : ''
        input.disabled = !editable
        input.addEventListener('change', () => {
          update((data) => ({ ...data, properties: { ...data.properties, note: input.value } }))
        })
        label.append(input)
        return label
      },
    }],
  },
})

canvas.workbench?.setModuleVisible('inspector', false)
canvas.workbench?.setLocale('en')
```

- Built-in menu groups are `file`, `edit`, `view`, and `drafting`. Append items using the same group ID, or define a new group. `items` accepts actions, `{ type: 'separator' }`, and `{ type: 'submenu', id, label, items }` such as **View → Zoom**. Actions/submenus can specify an `icon`. `CAD_WORKBENCH_MENU_IDS` contains built-in IDs, and `menuOverrides` replaces a built-in label, enablement predicate, or callback; `false` hides it. Overrides apply only to the top menu, not to keyboard shortcuts or the context menu.
- The inspector has Drawing, Entity, and Layer tabs. It initially opens Drawing, then remembers the last tab. Built-in sections start expanded; click a heading to toggle it, or use **Expand all / Collapse all** for the current tab. These states persist. The Drawing tab shows the read-only canvas ID and visible geometry bounds (width × height) and an editable name (`document.properties.name`). The Layer tab edits name, color, visibility, and lock state; layer IDs and the default layer name `0` are read-only. A single selected entity focuses its layer.
- **Search property titles** finds headings and field labels across the three tabs, rather than field values. Click a suggestion or select it with the arrow keys and Enter. The inspector switches tabs if needed, opens enclosing sections, and scrolls to the match. For a multiple selection, each entity is searchable by its heading; expand an entity to search its individual fields.
- The inspector docks right by default. Click `⇤` / `⇥` in the header to dock left or right, or drag the title to float it. Drag a floating edge or corner to resize, or the inside edge when docked. Handles support arrow keys (`Shift` for larger steps) and can expose directional buttons on click. The docking side persists; `dockInspector('left')` docks programmatically and `resetInspectorLayout()` restores the right-docked layout.
- Built-in text fields save on `Enter` or blur; selects and checkboxes save on change. Custom data does not automatically generate fields or a JSON editor. The demo adds Drawing number, Revision, and Notes via `addInspectorForm()`, storing string keys `drawingNumber`, `revision`, and `notes` in `document.properties`. The first two save on `Enter` or blur; Notes saves on blur and allows newlines. Clearing a field removes the corresponding property, and each commit can be undone.
- Entity and layer color fields open a picker with **Common colors**, **Indexed colors** (ACI 1–255), and **True color** (RGB). Select **Apply** to save. Entity colors also support Default, ByLayer, and ByBlock. `ui.commonColors` overrides preset swatches using ACI, `#RGB` / `#RRGGBB`, or `{ r, g, b }`; `[]` empties the preset without affecting the other modes. Equivalent-looking ACI and RGB values retain their original types.
- The Entity tab shows one entity directly. For multiple selections it shows a count and one initially collapsed section per entity in selection order; several can be expanded and edited independently. Custom `render` returns a native HTML element or `null`. `update` writes based on the current entity snapshot after checking it is still selected. For extension state outside CAD data, call `refreshInspector()`.
- The status bar shows pointer CAD coordinates, single/multiple selection, visible drawing size, fitting/zoom, and drafting aids. Drawing size is width × height of the same CAD geometry bounds used by `fitToView()`, not screen pixels. It shows a placeholder if no entity is visible.
- `ui.modules` configures `menu`, `toolbar`, `inspector`, and `statusBar`. `enabled` and initial `visible` default to `true`; the legacy shorthand `false` means `{ visible: false }`, not disabled. Enabled toolbar, inspector, and status bar have **View** toggles; disabled modules do not mount and have no toggle. `isModuleEnabled()` and `isModuleVisible()` query the distinction. `setModuleVisible(module, visible)` affects only enabled modules, persists by default, and calls `ui.onModuleVisibilityChange(module, visible)` when visibility actually changes. `canvas.destroy()` also destroys the workbench.
- `ui.locale` supports `en` (package default) and `zh-CN`. `getLocale()` / `setLocale()` read or change it without rebuilding the canvas. Switching rerenders inspector fields; save edits you want to keep first. Custom menu labels and form callbacks receive `locale`; drawing content such as layer names and entity text is not translated. The demo defaults to Simplified Chinese and remembers its **Interface Settings → Language** choice.

<a id="inspector-forms"></a>

### Accessing modules and mounting inspector forms

`getModuleElement(module)` returns the root of `menu`, `toolbar`, `inspector`, or `statusBar`, even if hidden. Disabled or destroyed modules return `undefined`.

`addInspectorForm(tab, form, options?)` mounts a caller-owned `HTMLElement` (`<form>` or another container) below built-in fields on `document`, `entity`, or `layer`. Switching tabs/locale or refreshing built-in fields does not rebuild it. The caller owns translation, events, and saving. The return value removes it; an unavailable inspector returns `undefined`.

For an initially expanded collapsible section, pass `{ title: 'Approval' }`. State is restored by tab and title; for translated, changing, or duplicate titles, use a stable ID unique within the tab, e.g. `{ title: 'Approval', sectionId: 'approval' }`. Omit or leave the title blank to mount the form directly without a section or inclusion in bulk expand/collapse.

```ts
const canvas = new CadCanvas(host, { ui: true })
const menu = canvas.workbench?.getModuleElement('menu')

const form = document.createElement('form')
form.setAttribute('aria-label', 'Drawing approval')
form.addEventListener('submit', (event) => event.preventDefault())
const label = document.createElement('label')
const input = document.createElement('input')
input.type = 'checkbox'
input.name = 'approved'
input.checked = canvas.getDocumentProperties().approved === true
input.addEventListener('change', () => {
  canvas.setDocumentProperties({
    ...canvas.getDocumentProperties(),
    approved: input.checked,
  })
})
label.append(input, 'Approved')
form.append(label)
const removeApprovalForm = canvas.workbench?.addInspectorForm('document', form)
// Call removeApprovalForm?.() when no longer needed.
```

<a id="workbench-theme"></a>

### Workbench theme

`ui.theme` sets the initial theme. `colorScheme` can be `dark` (default) or `light`. Override only the `colors` you need; all others use the scheme's defaults.

The menu bar, dropdowns, inspector and status bar share `colors.background` and `colors.highlight` by default. Module colors take precedence. For example, `background: '#1e3a8a'` and `inspectorBackground: '#172554'` give only the inspector its own background. `menuHighlight`, `inspectorHighlight`, and `statusBarHighlight` override highlights separately. Inputs and error messages can also have their own colors.

```ts
const canvas = new CadCanvas(host, {
  ui: {
    theme: {
      colorScheme: 'light',
      colors: {
        accent: '#6d28d9',
        menuBarBackground: '#ede9fe',
        inspectorBackground: '#faf8ff',
        statusBarBackground: '#ede9fe',
      },
    },
  },
})

canvas.workbench?.setTheme({ colorScheme: 'dark', colors: { accent: '#c4b5fd' } })
canvas.workbench?.setTheme() // Restore default colors.
```

`CadWorkbenchColors` covers the menu, inspector, status bar, form, feedback, text, borders and accent. `getTheme()` returns a copy; `setTheme()` replaces the theme without rebuilding the canvas or altering drawing colors, background, or exports. The demo's interface settings remember light/dark mode and accent color.

<a id="settings-persistence"></a>

### Preferences and persistence

By default changed preferences are written to the host window's `localStorage`: background and color inversion, default and state styles, lineweight display, interaction, selection mode, drafting aids, and workbench visibility, language, theme, inspector position/size, active tab, and collapsed sections. Saved fields override constructor options on recreation; unsaved ones use the supplied options. Drawing content, selected entities, and viewport are not preferences. Storage failures and invalid stored data do not prevent use.

`canvas.resetSettings()` restores the configured defaults and clears saved preferences, including inspector group state (form sections expanded, multi-selection entries collapsed). **View → Reset Settings** invokes it and has ID `CAD_WORKBENCH_MENU_IDS.resetSettings`.

By default the key uses the explicit constructor `id`, then the host element ID, then a shared key. For multiple independent canvases, supply distinct `persistence.key` values or distinct canvas/host IDs. `persistence: false` disables reading and writing; cloning does not access preferences storage.

```ts
import { CadCanvas, type CadCanvasSettings } from '@lucilor/cad-canvas'

const preferences = new Map<string, CadCanvasSettings>()
const canvas = new CadCanvas(host, {
  ui: true,
  persistence: {
    key: 'my-editor:canvas',
    storage: {
      load: (key) => preferences.get(key),
      save: (key, settings) => { preferences.set(key, settings) },
    },
  },
})
```

An optional synchronous `storage` adapter implements `load(key)` returning parsed settings (or `undefined` / `null`) and `save(key, settings)` receiving an independent serializable snapshot. Supplying only `key` still uses `localStorage`. Adapter exceptions do not interrupt canvas operation.

<a id="canvas-api"></a>

## Canvas API

```ts
new CadCanvas(container: HTMLElement, options?: CadCanvasOptions)

interface CadCanvasOptions {
  ui?: boolean | CadWorkbenchOptions // Optional workbench; off by default.
  persistence?: false | CadCanvasPersistenceOptions // Defaults to localStorage.
  id?: string // Any nonempty canvas ID; omission generates a UUID.
  documentProperties?: CadDocumentProperties // Custom properties, separate from built-in fields.
  entities?: readonly CadEntityInput[]
  layers?: readonly CadLayerData[] // Initial layers; '0' is supplied automatically.
  dimensionStyles?: readonly CadDimensionStyleData[] // Named dimension styles.
  activeDimensionStyleId?: string // Style for new workbench dimensions; defaults to Standard.
  blocks?: readonly CadBlockDefinition[] // Initial definitions with local geometry.
  groups?: readonly CadGroupInput[] // Initial groups.
  blockInstances?: readonly CadBlockInstanceInput[] // Initial block insertions.
  background?: string // CSS color; defaults to '#ffffff'.
  autoInvertColor?: boolean | CadAutoInvertColorOptions // Automatically adjust low-contrast colors; defaults to false.
  defaultStyle?: Partial<CadStyle>
  lineWeightSettings?: Partial<CadLineWeightSettings>
  viewport?: Partial<CadViewport>
  stateStyles?: CadStateStyles
  entityRenderer?: CadEntityRenderer // Custom Leafer UI display for each entity.
  interaction?: CadInteractionConfig
  drafting?: CadDraftingOptions // Initial object snap and persistent ortho.
  selectionMode?: CadSelectionMode // 'single' (default) or 'multiple'.
  clearSelectionOnBlankClick?: boolean // Defaults to true.
  on?: CadCanvasEventHandlers
  contextMenuButtons?: readonly CadContextMenuButton[] // Custom entries appended after built-ins.
  actions?: readonly CadActionConfig[] // Actions with optional shortcut and context menu entry.
}

interface CadAutoInvertColorOptions {
  referenceColor?: string // Contrast reference; defaults to canvas background.
  threshold?: number // WCAG threshold (>= 1), defaults to 1.2.
}

type CadEntityInput = CadEntity | CadEntityData
type CadJsonPrimitive = string | number | boolean | null
type CadJsonValue = CadJsonPrimitive | CadJsonObject | CadJsonValue[]
interface CadJsonObject { [key: string]: CadJsonValue }
type CadDocumentProperties = CadJsonObject
interface CadCloneOptions { resetId?: boolean }

interface CadViewport {
  center: [x: number, y: number] // CAD coordinates at canvas center.
  zoom: number // CSS pixels per CAD unit.
}

type CadImageType = 'image/png' | 'image/jpeg' | 'image/webp'
type CadSelectionMode = 'single' | 'multiple'

interface CadImageExportOptions {
  pixelRatio?: number // Output pixels per CSS pixel; defaults to 1.
  background?: string | null // Opaque CSS color, null for transparent; defaults to canvas background.
}

interface CadImageEncodeOptions extends CadImageExportOptions {
  type?: CadImageType // Defaults to 'image/png'.
  quality?: number // JPEG/WebP quality, 0..1; browser default if omitted.
}
```

- **Viewport defaults:** Without `viewport`, construction calls `fitToView(32)`. Passing a partial viewport disables initial fitting and defaults missing fields to `center: [0, 0]` and `zoom: 1`. Zoom must be finite and positive and is clamped to `[0.01, 256]`.
- **`render(entities)`** accepts instances, plain data, or a mix, validates and deep-copies them, and replaces all entities while keeping viewport and layers. Validation failure, such as an unknown layer, keeps the old contents intact.
- **`id` / `resetIds()`**: Canvas ID defaults to a UUID. `resetIds()` changes IDs for the canvas, layers, active entities, and local entities in definitions, remapping block members, selection, hover, and drag state. Group IDs, block names and instance IDs, layer names, properties, and listeners remain unchanged. If there was a selection, one `selectionChange` reports the ID remapping. `clone(container, { resetId: true })` applies the same remapping to the new canvas; a default clone preserves IDs, properties, and organization.
- **`getDocumentProperties()` / `setDocumentProperties(properties)`** deep-copy custom document JSON on read/write. Setting emits `documentChange` with `reason: 'properties'`. Values may be finite numbers, strings, booleans, `null`, plain objects, or arrays; functions, `undefined`, `NaN`, infinities, `BigInt`, circular references and non-plain objects are invalid.
- **`exportDocument()` / `exportToJson()`** return an independent complete document or indented JSON. It includes `canvasId`, document/layer/entity `properties`, full layer table, dimension styles, block definitions and instances, and all entities, including hidden ones. Built-in CAD color fields export as ACI `0..256` or lowercase six-digit `#rrggbb`; this applies to layers, references, active entities and local definition geometry. CSS `stroke` and `fill` in style fields are not converted.
- **`importDocument(document, { resetId? })` / `importJson(text, { resetId? })`** validate the format/version and replace atomically. Bare legacy entity arrays and dangling references are invalid. Unknown fields are rejected except unsupported extra fields on dimension entities, named styles and `dimOverride`. Omitted canvas, layer, local block entity, and active entity IDs get UUIDs; explicit non-empty IDs are preserved unless `resetId: true`, which remaps document identity and member references before installation. Background, styles, interaction, listeners, and host stay the same. Existing selection, hover, and gestures clear; a running drag is canceled and an existing selection emits one `selectionChange`. A successful import fits visible content, preserving the viewport if empty/all hidden. Parse/validation failure leaves the old document, ID, viewport and selection untouched. JSON text may have a UTF-8 BOM.
- **`getEntities()`** returns independent entity instances including `layer` and `color`, not live references. **`getEntity(id)`** returns a copy or `undefined`. **`addEntity(entity)` / `addEntities(entities)`** append verified data and return independent copies. **`updateEntity(id, entity)`** replaces a complete entity without changing ID, position in the list or group/block membership. **`removeEntity(id)` / `removeEntities(ids)`** return a removal flag or actually removed IDs. See [Entity CRUD and clipboard](#entity-crud-and-clipboard) for validation and events.
- **`copyEntities(ids, anchor?)` / `pasteEntities(point)` / `hasClipboard()` / `clearClipboard()`** manage the in-memory clipboard. Copy expands to full groups/blocks and records the anchor; paste adds copies with new IDs at the requested CAD position and selects them.
- **`registerContextMenuButton(button, options?)` / `unregisterContextMenuButton(id)`** manage custom entries and submenus. The registration returns an idempotent disposer; actual changes emit `contextMenuButtonsChange`. **`getContextMenuData(context)` / `invokeContextMenuAction(id, context)`** return serializable data (including separators and action-generated items) or reevaluate and invoke an enabled action by ID. See [Context menu](#context-menu).
- **`registerAction(config)` / `unregisterAction(id)` / `getActions()`** configure callable actions, optional shortcuts, and menu entries (`contextMenu: true` or options). Registration returns an idempotent disposer and changes emit `actionsChange`. Built-ins `copy`, `paste`, `delete`, `group`, `select-all`, and `clear-selection` default to `Ctrl+C`, `Ctrl+V`, `Delete`, `G`, `Ctrl+A`, and `Esc`. Unregistering a built-in removes its shortcut but not its default menu entry. See [Actions and shortcuts](#actions-and-shortcuts) and `CAD_BUILT_IN_ACTION_IDS`, `CAD_BUILT_IN_ACTION_SHORTCUTS`, and `CadBuiltInActionId`.
- **`getLayers()` / `getLayer(name)` / `addLayer(layer)` / `updateLayer(name, patch)` / `renameLayer(name, newName)` / `removeLayer(name)`** manage the [layer table](#layers-and-colors).
- **`setBackground(color)` / `getAutoInvertColor()` / `setAutoInvertColor(value)`** set the CSS background or read/write contrast adjustment. **`getLineWeightSettings()` / `setLineWeightSettings(update)`** read or partially update [lineweight display settings](#line-types-and-weights).
- **`setDefaultStyle(style)` / `getDefaultStyle()`** read or replace base style. Setting redraws and emits `styleChange`. **`setStateStyles(styles)` / `getStateStyles()`** replace or read canvas-level state styles with defensive copies; successful sets emit `styleChange`.
- **`getEntityRenderer()` / `setEntityRenderer(renderer?)`** read, change, or clear [custom rendering](#custom-rendering). A failed replacement retains the scene and old renderer.
- **`getInteractionOptions()` / `setInteractionOptions(options)`** read all effective switches (including `pan` and `zoom`) or update a subset. The update cancels active drags/boxes, immediately synchronizes navigation and emits `interactionChange`.
- **`getObjectSnapEnabled()` / `setObjectSnapEnabled(enabled)` / `getOrthoEnabled()` / `setOrthoEnabled(enabled)`** manage persistent object snap and ortho, both off by default and not written into the drawing. The setters require booleans. Actual changes emit `draftingChange` and immediately constrain the active grip again. `getOrthoEnabled()` excludes temporary `Shift` ortho. These APIs throw after destruction.
- **`getDraftingOptions()` / `setDraftingOptions({ objectSnapEnabled?, orthoEnabled? })`** read both mode flags as a snapshot or update either/both. Omitted flags are unchanged. A change emits `draftingChange` with `originalEvent: null`; a non-object update throws `TypeError`.
- **`findObjectSnaps(entities, point, tolerance)`** is a pure query returning distance-stably-sorted `{ point, kind }[]`. Pass entity instances or plain data; `tolerance` is finite, non-negative and in CAD units. The utility does not know drag units or layer visibility; the canvas filters hidden geometry and affected members for active grip snapping.
- **`getSelectedIds()` / `setSelectedIds(ids)` / `clearSelection()`** read selection order or set/clear it. Referencing any group/block member expands to the whole unit; unknown IDs throw `RangeError`. Programmatic and organization-driven selection changes emit `selectionChange` with `originalEvent: null`.
- **`getSelectionMode()` / `setSelectionMode(mode)`** manage pointer selection. Default `'single'` replaces on click/box; `'multiple'` adds, while `Shift`/`Ctrl`/`Cmd` still toggle on click and `Alt` subtracts on box selection. Other values throw `TypeError`. A changed mode emits `selectionModeChange` but leaves the selection unchanged. This is a preference, not drawing data, and the current value is cloned.
- **`on(type, listener)` / `once(type, listener)` / `off(type, listener?)` / `emit(type, payload?)`** subscribe, unsubscribe, or dispatch [custom events](#event-api). `on()` and `once()` return idempotent disposers. `off(type)` clears that event's listeners. Only `off()` remains safe after destruction.
- **`getViewport()` / `setViewport(viewport)`** read or replace the live viewport, including user zoom/pan. **`fitToView(padding = 32)`** uniformly fits visible CAD geometry with CSS-pixel padding; it leaves the viewport unchanged with no visible entities.
- **`cadToScreen(point)` / `screenToCad(point)`** convert between CAD `[x, y]` and CSS-pixel `{ x, y }` relative to the canvas top left.
- **`toCanvas(options?)` / `toDataURL(options?)` / `toBase64(options?)`** synchronously capture the current viewport as a new `HTMLCanvasElement`, a data URL, or just its base64 payload. See [Image export](#image-export).
- **`destroy()`** idempotently frees Leafer, the resize observer and internal DOM. The first call synchronously emits `destroy` before clearing listeners; later calls do nothing. State and rendering methods throw after destruction, but `off()` remains safe.

<a id="image-export"></a>

### Image export

The three methods capture the **current viewport** synchronously, including visible contents at the current pan and zoom, without changing the document or dispatching document/interaction events. Output dimensions are CSS width/height multiplied by `pixelRatio`. Each call produces a new result; past canvases and strings remain usable after another export or `destroy()`, but no new export can start after destruction.

```ts
const imageCanvas = canvas.toCanvas()
imageCanvas.width // 1× pixel ratio by default, e.g. 800 × 600.

imageCanvas.getContext('2d') // Composite more content or call imageCanvas.toBlob().

const dataUrl = canvas.toDataURL({
  type: 'image/jpeg',
  quality: 0.9,
  pixelRatio: 2,
  background: '#ffffff',
})
const rawBase64 = canvas.toBase64({ type: 'image/webp', background: null })
```

- `pixelRatio` must be finite and positive, default `1`. `type` is `'image/png'` (default), `'image/jpeg'`, or `'image/webp'`. `quality` must be finite in `0..1` and applies only to JPEG/WebP; omission uses the browser default and PNG is lossless. Invalid format or quality throws `TypeError`.
- Omit `background` to keep the canvas background; use an opaque CSS color for an export-only override or `null` for transparency (PNG/WebP only; JPEG has no transparency). Empty, invalid, transparent or alpha colors throw `TypeError`.
- The export omits workbench/UI, group and block outlines, box preview, and temporary hover, selected or dragging styles. Selection, hover, gesture, viewport, entities, and renderer remain unchanged. Live rendering, including custom nodes, is restored afterward.
- `toDataURL()` returns the complete data URL with the requested MIME; `toBase64()` strips the prefix; `toCanvas()` returns a native canvas. Renderer, export or encoder failures throw and restore the live view. Unsupported MIME types do not silently fall back. Export is not reentrant.

<a id="entity-crud-and-clipboard"></a>

### Entity CRUD and clipboard

Reads and additions return independent copies. `translate()`, `setColor()`, etc. on a copy do not change the canvas until `updateEntity()` writes it back. `addEntity`, `addEntities`, and `pasteEntities` append to the end; listen for `entitiesChange` to drive a separate entity list.

```ts
const line = canvas.addEntity({
  type: 'line',
  layer: '0',
  start: [0, 0],
  end: [100, 0],
})

const editable = canvas.getEntity(line.id)!
editable.translate(20, 0)
canvas.updateEntity(line.id, editable) // Replace in place, preserving ID, order and membership.

const removedIds = canvas.removeEntities([line.id, 'not-exist']) // ['<line.id>']
```

**CRUD**

- `getEntity(id)` returns a standalone instance or `undefined` for a missing ID.
- `addEntity(entity)` / `addEntities(entities)` accept instances or plain data and return copies in input order. Validation checks fields, unique IDs, known layers, and compatible `groupId`, `blockInstanceId`, and `blockName`. A new group cannot be created across different batches and needs at least two eligible members in its batch. Failure appends nothing.
- `updateEntity(id, entity)` takes a **complete** snapshot, not a patch: geometry, style, layer, properties, etc. are replaced. Omit `entity.id` to inherit the ID; an explicit ID must match. List position is kept. Group/block metadata must match the old data or be omitted and cannot be moved or broken up this way. Construction/validation failure preserves the existing entity.
- `removeEntity(id)` / `removeEntities(ids)` return a flag or the actual deleted IDs in entity order; unknown IDs are ignored. A group left with one member dissolves. Removing a member of a block releases the surviving members and materializes their inherited block color, line type, and lineweight. Active grip/box gestures cancel first; selection and hover update.
- Successful changes emit `entitiesChange` with `addedIds` / `updatedIds` / `removedIds`; a completed changed drag emits an update with the finishing pointer event. Actual selection changes on deletion also emit `selectionChange`. Bulk `render()` replaces contents without `entitiesChange` and drops selected IDs that no longer exist.

**Internal clipboard**

- `copyEntities(ids, anchor = [0, 0])` saves snapshots and returns copied IDs in entity order. A member expands to its whole group or block. Unknown IDs are ignored; no valid source means `[]` and does not overwrite existing clipboard content. `anchor` is in CAD coordinates.
- `pasteEntities(point)` translates copies by `point - anchor`, rebuilds group/block relations, preserves layers and definition references, and assigns new IDs to entities, groups, and instances (`group-N` / `block-N` for organizations). It appends and selects the new entities and returns their IDs; an empty clipboard returns `[]`.
- `hasClipboard()` and `clearClipboard()` query or clear memory clipboard content. This is neither the OS clipboard nor part of the exported JSON. `resetIds()`, document import and `destroy()` clear it too.

The context menu uses the right-click CAD point for both the copy anchor and paste placement. Use the clipboard API directly for exact placement.

<a id="documents-and-properties"></a>

### JSON documents and custom properties

`properties` is separate from CAD fields at all levels: document properties are drawing-wide, and layer/entity properties (including local block geometry) belong to those objects. Keys placed there do not become CAD fields; `id`, `layer`, `color`, `lineType`, `lineWeight`, `visible`, `style`, `type`, and geometry keep the library's own validation and serialization. Valid values are finite numbers, strings, booleans, `null`, plain objects and arrays; functions, `undefined`, `NaN`/`Infinity`, `BigInt`, cycles and non-plain objects are rejected.

```ts
canvas.setDocumentProperties({
  drawingNumber: 'A-102',
  revision: { version: 3, approved: false, note: null },
})

canvas.render([
  {
    type: 'circle',
    layer: '0',
    properties: { partCode: 'P-01', tolerances: [0.1, -0.1] },
    center: [0, 0],
    radius: 25,
  },
])

const json = canvas.exportToJson()
const backup = canvas.exportDocument()
const copy = canvas.clone(otherContainer, { resetId: true })
// Restore elsewhere or later; importJson also accepts text from file.text().
anotherCanvas.importJson(json)
```

```ts
interface CadDocument {
  format: 'cad-canvas' // CAD_DOCUMENT_FORMAT
  version: 1 // CAD_DOCUMENT_VERSION; only version 1 is supported.
  canvasId: string
  properties: CadDocumentProperties // Defaults to {}.
  dimensionStyles?: CadDimensionStyleData[] // Includes built-in Standard by default.
  activeDimensionStyleId?: string // Defaults to 'standard'.
  layers: CadLayerOutputData[] // Includes layer '0'; names and IDs are unique; may have properties.
  blocks: CadBlockDefinition[] // Local entity coordinates; generated IDs are UUIDs.
  blockInstances: CadDocumentBlockInstance[] // ACI or lowercase #rrggbb; entityIds must match entity membership.
  entities: CadEntityData[] // All entities, including hidden ones.
}
```

The package exports `normalizeCadDocument(input)`, `parseCadDocument(text)`, `serializeCadDocument(document)`, `CAD_DOCUMENT_FORMAT`, `CAD_DOCUMENT_VERSION`, `CadDocumentError`, and the `CadDocument`, `CadDocumentBlockInstance`, `CadDocumentProperties`, and `CadJsonValue` types. Normalization validates untrusted data, generates missing IDs, and converts colors to portable representations. Serialization uses fixed field order, two-space indentation, and a trailing newline. Input accepts ACI, short or long hex, supported color keywords and RGB objects; normalized output has only ACI indices or lowercase `#rrggbb` in CAD color fields. Syntax, type, format/version, property and reference failures use `CadDocumentError`, with `code` (`INVALID_JSON`, `UNSUPPORTED_FORMAT`, `UNSUPPORTED_VERSION`, `INVALID_DOCUMENT`), `path`, and optional underlying `cause`.

JSON is treated as data. Unknown fields do not migrate into `properties`; the document does not persist viewport, theme, interaction settings, DOM, or listeners. The target canvas keeps its runtime configuration. Group and block instance IDs are not entity IDs and stay the same during document ID remapping.

**Viewport interaction:** The wheel zooms around the cursor, preserving the CAD location under it. Middle-button drag pans without changing zoom. Disable either with `interaction.zoom: false` or `interaction.pan: false`, and reenable via `setInteractionOptions()`. Resize preserves viewport center and zoom; call `fitToView()` again if you want refitting.

<a id="operation-history"></a>

### Operation history

Each canvas holds the most recent 50 drawing edits in memory. Undo covers entity CRUD, bulk `render()` replacement, completed grip edits, paste, groups, blocks, dimension styles, document import, and entity/drawing/layer changes committed by the inspector. Selection, viewport, drafting flags, and preferences are not history steps. No-op, failed validation, and canceled drag gestures add no history. Committing a new edit after undo discards redo.

Use **Edit → Undo / Redo**, keyboard shortcuts, or `canvas.undo()` / `canvas.redo()`. macOS shows `Cmd+Z` and `Cmd+Shift+Z`; Windows/Linux show `Ctrl+Z` and `Ctrl+Shift+Z` or `Ctrl+Y`. Editable controls keep their own undo shortcuts. `canUndo()` / `canRedo()` query availability; replay methods return whether they actually replayed a step, and optionally accept the originating `Event`. `clearHistory()` discards both stacks without changing the drawing.

```ts
canvas.on('historyChange', ({ action, operation, canUndo, canRedo }) => {
  // action: 'commit' | 'undo' | 'redo' | 'clear'
  console.log(action, operation, { canUndo, canRedo })
})

canvas.runOperation('move-selection', () => {
  for (const id of canvas.getSelectedIds()) {
    const entity = canvas.getEntity(id)
    if (entity) canvas.updateEntity(id, entity.translate(10, 0))
  }
})
```

`runOperation<T>(operation: string, callback: () => T): T` groups synchronous changes into one undo step, keeping the outer operation name if calls are nested. It returns the callback value but does not wait for async work or roll back applied edits. If the callback throws after some changes, the applied subset can still be undone. Each original change emits its business events. Replay emits entity, layer, block or dimension-style events for actual changes, a `documentChange` with `reason: 'undo'` / `'redo'`, then `historyChange`. `CadHistoryChangeEvent` contains `action`, `operation` (e.g. `updateEntity`, `drag`, `inspector.update`, `inspector.updateDocument`, `inspector.updateLayer`; `null` on clear), `canUndo`, `canRedo`, and `originalEvent: Event | null`. History is never part of drawing JSON or preferences.

<a id="interaction-and-events"></a>

### Interaction and events

Interaction and viewport navigation are enabled by default. Middle-button drag always pans instead of dragging entities or starting a box. `interaction: false` disables hover, click, double-click, drag, context menu, box selection, pan and zoom, but does not disable programmatic selection, styling or viewport changes.

```ts
interface CadInteractionOptions {
  hover?: boolean // Defaults to true.
  click?: boolean // Defaults to true.
  doubleClick?: boolean // Defaults to true.
  drag?: boolean // Defaults to true.
  contextMenu?: boolean // Defaults to true.
  boxSelect?: boolean // Drag to box-select in blank space; defaults to true.
  pan?: boolean // Middle-button drag to pan; defaults to true.
  zoom?: boolean // Wheel zoom; defaults to true.
  hitTolerance?: number // Extra outline hit tolerance in CSS pixels; defaults to 6.
  dragThreshold?: number // Box/touch/pen drag threshold and mouse grip-click travel limit; defaults to 4 CSS px.
}
```

The same `CadInteractionOptions` applies to the canvas, entities, and explicitly registered custom parts. These are partial updates or overrides. Explicit part booleans override entity flags, then default to `true`, and are ANDed with the canvas master switch. `hitTolerance` and `dragThreshold` fall back from part to entity to canvas. Entity/part `false` disables all its booleans without losing numeric fallbacks. A started drag keeps its effective hit policy and thresholds until the next gesture; drafting modes and temporary `Shift` can still change active constraints.

Hit testing walks the entity list top down (reverse order), skipping hidden entities, `interaction: false`, and hidden/locked layers. It tests outlines, including line/arc ends, and filled interiors of closed polylines/splines, circles and ellipses when the base style has visible fill. Splines are adaptively subdivided for the current tolerance, which is converted from CSS pixels into CAD units. A dimension's lines/arcs, arrow outlines and text bounds each participate in picking and crossing selection, but select as one entity. Hits extend through group/block membership. A topmost hit with a capability disabled does not pass that input through. Custom parts without explicit `interaction` are display only.

- **Hover:** Entry highlights the hit unit and emits `hover`; moving off emits `hoverEnd` for the old entity. A grouped hit emits one event listing every member in `affectedIds`.
- **Click:** The `click` handler can prevent default selection. Plain click in `'single'` selects only the hit unit; in `'multiple'` it adds the unit and keeps it if already selected. `Shift`/`Ctrl`/`Cmd` + click toggles the whole unit. Blank click clears by default; construct with `clearSelectionOnBlankClick: false` to preserve selection (as the demo does). `selectionChange` follows actual changes.
- **Double-click:** Emits `doubleClick` without built-in reset. The demo uses this to reset geometry while retaining membership.
- **Grip drag:** Select the entity, click its grip to move it, then click to place. The first click must stay within `dragThreshold`. Touch/pen instead press, move and release. A custom part under the grip can override the threshold; otherwise the entity or canvas supplies it. Pressing the entity body does not move it. The nearest draggable grip within 6 CSS pixels wins. Hidden, locked, or non-draggable targets have no grip. `dragStart` can cancel via `preventDefault()`. `drag` and `dragEnd` report cumulative CAD `delta` from the grip start; actual placement changes also emit `entitiesChange`. `Escape`, pointer cancellation, unexpected capture loss, or window blur restore the initial geometry and end with `canceled: true`, `delta: [0, 0]`.
- **Right-click:** A hit emits `contextMenu` first, which can prevent the `contextMenuRequest`. Blank space requests directly with `targetIds` from the selection. The request supplies complete data for external rendering. A visible non-separator item suppresses the browser menu; without one, the browser menu remains unless the listener explicitly takes over using `preventDefault()`. Right-click itself does not change selection, and the event carries mouse buttons and modifier state.
- **Box selection:** Drag the primary button in blank space beyond `dragThreshold`. Left to right is `window` (solid box, fully enclosed objects); right to left is `crossing` (dashed box, touching or enclosed objects). A single-mode box replaces the selection; multiple mode adds by default unless `Alt` is held. `Shift`/`Ctrl`/`Cmd` add, `Alt` removes and wins over other modifiers. Matches expand to whole groups/blocks. On release, `boxSelect` reports `additive` and the current `selectionMode`. `Escape`, pointer cancel, capture loss or window blur cancel the gesture without changing selection or emitting `boxSelect`. Disable with `interaction.boxSelect: false`.
- **Independent capabilities:** Disabling `hover` removes only hover visuals/events, not picking. Disabling `click` also disables default click selection, including blank clearing. `doubleClick`, `contextMenu`, `drag` and `boxSelect` each govern their corresponding events/gesture. Entity `boxSelect` controls inclusion; canvas `boxSelect` controls gesture start. Custom visual parts don't change geometric box selection.
- **Pan and zoom:** Middle-button drag and cursor-centered wheel zoom are enabled by default. Double-click the middle button on the canvas to fit the view, just like the Fit to View menu command. The shortcut also works without the workbench UI. Canvas-level `zoom: false` disables both wheel zoom and middle-button double-click. Change the settings at runtime with `setInteractionOptions()`; `setViewport()` and `fitToView()` still work.

```ts
const options: CadInteractionOptions = {
  hitTolerance: 8,
  dragThreshold: 6,
  doubleClick: false,
  contextMenu: true,
}

const canvas = new CadCanvas(host, {
  entities,
  interaction: options,
  on: {
    hover: ({ entityId }) => setHint(`Hover: ${entityId}`),
    click: ({ entityId }) => console.log('click', entityId),
    doubleClick: ({ entityId }) => console.log('double click', entityId),
    dragEnd: ({ entityId, delta, canceled }) => {
      console.log('drag end', entityId, delta, canceled)
    },
    selectionChange: ({ selectedIds }) => console.log('selected', selectedIds),
  },
})

const unsubscribe = canvas.on('dragStart', (event) => {
  if (event.entityId === 'locked-frame') event.preventDefault()
})
unsubscribe()
```

| Event | Payload | When and what it reports |
| --- | --- | --- |
| `hover` / `hoverEnd` | `CadEntityInteractionEvent` | Enter/leave; `hoverEnd.entity` is the entity just left. |
| `click` / `doubleClick` | `CadEntityInteractionEvent` | Single/double click; `click.preventDefault()` can block default selection. |
| `dragStart` | `CadEntityInteractionEvent` | Mouse grip click or touch/pen threshold crossed; can prevent the drag. `grip` carries `{ kind, point, index? }`. |
| `drag` | `CadEntityInteractionEvent` | Effective geometry update; `entity` is live and `grip` describes the current grip. |
| `dragEnd` | `CadEntityInteractionEvent` | Completed or canceled drag, with `canceled` and `grip`. |
| `contextMenu` | `CadEntityInteractionEvent` | Right-click hits geometry; `preventDefault()` stops the request. |
| `contextMenuRequest` | `CadContextMenuRequestEvent` | Supplies `context`, `items` including separators, and `preventDefault()` for taking over the browser menu. |
| `boxSelect` | `CadBoxSelectEvent` | Completion; `mode`, CAD `bounds`, expanded `entityIds`, `selectedIds`, `addedIds`, `removedIds`, `additive`, `selectionMode`, modifiers and start/end screen points. |
| `selectionChange` | `CadSelectionChangeEvent` | `{ selectedIds, addedIds, removedIds, originalEvent }`. |
| `selectionModeChange` | `CadSelectionModeChangeEvent` | Changed `selectionMode` and `previousSelectionMode`. |
| `entitiesChange` | `CadEntitiesChangeEvent` | `{ addedIds, updatedIds, removedIds, originalEvent }`; `originalEvent` is `PointerEvent` or `null`. Emitted on entity editing, paste, grouping/ungrouping, explosion, and changed completed drags. |

`CadEntityInteractionEvent` has `type`, `entity`, `entityId`, expanded `affectedIds`, CAD `point`, `startPoint`, cumulative `delta`, CSS-pixel `screenPoint` relative to the top left, `button`, `buttons`, `altKey`, `ctrlKey`, `metaKey`, `shiftKey`, `originalEvent`, `canceled`, and a grip description for drag events. `entity` is a live internal instance: transforming it changes internal geometry. Use `getEntities()` for independent snapshots and copy `event.delta` if retaining it. `render()` cancels an active drag first with a canceled `dragEnd`, then replaces entities and keeps only still-existing selection/hover state.

<a id="grips-and-drafting-aids"></a>

#### Grip editing and drafting aids

Grips are editor overlays for selected, visible, interactive, draggable targets and are omitted from image exports. The body is not a drag hotspot. A dimension text grip reports `grip.kind: 'dimension-text'`. Groups and block instances have a single move grip in the center of their combined bounds; any non-draggable member suppresses it.

| Entity | Grips | Effect |
| --- | --- | --- |
| Standalone line | `start`, `end`, and midpoint | Stretch one end or translate the whole unit at the midpoint. |
| Polyline | Vertex and edge midpoints | Move a vertex or both endpoints of an edge. |
| Spline | Interpolation nodes and bounds center | Recompute the curve from a moved node or translate the spline. |
| Circle | Center and quadrant points | Translate at center, change radius at quadrants. |
| Arc | Center plus start/mid/end, or quadrants for a full circle | Translate at center; start/end recalculate radius and angle; midpoint changes radius. |
| Ellipse | Center and four local axis ends | Translate at center or adjust `radiusX` / `radiusY` on its own axis. |
| MTEXT | Insertion point and width | Translate text or change wrap width. |
| Dimension | Definition points, dimension-line offset / arc radius, and text-center | Edit geometry; update `dimensionLinePoint` for linear/aligned or `radius` for angular dimensions; text grip changes only `textPosition`. |
| Group or block instance | Combined bounds center | Atomically translate all members if all allow dragging. |

Select MTEXT and use **Entity → Geometry → Text anchor** to drag/click in the preview; it snaps near corners, edge midpoints and the center. Direct X/Y entry takes `0..1` without snapping (`[0, 0]` top left, `[1, 1]` bottom right). This changes the text box position relative to the CAD insertion point, not the insertion point or text alignment. The optional `anchor: [x, y]` stores custom placement; when absent the old `align` anchor still applies.

`delta` is cumulative from the starting grip. Geometry updates only for an effective change. `F3`, `F8`, and pressing/releasing `Shift` recalculate from the stationary geometry, potentially emitting `drag` without pointer movement. `Escape` restores all members, emits canceled `dragEnd`, and does not emit `entitiesChange`. Parts over actual grips can override drag policy, not create extra grips.

- **Object snap:** Off by default. `F3` or `setObjectSnapEnabled(true)` finds the nearest stationary feature within 10 CSS pixels converted to CAD units. Types include `endpoint` (line, polyline, spline, arc), `midpoint` (segments/arcs), `intersection` (actual visible line/arc/circle intersections; a shared adjacent vertex is not an extra intersection), `center` (circle/arc/ellipse), `quadrant` (circle/arc/ellipse), `insertion` (text) and `node` (spline/dimension). Hidden entities are not snap targets and the entire moving unit is excluded. The pure `findObjectSnaps()` does not know these canvas states.
- **Ortho:** Off by default. `F8` or `setOrthoEnabled(true)` constrains movement to a CAD axis through the starting grip. The dominant absolute delta chooses the axis; ties favor horizontal. An in-tolerance exact snap takes priority over an orthogonal projection.
- **Temporary `Shift`:** During a grip edit press and hold for ortho, then release to restore the `F8` setting. `getOrthoEnabled()` and `draftingChange` reflect only the persistent flag. Starting modifiers and subsequent key transitions update constraints without moving the pointer; selection modifiers are unchanged.
- **Keys and APIs:** The window-level `F3` / `F8` handler works during grip drag, but not after destruction, in editable controls/IME composition, for repeats, when already prevented, or with `Ctrl`/`Meta`/`Alt`. A change consumes the default behavior and emits `draftingChange` with the `KeyboardEvent`; programmatic changes use `originalEvent: null`. Same-value sets emit nothing; invalid booleans throw `TypeError`. These preferences aren't document data; clone resets the two modes to off.

<a id="event-api"></a>

#### Event API and custom events

`on(type, listener)` and `once(type, listener)` return idempotent disposers. `off(type, listener)` removes all registrations of that listener for the type, including once; `off(type)` removes every listener for that type. `emit(type, payload?)` requires an object payload if present; its `type` cannot override the dispatched type.

Listeners run synchronously in registration order. Additions during dispatch start on the next emit; listeners already removed do not run. One-time listeners are removed before invocation, even if they throw. Listener failures don't prevent remaining callbacks; the first error is rethrown and later ones are reported via `console.error`. `destroy()` emits `destroy`, clears listeners, and makes future `on`, `once` and `emit` throw; `off` stays safe.

```ts
const stopZoom = canvas.on('viewportChange', ({ viewport, reason }) => {
  console.log(reason, viewport.zoom)
})
stopZoom()

canvas.on('part:saved', (event) => {
  console.log(event.type, event.partId) // 'part:saved', 'P-01'
})
canvas.emit('part:saved', { partId: 'P-01' })
```

Successful built-in operations emit the following events. Read-only calls and validation failures do not emit change events. Subscribe early via `new CadCanvas(host, { on: { entitiesChange: ..., selectionChange: ... } })`; constructor initial rendering and fitting happen before those subscriptions take effect.

| Event | Payload | Operation and fields |
| --- | --- | --- |
| `viewportChange` | `CadViewportChangeEvent` | Set/programmatic zoom/reset (`set`), `fitToView` (`fit`), user `pan` / `zoom`, host `resize`; independent `viewport` and `previousViewport` snapshots and a driving wheel/pointer event or `null`. |
| `documentChange` | `CadDocumentChangeEvent` | Import (`import`), `render`, `resetIds`, properties (`properties`), `undo`, or `redo`; `document` matches `exportDocument()`. |
| `dimensionStyleChange` | `CadDimensionStyleChangeEvent` | Named style addition, update, removal, activation, import or history replay; `action`, `activeStyleId`, and independent `styles` snapshot. |
| `layersChange` | `CadLayersChangeEvent` | Add, update/rename, remove, or replay; `layer` (removed copy on deletion), `previousLayer` (prior state or `null`), and all `layers`. Rename emits `update` and reports old and new names. |
| `blocksChange` | `CadBlocksChangeEvent` | Create/remove/insert/explode or replay; `name`, `block`, relevant `instance`, `affectedIds`. |
| `clipboardChange` | `CadClipboardChangeEvent` | Copy, nonempty clear, import or ID reset; `hasClipboard`, `entityIds`, `anchor` in CAD. |
| `styleChange` | `CadStyleChangeEvent` | Base/state style set; current and previous `defaultStyle` / `stateStyles`. |
| `interactionChange` | `CadInteractionChangeEvent` | Interaction options set; merged `options` and `previousOptions`. |
| `draftingChange` | `CadDraftingChangeEvent` | Actual persistent snap/ortho changes; `objectSnapEnabled`, `orthoEnabled`, original key event or `null`. Temporary Shift does not emit it. |
| `selectionModeChange` | `CadSelectionModeChangeEvent` | Actual mode change; new and previous mode, no change to selection. |
| `actionsChange` | `CadActionsChangeEvent` | Action register/unregister; `id` and copies of `actions`. |
| `contextMenuButtonsChange` | `CadContextMenuButtonsChangeEvent` | Custom button register/unregister; `id` and copies of `buttons`. |
| `historyChange` | `CadHistoryChangeEvent` | Commit, undo, redo, or clear; see [Operation history](#operation-history). |
| `destroy` | `CadDestroyEvent` | Synchronously before first destruction cleanup. |

<a id="context-menu"></a>

### Context menu

`interaction.contextMenu` defaults to enabled, but CadCanvas only provides data, not a menu DOM, styles, or global menu handlers. A hit emits `contextMenu`; use `event.preventDefault()` to suppress the following request. A right-click in blank space instead derives data immediately from the selection and clipboard. Either path can emit `contextMenuRequest`:

```ts
interface CadContextMenuData {
  context: CadContextMenuContext
  items: readonly CadResolvedContextMenuEntry[]
}

interface CadContextMenuRequestEvent extends CadContextMenuData {
  type: 'contextMenuRequest'
  readonly defaultPrevented: boolean
  preventDefault(): void // Mark handled and suppress the browser menu.
}

type CadResolvedContextMenuEntry =
  | CadResolvedContextMenuDataItem
  | { readonly type: 'separator' }

interface CadResolvedContextMenuDataItem {
  id: string
  label: string
  icon?: string
  shortcut?: string
  danger: boolean
  disabled: boolean
  items?: readonly CadResolvedContextMenuEntry[]
}
```

Render your own menu with `event.context` and `event.items`. Dynamic conditions are reevaluated, and `visible` must return `true`; `hidden: true` takes precedence. Thus hidden entries disappear and disabled entries stay with `disabled: true`. Empty submenus and leading, trailing, or duplicate separators are removed. `{ type: 'separator' }` can be tested by `isCadResolvedContextMenuSeparatorData()`. With no visible buttons the array is empty and the browser menu remains; otherwise it is prevented. `event.preventDefault()` explicitly takes over and sets `defaultPrevented`. Disabling context menu interaction prevents both events.

`getContextMenuData(context)` returns the same `{ context, items }` without DOM changes. `resolveCadContextMenuData(context, customButtons?)` is the pure resolver; `resolveCadContextMenuItems()` gives a simplified list without separators. Store the original context and call `canvas.invokeContextMenuAction(id, context)`, or use `invokeCadContextMenuAction(id, context, customButtons?)` independently of the canvas registry. Invocation reevaluates availability against the current configuration; missing, hidden, disabled, or non-action entries return `false`; an invoked action returns `true`. Synchronous exceptions and Promise rejections are reported to `console.error`. `close()` is a no-op in the external action context: the host closes its UI.

The host handles positioning, keyboard navigation, focus restoration, styling and dismissal. The demo's [ContextMenu.tsx](https://github.com/Lucilor/cad-canvas/blob/main/src/demo/ContextMenu.tsx) shows a nested Web Awesome implementation. A hit on a selected entity gives `targetIds` equal to the whole selection; another hit targets its full group/block unit. Blank clicks use `selectedIds` for `targetIds` with no `entity` or `entityId`. `selectedIds` is always the selection snapshot. Default labels in context-menu data are Chinese; these English glosses describe their functions:

| ID | Label | Default key | Action |
| --- | --- | --- | --- |
| `copy` | Copy | `Ctrl+C` | `copyEntities(targetIds, point)` around the click point. |
| `paste` | Paste | `Ctrl+V` | `pasteEntities(point)` and select copies; disabled without clipboard contents. |
| `delete` | Delete | `Delete` | `removeEntities(targetIds)`. |
| `group` | Group | — | Submenu containing group-related operations. |
| `group-create` | Group selected | `G` | `group(targetIds)` with at least two eligible ungrouped, non-block entities. |
| `group-remove` | Ungroup | `G` | `ungroup()` on the target groups, disabled when there are none. |
| `group-select` | Select whole group | — | `setSelectedIds(targetIds)` for groups. |
| `block-explode` | Explode block instance | — | `explodeBlock()` on target instances, disabled when there are none. |
| `select-all` | Select all | `Ctrl+A` | `setSelectedIds(getCadSelectableEntityIds(canvas))` for visible, interactive geometry on visible unlocked layers; disabled when all eligible entities are selected. |
| `clear-selection` | Clear selection | `Esc` | `clearSelection()`; hidden when empty. |

On blank space `copy`, `delete` and `group` require targets; `paste` requires clipboard contents, `select-all` requires eligible objects, and `clear-selection` requires selection. On an entity, `paste` appears but is disabled with an empty clipboard. `select-all` is visible when objects qualify and disabled if all are selected. Hidden entries are absent; disabled ones remain. With no selection, clipboard, or eligible objects, blank-space right-click has no default entries and doesn't suppress the browser menu.

Keyboard copy and paste use the latest pointer CAD position (the view center before first pointer entry). `G` ungroups groups in the target set or groups eligible targets; `Ctrl+A` selects eligible entities; `Esc` clears selection after gesture cancellation has precedence. Shortcuts do not take over editable controls, IME, or an active grip/box. `F3` and `F8` are separate drafting aids. The demo menu handles keys internally and closes first on `Escape`. Unregistering an action removes its shortcut but neither its reserved ID nor the default menu entry.

Built-in IDs are reserved. Custom buttons come next, then action-generated entries. Use initial `contextMenuButtons` or runtime registration. `clone()` preserves the custom menu registrations. Retrieval, request and invocation all see the latest register and menu conditions.

```ts
interface CadContextMenuContext {
  canvas: CadCanvas
  entity?: CadEntity // Only when right-click hits an entity.
  entityId?: string // Only when right-click hits an entity.
  point: [number, number] // Right-click point in CAD coordinates.
  screenPoint: { x: number; y: number } // Relative to the host top left.
  originalEvent: MouseEvent
  targetIds: string[] // The selected/hit unit; on blank space equals selectedIds.
  selectedIds: string[]
}

interface CadContextMenuActionContext extends CadContextMenuContext {
  close(): void // No-op; the host handles menu dismissal.
}

interface CadContextMenuButton {
  id: string // Unique custom ID; reserved IDs are not permitted.
  label: string | ((context: CadContextMenuContext) => string)
  icon?: string
  shortcut?: string // Display only; use an action to bind a real shortcut.
  danger?: boolean
  disabled?: boolean | ((context: CadContextMenuContext) => boolean)
  hidden?: boolean | ((context: CadContextMenuContext) => boolean)
  visible?: boolean | ((context: CadContextMenuContext) => boolean) // Show only when true; hidden: true takes precedence.
  action?: (context: CadContextMenuActionContext) => void | Promise<void>
  children?: readonly (CadContextMenuButton | { type: 'separator' })[]
}

interface CadRegisterContextMenuButtonOptions {
  parentId?: string // Append inside this custom submenu.
  before?: string // Insert before this custom sibling.
  after?: string // Insert after this sibling; cannot combine with before.
}
```

```ts
canvas.registerContextMenuButton({
  id: 'review-tools',
  label: 'Review',
  children: [
    {
      id: 'review-approve',
      label: 'Approve',
      action: ({ targetIds }) => approve(targetIds),
    },
    { type: 'separator' },
    {
      id: 'review-reject',
      label: 'Reject',
      danger: true,
      action: ({ targetIds }) => reject(targetIds),
    },
  ],
})

// Add to an existing submenu and position by a sibling ID.
canvas.registerContextMenuButton(
  {
    id: 'review-note',
    label: 'Add note',
    action: ({ entityId }) => openNote(entityId),
  },
  { parentId: 'review-tools', after: 'review-approve' },
)

const dispose = canvas.registerContextMenuButton({
  id: 'export-selected',
  icon: '⇩',
  label: ({ selectedIds }) => `Export selected (${selectedIds.length})`,
  disabled: ({ selectedIds }) => selectedIds.length === 0,
  action: async ({ selectedIds }) => {
    await exportEntities(selectedIds)
  },
})

dispose() // Unregister only export-selected.
canvas.unregisterContextMenuButton('review-tools') // Unregister the submenu and all descendants.
```

- **Nested registration:** `registerContextMenuButton(button, options?)` validates and deep-copies the tree. Every ID must be nonempty and unique across the tree, including submenus at any depth. Exactly one of `action` or `children` is required. Separator and hidden-child normalization follows the data rules above. `parentId` identifies an existing custom submenu; `before` / `after` choose one existing sibling as the insertion anchor, are mutually exclusive, and default to append when omitted. Failed registration keeps the current data. `unregisterContextMenuButton(id)` removes a whole subtree and returns whether it existed. Built-ins cannot be removed this way; the returned disposer affects only its own registration.
- **Dynamic fields:** `label`, `disabled`, `hidden`, and `visible` can use the current context. A displayed `icon` or `shortcut` is only presentation; use `registerAction()` for key binding. Async actions are supported and errors reported. The host owns dismissal and input handling.
- **Context-aware actions:** Use `context.canvas` for CRUD. Blank clicks don't have `entity` / `entityId`:

```ts
canvas.registerContextMenuButton({
  id: 'rename-entity',
  label: 'Rename',
  visible: ({ entityId }) => entityId !== undefined,
  action: ({ canvas, entityId }) => {
    const entity = entityId ? canvas.getEntity(entityId) : undefined
    if (!entity) return
    // Write changes back with canvas.updateEntity(entity.id, ...).
  },
})
```

`context.entity` is the snapshot from data resolution. Read a fresh `getEntity()` before editing. To customize selection or prevent the normal request on entities, listen for `contextMenu`; it does not fire on blank space. Resolve or invoke the pure functions with your own context/buttons if needed.

<a id="actions-and-shortcuts"></a>

### Actions and shortcuts

An action packages a reusable function. `shortcut` binds keyboard input and `contextMenu` controls display. `contextMenu: true` reuses the action's label, icon and state conditions; an options object customizes the menu separately. Configure either or both via constructor `actions` or runtime registration.

Each canvas registers the six built-ins from [Context menu](#context-menu): `copy`, `paste`, `delete`, `group`, `select-all`, and `clear-selection`. They use the same registry, shortcut matching, `disabled` handling and conflict checks as external actions. `getActions()` includes them; `unregisterAction()` removes a registration without removing the corresponding default menu button.

```ts
const dispose = canvas.registerAction({
  id: 'demo-mirror-horizontal',
  label: 'Mirror horizontally',
  icon: '⇋',
  shortcut: 'Shift+H',
  contextMenu: {
    label: ({ targetIds }) => `Mirror horizontally (${targetIds.length})`,
    visible: ({ targetIds }) => targetIds.length > 0,
  },
  action: ({ targetIds }) => mirrorSelectionHorizontally(targetIds),
})

dispose() // Remove this registration, freeing its menu entry and shortcut.
```

```ts
interface CadActionConfig {
  id: string
  action: (context: CadActionContext) => void | Promise<void>
  label?: string | ((context: CadActionContext) => string) // Defaults to id.
  icon?: string
  danger?: boolean
  shortcut?: string | CadShortcutOptions | false | null // No shortcut by default.
  contextMenu?: boolean | CadActionContextMenuConfig // Defaults to false; an object enables and customizes an entry.
  disabled?: boolean | ((context: CadActionContext) => boolean)
  hidden?: boolean | ((context: CadActionContext) => boolean)
  visible?: boolean | ((context: CadActionContext) => boolean) // Menu only; shows only when true.
}

// Menu presentation like CadContextMenuButton; id and action are inherited.
interface CadActionContextMenuConfig {
  label?: string | ((context: CadContextMenuContext) => string)
  icon?: string
  danger?: boolean
  disabled?: boolean | ((context: CadContextMenuContext) => boolean)
  hidden?: boolean | ((context: CadContextMenuContext) => boolean)
  visible?: boolean | ((context: CadContextMenuContext) => boolean)
}

interface CadShortcutOptions {
  key: string
  ctrl?: boolean
  meta?: boolean
  alt?: boolean
  shift?: boolean
}

type CadActionContext = CadActionMenuContext | CadShortcutActionContext

interface CadActionMenuContext extends CadContextMenuActionContext {
  source: 'contextMenu'
}

interface CadShortcutActionContext {
  source: 'shortcut'
  canvas: CadCanvas
  selectedIds: string[]
  targetIds: string[] // Same as selectedIds, for use in shared actions.
  originalEvent: KeyboardEvent
  point?: [number, number] // Latest pointer location in CAD coordinates.
  screenPoint?: { x: number; y: number } // CSS pixels from the host top left.
}
```

- **Registration:** `registerAction(config)` validates and snapshots the configuration, returning an idempotent `() => boolean` disposer for this registration. `unregisterAction(id)` returns whether it existed; `getActions()` returns defensive copies ordered by registration. An ID cannot overlap reserved built-in action/menu IDs (even after unregistration), custom menu IDs, or another action. Conflicts throw `RangeError`, invalid config throws `TypeError`, and a failed register changes nothing. Clone copies custom actions and built-in registration state. Constructor actions cannot claim built-in shortcuts; first unregister the corresponding built-in if you need the combination.
- **Shortcut syntax:** Pass strings such as `'Ctrl+Shift+Z'`, `'Shift+H'`, `'Escape'`, or an object such as `{ key: '+', ctrl: true }` for awkward key names. Modifier names are case-insensitive; `Control` = `Ctrl`, `Cmd`/`Command` = `Meta`, `Option` = `Alt`. Common keys including Escape, arrows, editing keys, punctuation and `F1`–`F24` are normalized. Matching compares `KeyboardEvent.key` case-insensitively and requires all four modifier flags to match exactly. Duplicate normalized combinations throw `RangeError`; display order is `Ctrl+Shift+Alt+Meta+key`.
- **Triggering:** A window `keydown` ignores editable controls, IME, repeats, already prevented events and active grip/box gestures. An exact shortcut consumes default behavior before checking `disabled`, even for disabled built-ins (for example `Ctrl+C` without selected entities, `Ctrl+V` with no clipboard, or `Ctrl+A` with nothing eligible). `F3`/`F8` are checked separately first and work in grip drag. The host menu can intercept bubbling for its own key handling.
- **Menu options:** Enabled action entries follow built-ins and custom buttons. `label`, `icon`, `danger`, `disabled`, `hidden` and `visible` inherit from the action unless the menu explicitly provides that field. A menu `disabled: false` can override top-level `disabled: true` without enabling the shortcut. Missing or blank resolved labels fall back to `id`. `visible` must be strictly `true` and `hidden` wins. Menu options cannot contain `children`. The displayed shortcut comes from the normalized action shortcut. Invocation sets `source: 'contextMenu'` and supplies the full action context, including no-op `close()`. Blank clicks can invoke actions with no hit entity. A shortcut-only action does not appear in menu data.
- **Shortcut context:** `source` is `'shortcut'`, `selectedIds` equals `targetIds`, and `originalEvent` is the keyboard event. `point` and `screenPoint` exist only once the pointer has entered the canvas. Top-level `disabled` applies to both entries unless overridden in menu configuration. `hidden` and `visible` affect only menu inclusion. Async actions are supported; invocation reports synchronous and Promise failures via `console.error`.

<a id="groups-and-blocks"></a>

### Groups and CAD blocks

A group binds existing entities into one interaction unit. A block definition stores local geometry relative to its `basePoint` and can be inserted at other locations with rotation, scale, layer and CAD appearance options. Neither adds new geometric entity types; members remain independent entities in the model.

```ts
// Group the two members for hover, selection, grip movement and box selection.
const [profile, rotated] = canvas.getEntities()
const groupId = canvas.group([profile!.id, rotated!.id])

const definition = canvas.createBlock(
  'WIDGET',
  [profile!.id, rotated!.id],
  [780, 380],
)
canvas.addLayer({ name: 'WIDGETS' })
const instance = canvas.insertBlock('WIDGET', [1130, 210], {
  rotation: 15,
  scale: 0.9,
  instanceId: 'widget-a',
  layer: 'WIDGETS',
  color: CAD_COLOR_BY_BLOCK,
})

canvas.explodeBlock(instance.id) // Detach members; preserve geometry, IDs and inherited ByBlock color.
canvas.removeBlock('WIDGET') // Allowed only once no instance uses the definition.
```

- **`group(entityIds, { id? })` / `ungroup(groupId)` / `getGroups()`**: At least two existing ungrouped entities outside block instances are required. With no explicit ID, `group` creates and returns `group-1`, `group-2`, etc. Members share `groupId`; `ungroup` clears it and returns member IDs. Selection, hover, box selection, and grip starts expand to the whole group.
- **`createBlock(name, entityIds, basePoint)` / `getBlocks()` / `getBlock(name)` / `removeBlock(name)`**: Copy selected source geometry, layer and color into a local definition with coordinates relative to `basePoint`, without group/block metadata or changes to the sources. The name must be nonempty and unique; the return is a defensive copy. `getBlock` returns `undefined` if missing. Removing a missing or referenced definition throws `RangeError`.
- **`insertBlock(blockName, point, { rotation?, scale?, instanceId?, color?, layer?, lineType?, lineWeight? })` / `getBlockInstances()` / `getBlockInstance(id)` / `explodeBlock(id)`**: Place the local origin at `point`, rotate counterclockwise in degrees and scale uniformly around that point (defaults `0` and `1`). Members append to the entity list and the returned reference contains `{ id, blockName, entityIds, layer, color }` with optional line properties. Automatic reference IDs are `block-1`, `block-2`, etc.; local definition and inserted member IDs are independent UUIDs rather than derived from the instance ID. The reference stores actual member IDs. Existing explicit IDs remain valid. Insert does not auto-select the instance or change the viewport.
- **Reference appearance and layers:** Default reference color is ByLayer (`256`); members can use ByBlock (`0`). An explicit insertion layer moves all members to that layer and is saved to `instance.layer`; no explicit layer means the reference defaults to `'0'` while members retain their definition layers. Unknown layers throw `RangeError`. `lineType` and `lineWeight` can also be inherited [from the reference](#line-types-and-weights). Members store `blockInstanceId` and `blockName`; explosion detaches members, preserving geometry and IDs and materializing inherited block color, line type, and lineweight. It returns the member IDs, and those entities can be individually selected or regrouped.
- **Initial data:** `new CadCanvas(host, { layers, entities, blocks, groups, blockInstances })` configures initial tables and instances; block input supports `color`, `layer`, `lineType`, and `lineWeight`. Organization processing uses `layers` → `blocks` → `groups` → `blockInstances`. When organization changes during selection or a gesture, selection/hover expand to the new unit; `selectionChange` uses `originalEvent: null` if selection changes.
- All members must be visible, on visible unlocked layers, and allow interaction/drag for one combined-bounds grip to atomically translate the unit. A hidden or locked member isn't picked or independently box selected, but its ID remains selected when another member selects the unit. A member with `interaction: { boxSelect: false }` is excluded from box picking but can still be hovered/clicked. `render(newEntities)` retains layers and definitions; matching `groupId` / `blockInstanceId` / `blockName` preserve belonging.

<a id="validation-and-errors"></a>

### Validation and errors

Invalid constructor options and entity data throw synchronously:

- `CadEntityError`: unknown types, duplicate/invalid IDs, unknown fields, invalid properties, too few polyline/spline points, non-positive radii/axes, or invalid angles/visibility. `error.entityId` can identify the entity.
- `CadDocumentError`: document parsing, normalization or import failures for syntax, format/version, structure, properties, IDs and references; includes a code and field path.
- `TypeError`: invalid host/options types, point/color/style/viewport values, or transform parameter types.
- `RangeError`: non-positive zoom or invalid padding/size, out-of-range ACI/RGB values, duplicate, missing or referenced layers, non-finite transform dimensions, scale limits, or out-of-range coordinates.

<a id="scope"></a>

## Current scope

CadCanvas focuses on vector rendering, geometry transforms, pointer interaction and viewport management for 2D CAD, not DXF/DWG parsing. It supports outline/fill picking, window/crossing box selection, groups, reusable CAD blocks, layer visibility/locking, ACI and inherited block/layer appearance, interaction styles, cancelable grip editing, CRUD and an internal clipboard, extensible nested context-menu data and actions with shortcuts, versioned JSON documents, and current-viewport PNG/JPEG/WebP output. Drafting aids include feature snapping and ortho. Nested blocks, block attributes, editing inside blocks, arbitrary control points or rotate handles, keyboard nudging, polar/object tracking, grids, a full snap configuration UI and continuous geometric constraints are not implemented. `getEntities()` is not a complete document; use `exportToJson()` / `exportDocument()` for layers, named styles, block references and business properties. Layers support visibility, locking, color, line type and lineweight, but not freezing or plot styles. The clipboard is not shared across canvases. The host supplies its own context-menu UI. Performance measurements describe the current browser and device, not guaranteed throughput.
