import { Platform } from 'leafer-ui'
import { Layouter } from '@leafer/layouter'

// Node tests use @leafer-ui/core, which (unlike the browser build) does not
// register a layout engine. Bounds and layout queries need one.
Platform.layout = Layouter.fullLayout
