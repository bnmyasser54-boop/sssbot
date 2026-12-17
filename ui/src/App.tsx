import { AnimatePresence, motion } from 'framer-motion';
import { HubProvider, activeAccount, useHub } from './store/hub';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { ControlBar } from './components/ControlBar';
import { StatusBar } from './components/StatusBar';
import { ConfirmDialog, Toasts } from './components/Overlays';
import { EngineSync } from './components/EngineSync';
import { AddAccountModal } from './components/AddAccountModal';
import { AllAccountsPage, PAGE_COMPONENTS } from './pages';

function Shell() {
  const { state } = useHub();
  const account = activeAccount(state);
  const Page = account ? PAGE_COMPONENTS[state.page] : AllAccountsPage;

  return (
    <div className="flex h-dvh min-h-[560px] flex-col overflow-hidden bg-bg text-ink">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1 overflow-y-auto">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={account ? `${account.id}-${state.page}` : 'all-accounts'}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              >
                {account ? <Page account={account} /> : <AllAccountsPage />}
              </motion.div>
            </AnimatePresence>
          </div>
          <ControlBar />
        </main>
      </div>
      <StatusBar />
      <Toasts />
      <ConfirmDialog />
      <AddAccountModal />
      <EngineSync />
    </div>
  );
}

export default function App() {
  return (
    <HubProvider>
      <Shell />
    </HubProvider>
  );
}
