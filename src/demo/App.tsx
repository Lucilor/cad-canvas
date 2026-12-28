import { useCadDemo } from './useCadDemo'
import { TopBar } from './TopBar'
import { Sidebar } from './Sidebar'
import { Stage } from './Stage'
import { ContextMenu } from './ContextMenu'

export function App() {
  const demo = useCadDemo()
  const { actions } = demo

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden font-sans text-ink max-[920px]:h-auto max-[920px]:min-h-dvh max-[920px]:overflow-visible">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[linear-gradient(rgba(150,184,224,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(150,184,224,0.05)_1px,transparent_1px)] bg-size-[46px_46px] mask-[radial-gradient(ellipse_at_60%_38%,#000_0%,transparent_76%)]"
      />

      <TopBar />

      <main className="relative z-1 mx-auto grid min-h-0 w-full max-w-[1720px] flex-1 grid-cols-[356px_minmax(0,1fr)] gap-5.5 px-6 pt-5 pb-6 max-[1160px]:grid-cols-[326px_minmax(0,1fr)] max-[1160px]:gap-4 max-[1160px]:px-4.5 max-[1160px]:pt-4.5 max-[1160px]:pb-5 max-[920px]:flex max-[920px]:flex-col max-[920px]:gap-5 max-[920px]:px-4.5 max-[920px]:pt-5 max-[920px]:pb-7 max-[560px]:gap-4 max-[560px]:px-3.5 max-[560px]:pt-4.5 max-[560px]:pb-6">
        <Sidebar demo={demo} />
        <Stage
          hostRef={demo.hostRef}
          pill={demo.pill}
          coordinates={demo.coordinates}
          zoomPercent={demo.zoomPercent}
          objectSnapEnabled={demo.objectSnapEnabled}
          orthoEnabled={demo.orthoEnabled}
          selectionMode={demo.selectionMode}
          onToggleObjectSnap={() => actions?.toggleObjectSnap()}
          onToggleOrtho={() => actions?.toggleOrtho()}
          onToggleSelectionMode={() => actions?.toggleSelectionMode()}
          errorMessage={demo.errorMessage}
          onZoomIn={() => actions?.zoomIn()}
          onZoomOut={() => actions?.zoomOut()}
          onFit={() => actions?.fitView()}
        />
      </main>
      {actions ? (
        <ContextMenu
          menu={demo.contextMenu}
          onAction={actions.invokeContextMenuAction}
          onClose={actions.dismissContextMenu}
        />
      ) : null}
    </div>
  )
}
