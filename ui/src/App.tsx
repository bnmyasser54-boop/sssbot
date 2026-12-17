import { AddAccountModal } from './components/AddAccountModal';
import { HubTab } from './components/HubTab';
import { AccountTab } from './components/AccountTab';
import { StatusBar } from './components/StatusBar';
import { TabBar } from './components/TabBar';
import { useStore } from './state/store';

export default function App() {
  const active = useStore((s) => s.active);

  return (
    <div className="app">
      <TabBar />
      <main className="content" key={active}>
        {active === 'hub' ? <HubTab /> : <AccountTab id={active} />}
      </main>
      <StatusBar />
      <AddAccountModal />
    </div>
  );
}
