export const cadWorkbenchStyles = `
.cad-workbench-shell {
  --cad-menu-height: 0px;
  --cad-status-height: 0px;
  --cad-inspector-width: 0px;
  --cad-ui-bg: light-dark(#fff, #22272f);
  --cad-ui-line: light-dark(#8593a3, #414a59);
  --cad-ui-fg: light-dark(#1e293b, #eef2f8);
  --cad-ui-muted: light-dark(#475569, #b6c2d3);
  --cad-ui-highlight: light-dark(#dce8f4, #344254);
  --cad-ui-accent: light-dark(#0369a1, #7dd3fc);
  position: relative;
  width: 100%;
  height: 100%;
  display: grid;
  grid-template: var(--cad-menu-height) minmax(0, 1fr) var(--cad-status-height) / minmax(0, 1fr) var(--cad-inspector-width);
  isolation: isolate;
}
.cad-workbench-shell[data-menu-visible] { --cad-menu-height: var(--cad-measured-menu-height, var(--cad-workbench-menu-height, 36px)); }
.cad-workbench-shell[data-status-bar-visible] { --cad-status-height: var(--cad-measured-status-height, var(--cad-workbench-status-height, 34px)); }
.cad-workbench-shell[data-inspector-visible] { --cad-inspector-width: var(--cad-workbench-inspector-width, min(48%, 300px)); }
.cad-workbench-shell > [data-cad-canvas] { grid-area: 2 / 1; min-width: 0; min-height: 0; }
.cad-workbench-shell > .cad-workbench-overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}
.cad-workbench-overlay > .leafer-overlay-view { position: absolute; inset: 0; }
.cad-workbench-chrome {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  display: grid;
  grid-template: var(--cad-menu-height) minmax(0, 1fr) var(--cad-status-height) / minmax(0, 1fr) var(--cad-inspector-width);
  color: var(--cad-ui-fg);
  color-scheme: dark;
  font: 14px/1.4 system-ui, sans-serif;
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
  z-index: 1;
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
  border-bottom: 1px solid var(--cad-workbench-menubar-border, light-dark(#8593a3, #333b43));
  pointer-events: auto;
  touch-action: manipulation;
}
.cad-workbench-chrome .cad-workbench-menu-trigger {
  min-height: 30px;
  padding: 4px 12px;
  border-radius: 5px;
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
  border: 1px solid var(--cad-workbench-menu-border, light-dark(#8593a3, #171b20));
  border-radius: 8px;
  box-shadow: 0 5px 12px #0005, 0 12px 24px #0003;
  padding: 4px;
}
.cad-workbench-menu-flyout { min-inline-size: min(12.5rem, 100%); }
.cad-workbench-chrome .cad-workbench-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 31px;
  padding: 4px 8px;
  text-align: start;
}
.cad-workbench-chrome :is(.cad-workbench-menu-trigger, .cad-workbench-menu-item):is(:hover:not(:disabled, [aria-disabled="true"]), [aria-expanded="true"]) {
  background: var(--cad-module-highlight, var(--cad-ui-highlight));
}
.cad-workbench-chrome .cad-workbench-menu-item[aria-disabled="true"] { opacity: .5; cursor: default; }
.cad-workbench-chrome .cad-workbench-menu-item[aria-disabled="true"]:hover { background: transparent; }
.cad-workbench-chrome .cad-workbench-menu-item:focus-visible { outline-offset: -2px; }
.cad-workbench-menu-icon { display: inline-grid; place-items: center; flex: 0 0 16px; inline-size: 16px; block-size: 16px; }
.cad-workbench-menu-icon svg { inline-size: 16px; block-size: 16px; }
.cad-workbench-menu-label { min-width: 0; overflow-wrap: anywhere; }
.cad-workbench-menu-shortcut, .cad-workbench-menu-arrow { margin-inline-start: auto; color: var(--cad-workbench-menu-hint, light-dark(#475569, #c9cfd6)); font-size: .82em; white-space: nowrap; }
.cad-workbench-menu-arrow { inline-size: 12px; flex: 0 0 12px; text-align: center; }
.cad-workbench-menu-separator { height: 0; margin: 3px -4px; border: 0; border-top: 1px solid var(--cad-workbench-menu-separator, light-dark(#8593a3, #454b52)); }
.cad-workbench-lineweight-settings { inline-size: min(18rem, 100%); padding: 12px; gap: 8px; }
.cad-workbench-lineweight-settings h2 { margin: 0; font-size: 1em; line-height: inherit; }
.cad-workbench-lineweight-settings form, .cad-workbench-lineweight-settings label { display: grid; gap: 4px; overflow-wrap: anywhere; }
.cad-workbench-lineweight-settings form { gap: 8px; }
.cad-workbench-lineweight-settings label.cad-workbench-lineweight-toggle { display: flex; align-items: center; }
.cad-workbench-lineweight-settings input[type=number] {
  box-sizing: border-box;
  min-width: 0;
  width: 100%;
  border: 1px solid var(--cad-ui-line);
  border-radius: 4px;
  background: var(--cad-workbench-input-background, light-dark(#f8fafc, #161b23));
  padding: 4px 6px;
}
.cad-workbench-lineweight-settings [aria-invalid=true] { border-color: var(--cad-workbench-error-border, light-dark(#a63342, #e98989)); }
.cad-workbench-lineweight-settings [role=alert] { color: var(--cad-workbench-error-text, light-dark(#671923, #eef2f8)); margin: 0; }
.cad-workbench-lineweight-settings [role=alert]:empty { display: none; }
.cad-workbench-lineweight-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.cad-workbench-chrome .cad-workbench-lineweight-actions button { border-color: var(--cad-ui-line); }
.cad-workbench-chrome .cad-workbench-lineweight-actions button[type=submit] { color: var(--cad-ui-accent); }
.cad-workbench-inspector {
  --cad-module-highlight: var(--cad-workbench-inspector-hover, var(--cad-ui-highlight));
  grid-area: 2 / 2;
  min-width: 0;
  overflow: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  pointer-events: auto;
  background: var(--cad-workbench-inspector-background, var(--cad-ui-bg));
  border-inline-start: 1px solid var(--cad-ui-line);
  padding: 12px;
  overflow-wrap: anywhere;
  user-select: text;
}
.cad-inspector-tabs {
  display: flex;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: thin;
  border-block-end: 1px solid var(--cad-ui-line);
  margin-block-end: 12px;
}
.cad-workbench-inspector .cad-inspector-tabs button {
  position: relative;
  flex: 1 0 auto;
  padding: 6px;
  border-color: transparent;
  font-size: 12px;
  white-space: nowrap;
}
.cad-inspector-tabs button:focus-visible { outline-offset: -2px; }
.cad-inspector-tabs button[aria-selected="true"] { background: var(--cad-module-highlight); }
.cad-inspector-tabs button[aria-selected="true"]::after {
  content: "";
  position: absolute;
  inset: auto 3px 0;
  border-block-end: 2px solid var(--cad-ui-accent);
}
.cad-inspector-tab-panel:focus-visible { outline: 2px solid var(--cad-ui-accent); }
.cad-workbench-inspector fieldset { min-inline-size: 0; margin: 0 0 .65rem; border: 1px solid var(--cad-ui-line); border-radius: 5px; padding: 7px; }
.cad-workbench-inspector legend, .cad-inspector-hint { color: var(--cad-ui-muted); }
.cad-inspector-field { display: grid; gap: 3px; margin-block: 4px; }
.cad-inspector-check { display: flex; align-items: center; gap: .35rem; }
.cad-workbench-inspector :where(input:not([type="checkbox"]), textarea, select) {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  background: var(--cad-workbench-input-background, light-dark(#f8fafc, #161b23));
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
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: .5rem;
  padding: 6px 10px;
  border: 1px solid var(--cad-workbench-error-border, light-dark(#a63342, #e98989));
  border-radius: 6px;
  background: var(--cad-workbench-error-background, light-dark(#fff0f0, #4f242c));
  color: var(--cad-workbench-error-text, light-dark(#671923, #eef2f8));
  pointer-events: auto;
}
`
