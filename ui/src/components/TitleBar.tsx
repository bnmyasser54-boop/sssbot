import { motion } from 'framer-motion';
import { ChevronRight, Globe, LayoutGrid, PanelLeftClose, PanelLeftOpen, Plus, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { BOT_VERSION, PAGES } from '../data/mock';
import { accountLabel, accountStatus } from '../lib/hub';
import { activeAccount, useHub } from '../store/hub';
import { cx } from './ui';

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="7" fill="#111113" />
      <path d="M3 25c5-4 10-4 13-1 4 3 9 3 13-1v6H3z" fill="#2f9cf5" opacity=".16" />
      <path d="M4 23c4-2.5 8-2.5 12 0s8 2.5 12 0" fill="none" stroke="#cab38b" strokeWidth="1.4" strokeLinecap="round" opacity=".6" />
      <path d="M16.5 24c-.6-4.5-.2-8 1.6-11.5" fill="none" stroke="#cab38b" strokeWidth="2" strokeLinecap="round" />
      <g fill="none" stroke="#2fb368" strokeWidth="1.7" strokeLinecap="round">
        <path d="M18.2 12.2c-2.6-2.4-5.4-2.6-8.2-.8 2.6.2 4.8 1 6.6 2.6" />
        <path d="M18.2 12.2c-.4-3.4 1-5.8 3.8-7-.6 2.6-1.6 4.6-3.2 6.2" />
        <path d="M18.2 12.2c2.8-1.6 5.6-1.4 8.2.6-2.6.6-5.2.6-7.6-.2" />
        <path d="M18.2 12.2c-1.4-2.6-3.6-3.8-6.6-3.6 2 1.6 3.4 3.4 4.4 5.2" />
      </g>
      <circle cx="16.5" cy="24.5" r="1.4" fill="#2f9cf5" />
    </svg>
  );
}

function Tab({
  active,
  onClick,
  label,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      role="tab"
      aria-selected={active}
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onClick();
      }}
      className={cx(
        'group relative mb-0 flex h-8 max-w-[210px] min-w-[120px] cursor-pointer items-center gap-2 rounded-t-lg border-x border-t px-3 text-[12.5px] transition-colors duration-300 select-none',
        active ? 'border-line bg-panel text-ink' : 'border-transparent text-muted hover:bg-white/[0.04] hover:text-ink',
      )}
    >
      {active && (
        <motion.span
          layoutId="tab-accent"
          className="absolute top-0 right-3 left-3 h-[2px] rounded-full bg-accent"
          transition={{ type: 'spring', stiffness: 380, damping: 38 }}
        />
      )}
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {children}
    </div>
  );
}

function AccountTab({ id }: { id: string }) {
  const { state, actions } = useHub();
  const account = state.accounts.find((a) => a.id === id);
  if (!account) return null;
  const status = accountStatus(account);
  const active = state.activeId === id;
  return (
    <Tab
      active={active}
      onClick={() => actions.openAccount(id)}
      label={accountLabel(account)}
      icon={
        <span className="relative flex h-2.5 w-2.5 items-center justify-center">
          {status.key === 'running' && <span className={cx('absolute h-2.5 w-2.5 rounded-full animate-ring', status.dot)} />}
          <span className={cx('relative h-2 w-2 rounded-full', status.dot)} />
        </span>
      }
    >
      <button
        type="button"
        title={account.bot === 'running' ? 'Stop and close account' : 'Close account tab'}
        aria-label="Close account tab"
        onClick={(e) => {
          e.stopPropagation();
          actions.requestClose(id);
        }}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-faint opacity-60 transition-all duration-300 hover:bg-white/10 hover:text-ink group-hover:opacity-100"
      >
        <X size={12} />
      </button>
    </Tab>
  );
}

export function TitleBar() {
  const { state, actions } = useHub();
  const account = activeAccount(state);
  const page = PAGES.find((p) => p.key === state.page) ?? PAGES[0];
  return (
    <header className="shrink-0 bg-chrome">
      <div className="flex h-11 items-end gap-1 overflow-x-auto px-2 pt-1.5">
        <div className="mr-3 flex h-8 shrink-0 items-center gap-2 px-1.5">
          <Logo />
          <span className="text-[13px] font-extrabold tracking-[0.02em] whitespace-nowrap">
            Oasis <span className="text-sand">Hub</span>
          </span>
        </div>

        <Tab active={state.activeId === 'all'} onClick={actions.showAll} label="All Accounts" icon={<LayoutGrid size={13} />} />
        <div className="mx-1 mb-1.5 h-5 w-px shrink-0 bg-line" />
        {state.accounts.map((a) => (
          <AccountTab key={a.id} id={a.id} />
        ))}
        <button
          type="button"
          onClick={actions.addAccount}
          title="Add account"
          aria-label="Add account"
          className="mb-1 ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-dashed border-line-2 text-muted transition-all duration-300 hover:border-accent/60 hover:bg-accent/10 hover:text-accent-2 active:scale-95"
        >
          <Plus size={14} />
        </button>

        <div className="ml-auto mb-2 flex shrink-0 items-center gap-3 pr-2 text-[11.5px] text-muted">
          <span className="hidden items-center gap-1.5 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-ok shadow-[0_0_8px_rgba(47,179,104,0.8)]" />
            Hub online
          </span>
          <span className="hidden font-mono md:inline">v{BOT_VERSION}</span>
        </div>
      </div>

      <div className="flex h-9 items-center gap-1 border-b border-line bg-panel px-2 text-[12px]">
        <button
          type="button"
          onClick={actions.toggleSidebar}
          title={state.sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
          aria-label={state.sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
          className="hidden h-7 w-7 items-center justify-center rounded-md text-muted transition-colors duration-300 hover:bg-white/[0.06] hover:text-ink lg:flex"
        >
          {state.sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
        <nav className="flex min-w-0 items-center gap-0.5 text-muted">
          <span className="px-1">Oasis Hub</span>
          <ChevronRight size={12} className="text-faint" />
          <span className="truncate px-1 text-ink/80">{account ? accountLabel(account) : 'All Accounts'}</span>
          <ChevronRight size={12} className="text-faint" />
          <span className="px-1 text-accent-2">{page.label}</span>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-4 pl-3 text-muted">
          {account && (
            <span className="hidden items-center gap-1.5 sm:flex">
              <Globe size={12} />
              {account.server} · {account.gateway}
            </span>
          )}
          <span className="hidden text-faint md:inline">Client {account?.client ?? 'Vietnam (vSRO 188)'}</span>
        </div>
      </div>
    </header>
  );
}
