import { useId } from 'react'
import { createPortal } from 'react-dom'
import { CanvasHud, type CanvasHudModules } from './CanvasHud'
import type { CadDemoModel } from './useCadDemo'
import { useDemoText } from './locale'

export function Stage({
  demo,
  modules,
}: {
  demo: CadDemoModel
  modules: CanvasHudModules
}) {
  const hintId = useId()
  const t = useDemoText()
  const drawingHost =
    demo.actions && demo.hostRef.current?.querySelector('[data-cad-canvas]')

  return (
    <section
      className="workbench-stage"
      aria-label={t('CadCanvas 交互演示', 'Interactive CadCanvas demo')}
    >
      <div
        ref={demo.hostRef}
        role="group"
        tabIndex={0}
        aria-label={t('CAD 交互图纸', 'Interactive CAD drawing')}
        aria-describedby={modules.hints ? hintId : undefined}
        className="absolute inset-0 focus-visible:z-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600"
      />
      {demo.errorMessage === null ? (
        drawingHost &&
        createPortal(
          <CanvasHud demo={demo} modules={modules} hintId={hintId} />,
          drawingHost,
        )
      ) : (
        <div
          role="alert"
          className="absolute inset-0 z-5 grid place-content-center gap-2 bg-[#f7f9fb] p-6 text-center text-red-800"
        >
          <strong className="text-lg">
            {t('无法初始化 CadCanvas', 'Could not initialize CadCanvas')}
          </strong>
          <span className="text-sm">{demo.errorMessage}</span>
        </div>
      )}
    </section>
  )
}
