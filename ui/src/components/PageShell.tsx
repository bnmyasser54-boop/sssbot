import type { ReactNode } from 'react';
import { Lock, LogIn } from 'lucide-react';
import type { Account } from '../types';
import type { PageDef } from '../data/mock';
import { accountLabel, inGame } from '../lib/hub';
import { useHub } from '../store/hub';
import { LOGIN_STEPS } from '../data/mock';
import { cx, Button, Spinner } from './ui';

export function PageShell({
  account,
  page,
  right,
  children,
}: {
  account: Account;
  page: PageDef;
  right?: ReactNode;
  children: ReactNode;
}) {
  const { actions } = useHub();
  const gated = page.inGame && !inGame(account);
  const connecting = account.connection === 'connecting';
  const Icon = page.icon;
  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-5 md:px-7">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-accent-2 uppercase">
            <Icon size={12} />
            {accountLabel(account)}
          </div>
          <h1 className="text-[22px] leading-tight font-bold tracking-tight">{page.label}</h1>
          <p className="mt-1 text-[13px] text-muted">{page.description}</p>
        </div>
        {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
      </div>

      <div className={cx('relative', gated && 'min-h-[380px]')}>
        <div className={cx('transition-opacity duration-500', gated && 'pointer-events-none opacity-20 select-none')}>{children}</div>
        {gated && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <div className="w-full max-w-[400px] rounded-lg border border-line bg-panel/95 p-6 text-center shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-sm">
              {connecting ? (
                <>
                  <Spinner className="mx-auto h-7 w-7 border-accent/30 border-t-accent" />
                  <div className="mt-4 text-[15px] font-semibold">Connecting to {account.server}</div>
                  <div className="mt-1 text-[13px] text-muted">
                    {LOGIN_STEPS[account.loginStep - 1] ?? 'Preparing login'}… ({account.loginStep}/{LOGIN_STEPS.length})
                  </div>
                  <div className="mx-auto mt-4 h-1.5 w-48 overflow-hidden rounded-full bg-bg">
                    <div
                      className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
                      style={{ width: `${(account.loginStep / LOGIN_STEPS.length) * 100}%` }}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-line-2 bg-panel-2 text-muted">
                    <Lock size={18} />
                  </div>
                  <div className="mt-4 text-[15px] font-semibold">{accountLabel(account)} is not in game</div>
                  <p className="mt-1 text-[13px] leading-5 text-muted">
                    Log in on the General page and pick a character to enable {page.label}.
                  </p>
                  <Button variant="primary" icon={<LogIn size={14} />} className="mt-4" onClick={() => actions.go('general')}>
                    Go to General
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
