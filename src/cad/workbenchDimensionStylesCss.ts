export const cadWorkbenchDimensionStylesCss = `
.cad-dimension-styles {
  --cad-ds-background: var(--cad-ui-bg, var(--wa-color-surface-raised, Canvas));
  --cad-ds-border: var(--cad-ui-line, var(--wa-color-surface-border, GrayText));
  --cad-ds-muted: var(--cad-ui-muted, var(--wa-color-text-quiet, CanvasText));
  --cad-ds-focus: var(--cad-ui-accent, var(--wa-color-focus, Highlight));
  --cad-ds-highlight: var(--cad-ui-highlight, var(--wa-color-neutral-fill-normal, ButtonFace));
  box-sizing: border-box;
  inline-size: min(48rem, calc(100% - 1.5rem));
  max-block-size: calc(100% - 1.5rem);
  padding: clamp(.75rem, 3vw, 1.25rem);
  margin: auto;
  border: 1px solid var(--cad-ds-border);
  border-radius: var(--wa-border-radius-l, .75rem);
  background: var(--cad-ds-background);
  color: var(--cad-ui-fg, var(--wa-color-text-normal, CanvasText));
  font: .875rem/1.4 var(--wa-font-family-body, system-ui, sans-serif);
  overflow: auto;
  overflow-wrap: anywhere;
  box-shadow: var(--wa-shadow-l);
  pointer-events: auto;
}
.cad-dimension-styles:modal { overscroll-behavior: contain; }
.cad-dimension-styles::backdrop {
  background: rgb(0 0 0 / .55);
  overflow: hidden;
  overscroll-behavior: contain;
}
.cad-dimension-styles h1, .cad-dimension-styles h2 { margin: 0; font-weight: 650; }
.cad-dimension-styles h1 { font-size: 1.2rem; }
.cad-dimension-styles h2 { font-size: 1rem; }
.cad-dimension-styles header {
  display: flex;
  gap: .75rem;
  align-items: center;
  justify-content: space-between;
  padding-block-end: .8rem;
  border-block-end: 1px solid var(--cad-ds-border);
}
.cad-dimension-styles-manager {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: clamp(.75rem, 3vw, 1.25rem);
  padding-block: 1rem;
}
.cad-dimension-styles-sidebar, .cad-dimension-styles-editor {
  display: grid;
  align-content: start;
  min-inline-size: 0;
  gap: .65rem;
}
.cad-dimension-styles-editor {
  border-inline-start: 1px solid var(--cad-ds-border);
  padding-inline-start: clamp(.75rem, 3vw, 1.25rem);
}
.cad-dimension-styles-manager--entity {
  grid-template-columns: minmax(0, 1fr);
  gap: .85rem;
}
.cad-dimension-styles-target {
  display: grid;
  gap: .35rem;
  padding-block-end: .8rem;
  border-block-end: 1px solid var(--cad-ds-border);
}
.cad-dimension-styles-target label { max-inline-size: 18rem; }
.cad-dimension-styles-manager--entity .cad-dimension-styles-editor {
  border: 0;
  padding: 0;
}
.cad-dimension-styles [hidden] { display: none; }
.cad-dimension-styles footer {
  display: grid;
  justify-items: start;
  gap: .45rem;
  border-block-start: 1px solid var(--cad-ds-border);
  padding-block-start: .8rem;
}
.cad-dimension-styles label { display: grid; align-content: start; gap: .25rem; min-inline-size: 0; }
.cad-dimension-styles :where(button, input, select) {
  box-sizing: border-box;
  min-block-size: 2rem;
  min-inline-size: 0;
  border: 1px solid var(--cad-ds-border);
  border-radius: var(--wa-border-radius-m, .375rem);
  padding: .3rem .5rem;
  color: inherit;
  font: inherit;
}
.cad-dimension-styles :where(input, select) {
  inline-size: 100%;
  background: var(--cad-workbench-input-background, var(--cad-ds-background));
}
.cad-dimension-styles select[size] { overflow-x: auto; overscroll-behavior: contain; }
.cad-dimension-styles input[readonly] { color: var(--cad-ds-muted); }
.cad-dimension-styles button { background: transparent; cursor: pointer; }
.cad-dimension-styles button:not(:disabled):hover { background: var(--cad-ds-highlight); }
.cad-dimension-styles button:disabled { opacity: .5; cursor: default; }
.cad-dimension-styles :where(button, input, select):focus-visible {
  outline: 2px solid var(--cad-ds-focus);
  outline-offset: 2px;
}
.cad-dimension-styles .cad-dimension-styles-primary {
  color: var(--wa-color-brand-on-loud, HighlightText);
  background: var(--wa-color-brand-fill-loud, Highlight);
  border-color: transparent;
  font-weight: 600;
}
.cad-dimension-styles .cad-dimension-styles-primary:not(:disabled):hover {
  background: var(--wa-color-brand-fill-loud-hover, Highlight);
}
.cad-dimension-styles .cad-dimension-styles-danger, .cad-dimension-styles-error {
  color: var(--cad-workbench-error-text, var(--wa-color-danger-on-quiet, CanvasText));
}
.cad-dimension-styles-actions { display: flex; flex-wrap: wrap; gap: .35rem; }
.cad-dimension-styles fieldset {
  padding: .5rem;
  margin: 0;
  min-inline-size: 0;
  border: 1px solid var(--cad-ds-border);
  border-radius: var(--wa-border-radius-m, .375rem);
}
.cad-dimension-styles-inputs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
  gap: .6rem;
}
.cad-dimension-styles fieldset .cad-dimension-styles-note { margin-block-start: .5rem; }
.cad-dimension-styles :is(figure, p) { margin: 0; }
.cad-dimension-styles :is(figcaption, .cad-dimension-styles-note, .cad-dimension-styles-inherited) { color: var(--cad-ds-muted); }
.cad-dimension-styles-inherited { font-size: .82em; }
.cad-dimension-styles figure {
  padding: .5rem;
  border: 1px solid var(--cad-ds-border);
  border-radius: var(--wa-border-radius-m, .375rem);
}
.cad-dimension-styles svg { inline-size: 100%; block-size: 6.5rem; display: block; }
.cad-dimension-styles-object { opacity: .45; }
.cad-dimension-styles :is([role=status], [role=alert]):empty {
  position: absolute;
  clip-path: inset(50%);
}
@media (max-width: 38rem) {
  .cad-dimension-styles-manager { grid-template-columns: minmax(0, 1fr); }
  .cad-dimension-styles-editor {
    border-inline-start: 0;
    padding-inline-start: 0;
    border-block-start: 1px solid var(--cad-ds-border);
    padding-block-start: .75rem;
  }
}
`
