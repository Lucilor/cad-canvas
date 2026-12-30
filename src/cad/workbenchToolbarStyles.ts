export const cadWorkbenchToolbarStyles = `
.cad-workbench-chrome > .cad-workbench-toolbar {
  grid-area: 2 / 1 / 3 / 3;
  align-self: start;
  display: flex;
  min-inline-size: 0;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  scrollbar-width: thin;
  box-sizing: border-box;
  background: var(--cad-workbench-toolbar-background, color-mix(in srgb, var(--cad-ui-bg) 93%, var(--cad-ui-fg)));
  border-block-end: 1px solid var(--cad-ui-line);
  pointer-events: auto;
  user-select: none;
  font-size: 12px;
}
.cad-toolbar-group {
  flex: none;
  display: grid;
  grid-template-rows: 1fr auto;
  min-inline-size: 0;
}
.cad-toolbar-divider { border-inline-start: 1px solid var(--cad-ui-line); }
.cad-toolbar-tools {
  display: grid;
  grid-template-rows: repeat(3, minmax(24px, auto));
  grid-auto-flow: column;
  gap: 0 4px;
  padding: 3px 5px;
}
.cad-toolbar-tools-large {
  display: flex;
  align-items: stretch;
  gap: 1px;
}
.cad-toolbar-caption {
  padding: 1px 6px;
  text-align: center;
  background: var(--cad-ui-bg);
  color: var(--cad-ui-muted);
  border-block-start: 1px solid var(--cad-ui-line);
}
.cad-workbench-toolbar .cad-toolbar-tools > button,
.cad-workbench-toolbar .cad-toolbar-split > button {
  display: flex;
  align-items: center;
  gap: 5px;
  min-inline-size: 24px;
  min-block-size: 24px;
  border-radius: 2px;
  padding: 1px 4px;
  white-space: nowrap;
}
.cad-workbench-toolbar .cad-toolbar-tools-large > button,
.cad-workbench-toolbar .cad-toolbar-split > [data-create-tool] {
  flex-direction: column;
  justify-content: center;
  min-inline-size: 42px;
}
.cad-toolbar-tools svg {
  flex: none;
  inline-size: 17px;
  block-size: 17px;
  color: color-mix(in srgb, var(--cad-ui-accent) 60%, var(--cad-ui-fg));
}
.cad-toolbar-tools-large svg { inline-size: 29px; block-size: 29px; }
.cad-toolbar-tools > button:focus-visible,
.cad-toolbar-split button:focus-visible { outline-offset: -2px; }
.cad-workbench-toolbar .cad-toolbar-tools > button[aria-disabled="true"] {
  color: var(--cad-ui-muted);
  cursor: default;
  background: transparent;
}
.cad-toolbar-tools > button[aria-disabled="true"] svg { opacity: .7; }
.cad-toolbar-tools > button[aria-pressed="true"],
.cad-toolbar-split > button[aria-pressed="true"] {
  background: var(--cad-ui-highlight);
  border-color: var(--cad-ui-accent);
}
.cad-toolbar-split {
  display: flex;
  flex-direction: column;
  align-items: stretch;
}
.cad-workbench-toolbar .cad-toolbar-split > [data-create-tool] {
  flex: 1;
  gap: 2px;
}
.cad-workbench-toolbar .cad-toolbar-split > .cad-toolbar-mode-trigger {
  justify-content: center;
  padding: 0;
  border-block-start-color: var(--cad-ui-line);
}
.cad-toolbar-mode-trigger::after {
  content: '';
  inline-size: 5px;
  block-size: 5px;
  border-inline-end: 1px solid currentColor;
  border-block-end: 1px solid currentColor;
  rotate: 45deg;
}
.cad-toolbar-mode-menu {
  position: fixed;
  inset: auto;
  position-area: block-end span-inline-end;
  position-try-fallbacks: flip-inline, flip-block, flip-block flip-inline;
  box-sizing: border-box;
  inline-size: max-content;
  min-inline-size: min(13rem, calc(100vi - 16px));
  max-inline-size: calc(100vi - 16px);
  max-block-size: min(75dvb, 26rem);
  overflow: auto;
  margin: 0;
  padding: 3px;
  border: 1px solid var(--cad-ui-line);
  border-radius: 4px;
  box-shadow: 0 4px 12px rgb(0 0 0 / 24%);
  background: var(--cad-ui-bg);
  color: var(--cad-ui-fg);
}
.cad-workbench-toolbar .cad-toolbar-mode-menu button {
  display: grid;
  grid-template-columns: 1em 20px 1fr;
  align-items: center;
  gap: 5px;
  min-block-size: 26px;
  inline-size: 100%;
  padding: 2px 7px;
  text-align: start;
}
.cad-toolbar-mode-menu button::before { content: ''; }
.cad-toolbar-mode-menu button[aria-checked="true"]::before { content: '✓' / ''; }
.cad-toolbar-mode-menu button svg { inline-size: 19px; block-size: 19px; }
.cad-toolbar-split [data-mode-guide] { opacity: .65; }
@media (pointer: coarse) {
  .cad-workbench-toolbar .cad-toolbar-tools > button,
  .cad-workbench-toolbar .cad-toolbar-split > button,
  .cad-workbench-toolbar .cad-toolbar-mode-menu button { min-block-size: 36px; }
}
.cad-workbench-shell > [data-cad-creating],
.cad-workbench-shell > [data-cad-creating] :where(canvas),
.cad-workbench-shell > [data-cad-modifying],
.cad-workbench-shell > [data-cad-modifying] :where(canvas) { cursor: crosshair !important; }
.cad-create-preview {
  grid-area: 3 / var(--cad-drawing-column);
  inline-size: 100%;
  block-size: 100%;
  min-inline-size: 0;
  min-block-size: 0;
  pointer-events: none;
  color: var(--cad-ui-accent);
  stroke: currentColor;
  stroke-width: 1.5px;
  fill: none;
}
.cad-create-panel {
  grid-area: 3 / var(--cad-drawing-column);
  align-self: start;
  justify-self: end;
  box-sizing: border-box;
  max-inline-size: min(26rem, calc(100% - 16px));
  margin: 8px;
  padding: 8px 10px;
  border: 1px solid var(--cad-ui-line);
  border-radius: 6px;
  background: var(--cad-ui-bg);
  pointer-events: auto;
  font-size: 12px;
}
.cad-create-panel form, .cad-create-panel label { display: grid; gap: 4px; }
.cad-command-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 6rem), 1fr));
  gap: 6px;
}
.cad-command-fields input { inline-size: 100%; }
.cad-create-panel form, .cad-create-actions { margin-block-start: 4px; }
.cad-create-panel textarea,
.cad-create-panel input {
  box-sizing: border-box;
  min-inline-size: 0;
  max-inline-size: 100%;
  resize: vertical;
  color: var(--cad-ui-fg);
  background: var(--cad-ui-bg);
  border: 1px solid var(--cad-ui-line);
  font-size: max(1rem, 1em);
}
.cad-create-panel button { border-color: var(--cad-ui-line); }
.cad-create-actions { display: flex; justify-content: end; gap: 4px; flex-wrap: wrap; }
`
