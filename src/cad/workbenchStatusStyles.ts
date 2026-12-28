export const cadWorkbenchStatusStyles = `
.cad-workbench-status {
  --cad-module-highlight: var(--cad-workbench-status-hover, var(--cad-ui-highlight));
  grid-area: 3 / 1 / 4 / 3;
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
  color: var(--cad-ui-fg, #eef2f8);
  background: var(--cad-workbench-status-background, var(--cad-ui-bg));
  border-block-start: 1px solid var(--cad-ui-line, #414a59);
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
  color: var(--cad-ui-muted, #b6c2d3);
}
.cad-workbench-status-size { border-inline-start: 1px solid var(--cad-ui-line, #414a59); }
.cad-workbench-status-zoom { display: flex; align-items: center; gap: 4px; }
.cad-workbench-status :is(button, select, input[type="range"]) {
  box-sizing: border-box;
  min-inline-size: 24px;
  min-block-size: 24px;
  margin-block: 0;
  font: inherit;
}
.cad-workbench-chrome .cad-workbench-status button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 5px;
}
.cad-workbench-status svg { inline-size: 15px; block-size: 15px; flex: none; }
.cad-workbench-chrome .cad-workbench-status [aria-pressed="true"] {
  border-color: var(--cad-ui-accent, #7dd3fc);
  background: var(--cad-module-highlight);
}
.cad-workbench-chrome .cad-workbench-status button[aria-disabled="true"] {
  opacity: .5;
  cursor: default;
  background: transparent;
}
.cad-workbench-status select {
  padding-inline: 5px;
  color: inherit;
  background: var(--cad-workbench-status-background, var(--cad-ui-bg));
  border: 1px solid var(--cad-ui-line, #414a59);
  border-radius: 4px;
}
.cad-workbench-status input[type="range"] {
  inline-size: clamp(58px, 12vw, 124px);
  accent-color: var(--cad-ui-accent, #7dd3fc);
}
.cad-workbench-chrome .cad-workbench-status :is(button, select, input):focus-visible { outline-offset: -2px; }
@media (pointer: coarse) {
  .cad-workbench-status :is(button, select, input[type="range"]) {
    min-inline-size: 40px;
    min-block-size: 40px;
  }
}
`
