import { motion } from 'framer-motion';
import { Lock, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { PAGES } from '../data/mock';
import { inGame } from '../lib/hub';
import { useHub, activeAccount } from '../store/hub';
import { cx } from './ui';
import { Logo } from './TitleBar';

export function Sidebar() {
  const { state, actions } = useHub();
  const collapsed = state.sidebarCollapsed;
  const account = activeAccount(state);
  const inGameCount = state.accounts.filter(inGame).length;

  return (
    <aside
      className={cx(
        'flex shrink-0 flex-col border-r border-line bg-panel transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
        collapsed ? 'w-[60px]' : 'w-[60px] lg:w-[216px]',
      )}
    >
      <div className="hidden px-4 pt-4 pb-1 text-[10.5px] font-semibold tracking-[0.16em] text-faint uppercase lg:block">
        Pages
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pt-3 pb-2">
        {PAGES.map((page) => {
          const Icon = page.icon;
          const active = state.page === page.key;
          const locked = !!account && page.inGame && !inGame(account);
          return (
            <button
              key={page.key}
              type="button"
              title={page.label}
              onClick={() => actions.go(page.key)}
              className={cx(
                'group relative flex h-9 w-full items-center gap-3 rounded-md px-3 text-[13px] transition-colors duration-300',
                active ? 'bg-accent/10 text-accent-2' : 'text-muted hover:bg-white/[0.04] hover:text-ink',
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute top-1.5 bottom-1.5 left-0 w-[2px] rounded-full bg-accent"
                  transition={{ type: 'spring', stiffness: 420, damping: 40 }}
                />
              )}
              <Icon size={16} className={cx('shrink-0 transition-colors duration-300', active ? 'text-accent-2' : 'group-hover:text-ink')} />
              <span className="hidden flex-1 truncate text-left lg:inline">{page.label}</span>
              {locked && (
                <Lock
                  size={11}
                  className="hidden shrink-0 text-faint lg:block"
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-line p-2">
        {collapsed ? (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={actions.toggleSidebar}
              title="Show sidebar"
              aria-label="Show sidebar"
              className="flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              <PanelLeftOpen size={15} />
            </button>
          </div>
        ) : (
          <div className="hidden lg:block">
            <div className="flex items-center gap-2.5 rounded-md border border-line bg-panel-2 p-2.5">
              <Logo size={26} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-semibold">Profile: Default</div>
                <div className="truncate text-[11px] text-muted">
                  {state.accounts.length} accounts · {inGameCount} in game
                </div>
              </div>
              <button
                type="button"
                onClick={actions.toggleSidebar}
                title="Hide sidebar"
                aria-label="Hide sidebar"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-faint transition-colors hover:bg-white/[0.06] hover:text-ink"
              >
                <PanelLeftClose size={13} />
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
