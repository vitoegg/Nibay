import { render, type ComponentType } from 'preact'
import { useEffect } from 'preact/hooks'
import './styles/base.css'
import './styles/views.css'
import { activeTab, bootApp, bootState, type TabName } from './state/backend'
import './state/connections'
import './state/logs'
import './state/session'
import './state/telemetry'
import { ConnectionsView } from './ui/ConnectionsView'
import { LogsView } from './ui/LogsView'
import { ProvidersView } from './ui/ProvidersView'
import { RoutingView } from './ui/RoutingView'
import { RulesView } from './ui/RulesView'
import { SetupView } from './ui/SetupView'
import { Shell } from './ui/Shell'
import { Toast } from './ui/Toast'

const VIEWS: Record<TabName, ComponentType> = {
  proxies: RoutingView,
  providers: ProvidersView,
  connections: ConnectionsView,
  rules: RulesView,
  logs: LogsView,
}

function App() {
  useEffect(() => {
    void bootApp()
  }, [])

  const boot = bootState.value
  const View = VIEWS[activeTab.value]

  return (
    <>
      {boot.kind === 'setup' ? (
        <SetupView initialError={boot.error} />
      ) : (
        <Shell>
          <View />
        </Shell>
      )}
      <Toast />
    </>
  )
}

render(<App />, document.getElementById('app')!)
