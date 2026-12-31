export const cadWorkbenchStyles = `
.cad-workbench-shell {
  --cad-menu-height: 0px;
  --cad-toolbar-height: 0px;
  --cad-status-height: 0px;
  --cad-inspector-width: 0px;
  --cad-workbench-columns: minmax(0, 1fr) var(--cad-inspector-width);
  --cad-drawing-column: 1;
  --cad-inspector-column: 2;
  position: relative;
  width: 100%;
  height: 100%;
  display: grid;
  grid-template: var(--cad-menu-height) var(--cad-toolbar-height) minmax(0, 1fr) var(--cad-status-height) / var(--cad-workbench-columns);
  isolation: isolate;
}
.cad-workbench-shell[data-menu-visible] { --cad-menu-height: var(--cad-measured-menu-height, var(--cad-workbench-menu-height, 36px)); }
.cad-workbench-shell[data-toolbar-visible] { --cad-toolbar-height: var(--cad-measured-toolbar-height, 84px); }
.cad-workbench-shell[data-status-bar-visible] { --cad-status-height: var(--cad-measured-status-height, var(--cad-workbench-status-height, 34px)); }
.cad-workbench-shell[data-inspector-visible]:not([data-inspector-floating]) { --cad-inspector-width: var(--cad-inspector-resized-width, var(--cad-workbench-inspector-width, min(48%, 300px))); }
.cad-workbench-shell[data-inspector-visible][data-inspector-dock-left] {
  --cad-workbench-columns: var(--cad-inspector-width) minmax(0, 1fr);
  --cad-drawing-column: 2;
  --cad-inspector-column: 1;
}
.cad-workbench-shell > [data-cad-canvas] { grid-area: 3 / var(--cad-drawing-column); min-width: 0; min-height: 0; }
/* The inner drawing surface is a programmatic focus target, not a Tab stop. */
.cad-workbench-shell > [data-cad-canvas][tabindex="-1"]:focus { outline: none; }
.cad-workbench-shell > .cad-workbench-overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}
.cad-workbench-overlay > .leafer-overlay-view { position: absolute; inset: 0; }
.cad-workbench-chrome {
  --cad-ui-bg: var(--wa-color-surface-default);
  --cad-ui-line: var(--wa-color-surface-border);
  --cad-ui-fg: var(--wa-color-text-normal);
  --cad-ui-muted: var(--wa-color-text-quiet);
  --cad-ui-highlight: var(--wa-color-neutral-fill-normal);
  --cad-ui-accent: var(--wa-color-focus);
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  display: grid;
  grid-template: var(--cad-menu-height) var(--cad-toolbar-height) minmax(0, 1fr) var(--cad-status-height) / var(--cad-workbench-columns);
  color: var(--cad-ui-fg);
  font: 14px/1.4 var(--wa-font-family-body, system-ui, sans-serif);
}
.cad-workbench-chrome :where(wa-button, wa-input, wa-select, wa-textarea, wa-checkbox, wa-slider, wa-tab) {
  --wa-color-focus: var(--cad-ui-accent);
}
.cad-workbench-chrome :is(wa-input, wa-select, wa-textarea) {
  --wa-form-control-background-color: var(--cad-workbench-input-background, var(--cad-ui-bg));
  --wa-form-control-label-color: var(--cad-ui-fg);
  --wa-form-control-value-color: var(--cad-ui-fg);
  --wa-form-control-hint-color: var(--cad-ui-muted);
  --wa-form-control-padding-block: .55em;
  min-inline-size: 0;
}
.cad-workbench-chrome :is(wa-input, wa-select, wa-textarea)[aria-invalid="true"] {
  --wa-form-control-border-color: var(--cad-workbench-error-border, var(--wa-color-danger-border-loud));
}
.cad-workbench-chrome [hidden] { display: none !important; }
.cad-workbench-chrome :where(button, input, select, textarea) { font: inherit; color: inherit; }
.cad-workbench-chrome :where(button, input, select, textarea):focus-visible { outline: 2px solid var(--cad-ui-accent); outline-offset: 1px; }
.cad-workbench-chrome button {
  background: transparent;
  border: 1px solid transparent;
  border-radius: 5px;
  padding: 4px 9px;
  cursor: pointer;
}
.cad-workbench-chrome button:disabled { opacity: .5; cursor: default; }
.cad-workbench-chrome input[type="checkbox"] { accent-color: var(--cad-ui-accent); }
.cad-workbench-chrome button:not(:disabled):hover,
.cad-workbench-chrome button[aria-expanded="true"] { background: var(--cad-module-highlight, var(--cad-ui-highlight)); }
.cad-workbench-chrome > nav {
  --cad-module-highlight: var(--cad-workbench-menu-hover, var(--cad-ui-highlight));
  position: relative;
  z-index: 2;
  grid-area: 1 / 1 / 2 / 3;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  align-self: start;
  box-sizing: border-box;
  min-height: var(--cad-workbench-menu-height, 36px);
  gap: 1px 4px;
  padding: 2px 6px;
  background: var(--cad-workbench-menubar-background, var(--cad-ui-bg));
  border-bottom: 1px solid var(--cad-workbench-menubar-border, var(--cad-ui-line));
  pointer-events: auto;
  touch-action: manipulation;
}
.cad-workbench-menu-trigger::part(button) {
  min-height: 30px;
  white-space: nowrap;
}
.cad-workbench-menu-panel {
  position: absolute;
  box-sizing: border-box;
  inline-size: max-content;
  min-inline-size: min(13.75rem, 100%);
  max-inline-size: min(24rem, 100%);
  overflow: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  pointer-events: auto;
  display: grid;
  gap: 1px;
  background: var(--cad-workbench-menu-background, var(--cad-ui-bg));
  border: 1px solid var(--cad-workbench-menu-border, var(--cad-ui-line));
  border-radius: var(--wa-border-radius-m);
  box-shadow: var(--wa-shadow-l);
  padding: 4px;
}
.cad-workbench-menu-flyout { min-inline-size: min(12.5rem, 100%); }
.cad-workbench-menu-item {
  min-width: 0;
  min-height: 31px;
  text-align: start;
}
.cad-workbench-menu-trigger:is(:hover, [aria-expanded="true"])::part(button),
.cad-workbench-menu-item:is(:hover:not([aria-disabled="true"]), [aria-expanded="true"]) {
  background: var(--cad-module-highlight, var(--cad-ui-highlight));
}
.cad-workbench-menu-item:focus-visible { outline: 2px solid var(--cad-ui-accent); outline-offset: -2px; }
.cad-workbench-menu-icon { display: inline-grid; place-items: center; flex: 0 0 16px; inline-size: 16px; block-size: 16px; }
.cad-workbench-menu-icon svg { inline-size: 16px; block-size: 16px; }
.cad-workbench-menu-item::part(checkmark) { display: none; }
.cad-workbench-menu-icon > .cad-workbench-menu-check { display: none; }
.cad-workbench-menu-item[aria-checked="true"] .cad-workbench-menu-icon > svg:not(.cad-workbench-menu-check) { display: none; }
.cad-workbench-menu-item[aria-checked="true"] .cad-workbench-menu-icon > .cad-workbench-menu-check { display: block; }
.cad-workbench-menu-label { min-width: 0; overflow-wrap: anywhere; }
.cad-workbench-menu-shortcut, .cad-workbench-menu-arrow { margin-inline-start: auto; color: var(--cad-workbench-menu-hint, var(--cad-ui-muted)); font-size: .82em; white-space: nowrap; }
.cad-workbench-menu-arrow { inline-size: 12px; flex: 0 0 12px; text-align: center; }
.cad-workbench-menu-separator { --color: var(--cad-workbench-menu-separator, var(--cad-ui-line)); --spacing: 3px; }
.cad-workbench-lineweight-settings { inline-size: min(18rem, 100%); padding: 12px; gap: 8px; }
.cad-workbench-lineweight-settings h2 { margin: 0; font-size: 1em; line-height: inherit; }
.cad-workbench-lineweight-settings form { display: grid; gap: 8px; }
.cad-workbench-lineweight-settings [role=alert] { position: absolute; clip-path: inset(50%); }
.cad-workbench-lineweight-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.cad-workbench-inspector {
  --cad-module-highlight: var(--cad-workbench-inspector-hover, var(--cad-ui-highlight));
  box-sizing: border-box;
  position: relative;
  grid-area: 3 / var(--cad-inspector-column);
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  pointer-events: auto;
  background: var(--cad-workbench-inspector-background, var(--cad-ui-bg));
  border-inline-start: 1px solid var(--cad-ui-line);
  overflow-wrap: anywhere;
  user-select: text;
}
.cad-workbench-shell[data-inspector-dock-left] .cad-workbench-inspector {
  border-inline-start: 0;
  border-inline-end: 1px solid var(--cad-ui-line);
}
.cad-workbench-shell[data-inspector-floating] .cad-workbench-inspector {
  position: absolute;
  grid-area: auto;
  z-index: 1;
  border: 1px solid var(--cad-ui-line);
  border-radius: var(--wa-border-radius-m);
  box-shadow: var(--wa-shadow-l);
}
.cad-inspector-layout-header {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 2px;
  padding-inline: 4px;
  border-block-end: 1px solid var(--cad-ui-line);
}
.cad-workbench-inspector :is(.cad-inspector-move, .cad-inspector-resize-edge) {
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
.cad-workbench-inspector .cad-inspector-move {
  box-sizing: border-box;
  flex: 1;
  align-content: center;
  padding-inline: 10px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: start;
  font-weight: 600;
  cursor: grab;
}
.cad-workbench-inspector .cad-inspector-move::before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 12px;
  margin-inline-end: 8px;
  vertical-align: -.05em;
  background: radial-gradient(circle, currentColor 1px, transparent 1.25px) 0 0 / 4px 4px;
  opacity: .6;
}
.cad-inspector-resize-edge {
  --cad-inspector-edge-size: 6px;
  position: absolute;
  z-index: 1;
}
.cad-inspector-resize-edge:is([data-edge=left], [data-edge=right]) {
  top: 0;
  bottom: 0;
  width: var(--cad-inspector-edge-size);
  cursor: ew-resize;
}
.cad-inspector-resize-edge:is([data-edge=top], [data-edge=bottom]) {
  left: var(--cad-inspector-edge-size);
  right: var(--cad-inspector-edge-size);
  height: var(--cad-inspector-edge-size);
  cursor: ns-resize;
}
.cad-inspector-resize-edge[data-edge=left] { left: 0; }
.cad-inspector-resize-edge[data-edge=right] { right: 0; }
.cad-inspector-resize-edge[data-edge=top] { top: 0; }
.cad-inspector-resize-edge[data-edge=bottom] { bottom: 0; }
.cad-workbench-inspector .cad-inspector-dock[aria-pressed="true"] { background: var(--cad-module-highlight); }
.cad-workbench-inspector[data-inspector-gesture="move"] .cad-inspector-move { cursor: grabbing; }
.cad-workbench-inspector :is(.cad-inspector-move, .cad-inspector-dock) {
  min-height: 28px;
  margin-block: 2px;
}
.cad-workbench-inspector :is(.cad-inspector-move, .cad-inspector-dock):focus-visible {
  outline: 2px solid var(--cad-ui-accent);
  outline-offset: -2px;
}
.cad-inspector-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 12px;
}
.cad-inspector-search {
  position: relative;
  z-index: 1;
  flex: 0 0 auto;
  margin: 8px 12px 0;
}
.cad-inspector-search > input {
  inline-size: 100%;
  min-block-size: 32px;
  padding-inline: 8px;
  color: inherit;
  font: inherit;
}
.cad-inspector-search-popup {
  position: absolute;
  inset-inline: 0;
  inset-block-start: calc(100% + 3px);
  max-block-size: 12rem;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--cad-workbench-inspector-background, var(--cad-ui-bg));
  border: 1px solid var(--cad-ui-line);
  border-radius: 4px;
  box-shadow: var(--wa-shadow-m);
}
.cad-inspector-search-option, .cad-inspector-search-empty { padding: 5px 8px; }
.cad-inspector-search-option { cursor: pointer; }
.cad-inspector-search-option:is(:hover, [aria-selected="true"]) { background: var(--cad-module-highlight); }
.cad-inspector-search-option small, .cad-inspector-search-empty { color: var(--cad-ui-muted); }
.cad-inspector-search-option small { display: block; }
.cad-inspector-layout-live {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
@media (pointer: coarse) {
  .cad-workbench-inspector :is(.cad-inspector-move, .cad-inspector-dock) { min-height: 40px; }
  .cad-workbench-inspector .cad-inspector-dock { min-width: 40px; }
}
.cad-inspector-tabs {
  --track-color: var(--cad-ui-line);
  --indicator-color: var(--cad-ui-accent);
}
.cad-inspector-tabs::part(nav) { scrollbar-width: thin; }
.cad-inspector-tabs wa-tab::part(tab) { padding: 6px; font-size: 12px; }
.cad-inspector-tabs wa-tab:is(:hover, [active])::part(tab) { background: var(--cad-module-highlight); }
.cad-inspector-tab-panel::part(tab-panel) { padding: 12px 0 0; }
.cad-inspector-tab-panel:not([active]) {
  display: none;
}
.cad-inspector-tab-panel:focus-visible { outline: 2px solid var(--cad-ui-accent); }
.cad-inspector-section-actions { display: flex; justify-content: end; gap: 4px; margin-block-end: 8px; }
.cad-inspector-section-actions button { display: grid; place-items: center; padding: 0; min-inline-size: 28px; min-block-size: 28px; }
.cad-inspector-section-actions svg { inline-size: 16px; block-size: 16px; }
@media (pointer: coarse) {
  .cad-inspector-section-actions button { min-inline-size: 40px; min-block-size: 40px; }
}
.cad-inspector-selection-count { margin: 0 0 .65rem; font-weight: 600; }
.cad-inspector-entity-list { display: grid; gap: .45rem; }
.cad-inspector-entity, .cad-inspector-section { min-inline-size: 0; border: 1px solid var(--cad-ui-line); border-radius: 5px; }
:is(.cad-inspector-entity, .cad-inspector-section) > summary { cursor: pointer; padding: .45rem .55rem; border-radius: 4px; }
:is(.cad-inspector-entity, .cad-inspector-section) > summary:hover { background: var(--cad-module-highlight); }
:is(.cad-inspector-entity, .cad-inspector-section) > summary:focus-visible { outline: 2px solid var(--cad-ui-accent); outline-offset: -2px; }
.cad-inspector-entity-body { padding: .4rem .55rem 0; }
.cad-inspector-section { margin-block-end: .65rem; }
.cad-inspector-section[open] > summary { border-block-end: 1px solid var(--cad-ui-line); }
.cad-inspector-section-body { padding: 0 7px; display: flow-root; }
.cad-workbench-inspector fieldset { min-inline-size: 0; margin: 0 0 .65rem; border: 1px solid var(--cad-ui-line); border-radius: 5px; padding: 7px; }
.cad-workbench-inspector legend, .cad-inspector-hint { color: var(--cad-ui-muted); }
.cad-inspector-field { display: block; margin-block: 6px; }
.cad-mtext-anchor .cad-inspector-hint { margin-block-start: .4rem; }
.cad-mtext-anchor-preview {
  display: block; inline-size: 100%; block-size: 6rem; padding: 12px;
  border: 1px solid var(--cad-ui-line); border-radius: 4px;
  background: var(--cad-workbench-input-background, var(--cad-ui-bg));
  color: var(--cad-ui-muted); box-sizing: border-box;
}
.cad-mtext-anchor-preview:not(:disabled) { cursor: grab; touch-action: none; user-select: none; }
.cad-mtext-anchor-preview[data-dragging] { cursor: grabbing; }
.cad-mtext-anchor-preview:focus-visible { outline: 2px solid var(--cad-ui-accent); outline-offset: 2px; }
.cad-mtext-anchor-track {
  display: block; position: relative; inline-size: 100%; block-size: 100%;
  outline: 1px solid var(--cad-ui-line); pointer-events: none;
  background: linear-gradient(var(--cad-ui-line), var(--cad-ui-line)) center / 1px 100% no-repeat,
    linear-gradient(var(--cad-ui-line), var(--cad-ui-line)) center / 100% 1px no-repeat;
}
.cad-mtext-anchor-dot, .cad-mtext-anchor-marker {
  position: absolute; transform: translate(-50%, -50%); border-radius: 50%;
}
.cad-mtext-anchor-dot { inline-size: 5px; block-size: 5px; background: currentColor; }
.cad-mtext-anchor-marker {
  inline-size: 12px; block-size: 12px; background: var(--cad-ui-accent);
  border: 2px solid var(--cad-workbench-input-background, var(--cad-ui-bg));
}
.cad-mtext-anchor-coordinates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-block-start: .45rem; }
.cad-mtext-anchor-coordinates input { display: block; inline-size: 100%; color: inherit; font: inherit; }
.cad-inspector-dimension-style { display: flex; flex-wrap: wrap; align-items: end; column-gap: .5rem; }
.cad-inspector-dimension-style > .cad-inspector-field { flex: 1 1 8rem; min-inline-size: 0; }
.cad-inspector-dimension-style label { display: block; margin-block-end: .25rem; }
.cad-inspector-dimension-style select { inline-size: 100%; min-block-size: 2rem; color: inherit; font: inherit; }
.cad-inspector-dimension-style > wa-button { margin-block: 6px; }
.cad-workbench-inspector :where(input:not([type="checkbox"]), textarea, select) {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  background: var(--cad-workbench-input-background, var(--cad-ui-bg));
  border: 1px solid var(--cad-ui-line);
  border-radius: 4px;
  padding: 4px;
}
.cad-workbench-inspector button { border-color: var(--cad-ui-line); }
.cad-workbench-error {
  position: absolute;
  z-index: 2;
  bottom: calc(var(--cad-status-height) + 8px);
  left: 8px;
  right: 8px;
  max-width: 36rem;
  --wa-color-danger-border-quiet: var(--cad-workbench-error-border, var(--wa-color-danger-border-normal));
  pointer-events: auto;
  padding: 6px 10px;
}
.cad-workbench-error::part(message) { display: flex; justify-content: space-between; align-items: center; gap: .5rem; overflow-wrap: anywhere; }
.cad-workbench-error {
  background-color: var(--cad-workbench-error-background, var(--wa-color-danger-fill-quiet));
  color: var(--cad-workbench-error-text, var(--cad-ui-fg));
}
`
