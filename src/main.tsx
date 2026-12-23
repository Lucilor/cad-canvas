import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './demo/App'
import './index.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root root element')

const root = createRoot(rootElement)
root.render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.hot) {
  import.meta.hot.dispose(() => root.unmount())
}
