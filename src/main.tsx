import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './demo/App'
import './index.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root root element')

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
