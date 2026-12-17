import { activeAccount, useHub } from '../store/hub';
import { BOT_VERSION } from '../data/mock';
import { accountStatus, inGame } from '../lib/hub';
import { cx } from './ui';

export function StatusBar() {
  const { state } = useHub();
  const account = activeAccount(state);
  const status = account ? accountStatus(account) : null;
  const inGameCount = state.accounts.filter(inGame).length;
  const running = state.accounts.filter((a) => a.bot === 'running').length;

  const text = account
    ? account.connection === 'offline'
      ? `Not in game - ${accountLabel(account)} is offline`
      : account.activity
    : `Hub ready - ${state.accounts.length} accounts, ${inGameCount} in game, ${running} bot${running === 1 ? '' : 's'} running`;

  return (
    <footer className="flex h-7 shrink-0 items-center gap-3 border-t border-line bg-chrome px-3 text-[12px] text-muted">
      <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', status ? status.dot : 'bg-ok', running > 0 && 'animate-pulse-soft')} />
      <span className="min-w-0 truncate">{text}</span>
      <div className="ml-auto flex shrink-0 items-center gap-4">
        <span className="hidden sm:inline">Profile: Default</span>
        <span className="hidden md:inline">Client: Vietnam (vSRO 188)</span>
        <span className="font-mono text-faint">Bot core v{BOT_VERSION}</span>
      </div>
    </footer>
  );
}

function accountLabel(account: NonNullable<ReturnType<typeof activeAccount>>) {
  return account.username || 'New account';
}
