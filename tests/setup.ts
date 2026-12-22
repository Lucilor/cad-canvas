import { mock } from 'bun:test'
import { Layouter } from '@leafer/layouter'

// Node tests use @leafer-ui/core, which (unlike the browser build) does not
// depend on DOM canvas globals. Register the alias before any test imports
// the library under test. Bun's module mock is process-wide.
mock.module('leafer-ui', () => import('@leafer-ui/core'))

const { Platform } = await import('leafer-ui')

// Node tests use @leafer-ui/core, which (unlike the browser build) does not
// register a layout engine. Bounds and layout queries need one.
Platform.layout = Layouter.fullLayout
