export const cadWorkbenchStatusStyles = `
.cad-workbench-status {
  --cad-module-highlight: var(--cad-workbench-status-hover, var(--cad-ui-highlight));
  grid-area: 4 / 1 / 5 / 3;
  box-sizing: border-box;
  display: flex;
  align-self: end;
  align-items: center;
  justify-content: safe flex-end;
  gap: 4px;
  min-inline-size: 0;
  min-block-size: var(--cad-workbench-status-height, 34px);
  padding: 3px 6px;
  overflow-x: auto;
  scrollbar-width: thin;
  overscroll-behavior-inline: contain;
  pointer-events: auto;
  color: var(--cad-ui-fg);
  background: var(--cad-workbench-status-background, var(--cad-ui-bg));
  border-block-start: 1px solid var(--cad-ui-line);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.cad-workbench-status > * { flex: none; }
.cad-workbench-status-coordinates,
.cad-workbench-status-size {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-inline: 6px;
  color: var(--cad-ui-muted);
}
.cad-workbench-status-size { border-inline-start: 1px solid var(--cad-ui-line); }
.cad-workbench-status-zoom { display: flex; align-items: center; gap: 4px; }
.cad-workbench-status :is(wa-button, wa-select, wa-slider) {
  box-sizing: border-box;
  min-inline-size: 24px;
  min-block-size: 24px;
  margin-block: 0;
  font: inherit;
}
.cad-workbench-status svg { inline-size: 15px; block-size: 15px; flex: none; }
.cad-workbench-status wa-button:is(:hover, [aria-pressed="true"]):not([aria-disabled="true"])::part(button) {
  background: var(--cad-module-highlight);
}
.cad-workbench-status wa-button[aria-pressed="true"]::part(button) { border-color: var(--cad-ui-accent); }
.cad-workbench-status wa-button[aria-disabled="true"]::part(button) {
  opacity: .5;
  cursor: default;
  background: transparent;
}
.cad-workbench-status wa-select { inline-size: 9em; }
.cad-workbench-status :is(wa-select, wa-slider)::part(label) { position: absolute; clip-path: inset(50%); }
.cad-workbench-status wa-slider {
  inline-size: clamp(58px, 12vw, 124px);
  display: inline-flex;
  align-items: center;
}
.cad-workbench-status wa-slider::part(slider) { inline-size: 100%; }
@media (pointer: coarse) {
  .cad-workbench-status wa-button::part(button),
  .cad-workbench-status wa-select::part(combobox),
  .cad-workbench-status wa-slider {
    min-inline-size: 40px;
    min-block-size: 40px;
  }
}
`
