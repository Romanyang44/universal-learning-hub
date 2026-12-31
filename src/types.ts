import type { AppState, ModelSettings } from '../packages/core'
import type { Route } from './lib/router'

export interface ViewProps {
  state: AppState
  reload: () => void
  go: (route: Route) => void
  settings: ModelSettings
  setShowModel: (show: boolean) => void
}
