import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './demo/App'
import { installCadWebAwesomeTheme } from './webAwesomeTheme'
import './index.css'
import './site/header.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root root element')
installCadWebAwesomeTheme(rootElement)

const root = createRoot(rootElement)
root.render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.hot) {
  import.meta.hot.dispose(() => root.unmount())
}
