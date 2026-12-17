import { useEffect, useState } from 'react';
import { Check, Crosshair, Play, Square } from 'lucide-react';
import type { Account } from '../types';
import { accountLabel, accountStatus, getCharacter, inGame } from '../lib/hub';
import { activeAccount, useHub } from '../store/hub';
import { fmtDuration } from '../lib/format';
import { Bar, Button, Portrait, cx } from './ui';

function AccountStatus({ account }: { account: Account }) {
  const status = accountStatus(account);
  const character = getCharacter(account);
  const running = account.bot === 'running';
  const busy = account.bot === 'starting' || account.bot === 'stopping' || account.connection === 'connecting';
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Portrait
        src={character?.portrait ? `/portraits/${character.portrait}.png` : null}
        size={40}
        className="rounded-md"
        ring={running ? 'ring-2 ring-ok/40' : status.key === 'online' ? 'ring-2 ring-accent/30' : undefined}
      />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className={cx('h-2 w-2 shrink-0 rounded-full', status.dot, running && 'animate-pulse-soft')} />
          <span className="truncate text-[14px] font-bold">{accountLabel(account)}</span>
          <span className="hidden text-[12px] text-muted sm:inline">· {account.server}</span>
        </div>
        <div className="truncate text-[12.5px] text-muted">
          <span className={status.text}>{status.label}</span>
          <span className="mx-1.5 text-faint">·</span>
          <span className={busy ? 'animate-pulse-soft' : ''}>{account.activity}</span>
        </div>
      </div>
    </div>
  );
}

function AreaChip({ account }: { account: Account }) {
  return (
    <div className="hidden items-center gap-2 rounded-md border border-line bg-panel-2 px-2.5 py-1.5 text-[12px] text-muted xl:flex">
      <Crosshair size={13} className="text-sand" />
      <span className="font-medium text-ink/80">{account.training.region}</span>
      <span className="font-mono tabular-nums">
        X {account.training.x} · Y {account.training.y} · R {account.training.radius}
      </span>
    </div>
  );
}

export function ControlBar() {
  const { state, actions } = useHub();
  const account = activeAccount(state);
  const [applied, setApplied] = useState(false);
  const [areaBusy, setAreaBusy] = useState(false);

  useEffect(() => {
    if (!applied) return;
    const t = window.setTimeout(() => setApplied(false), 1400);
    return () => window.clearTimeout(t);
  }, [applied]);
  useEffect(() => {
    if (!areaBusy) return;
    const t = window.setTimeout(() => setAreaBusy(false), 1200);
    return () => window.clearTimeout(t);
  }, [areaBusy]);

  if (!account) {
    const inGameCount = state.accounts.filter(inGame).length;
    const running = state.accounts.filter((a) => a.bot === 'running' || a.bot === 'starting').length;
    const pending = state.accounts.filter((a) => a.bot === 'stopped' && a.connection !== 'connecting').length;
    return (
      <div className="flex min-h-[66px] shrink-0 flex-wrap items-center gap-3 border-t border-line bg-panel px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="h-2 w-2 shrink-0 rounded-full bg-ok shadow-[0_0_8px_rgba(47,179,104,0.8)]" />
          <div className="min-w-0">
            <div className="text-[14px] font-bold">All Accounts</div>
            <div className="truncate text-[12.5px] text-muted">
              {state.accounts.length} accounts · {inGameCount} in game · {running} running
            </div>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button variant="primary" icon={<Play size={14} />} disabled={pending === 0} onClick={actions.startAll}>
            Start all
          </Button>
          <Button
            variant={running ? 'danger' : 'default'}
            icon={<Square size={12} />}
            disabled={running === 0}
            onClick={actions.stopAll}
          >
            Stop all
          </Button>
          <Button variant="sand" icon={<Check size={14} />} onClick={actions.applyAll}>
            Set all
          </Button>
        </div>
      </div>
    );
  }

  const character = getCharacter(account);
  const ready = inGame(account);
  const running = account.bot === 'running';
  const canStop = running || account.bot === 'starting';
  const busy = account.bot !== 'stopped' || account.connection === 'connecting';

  return (
    <div className="flex min-h-[66px] shrink-0 flex-wrap items-center gap-3 border-t border-line bg-panel px-4 py-2.5">
      <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
        <AccountStatus account={account} />
        {character && (
          <Bar
            value={character.hp}
            max={100}
            color="bg-ok"
            label={`HP ${Math.round(character.hp)}% · MP ${Math.round(character.mp)}% · bot ${account.bot === 'running' ? fmtDuration(account.stats.seconds) : account.bot}`}
            className="h-[14px] text-[10px]"
          />
        )}
      </div>
      <AreaChip account={account} />
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          icon={<Play size={14} />}
          loading={account.bot === 'starting'}
          disabled={!ready || account.bot !== 'stopped'}
          title={!ready ? 'Log in on the General page to start the bot' : 'Start the bot for this account'}
          onClick={() => actions.startBot(account.id)}
        >
          {account.bot === 'starting' ? 'Starting…' : 'Start'}
        </Button>
        <Button
          variant={canStop ? 'danger' : 'default'}
          icon={<Square size={12} />}
          loading={account.bot === 'stopping'}
          disabled={!canStop}
          title="Stop the bot for this account"
          onClick={() => actions.stopBot(account.id)}
        >
          {account.bot === 'stopping' ? 'Stopping…' : 'Stop'}
        </Button>
        <Button
          variant="sand"
          icon={<Check size={14} />}
          disabled={busy}
          title="Apply the current settings to this account's profile"
          onClick={() => {
            actions.applySettings(account.id);
            setApplied(true);
          }}
        >
          {applied ? 'Applied' : 'Set'}
        </Button>
        <Button
          variant="violet"
          icon={<Crosshair size={14} />}
          loading={areaBusy}
          disabled={!ready || account.bot !== 'stopped' || areaBusy}
          title={!ready ? 'Log in on the General page to set an area' : 'Set the training area to the current position and start'}
          onClick={() => {
            setAreaBusy(true);
            actions.setAreaAndStart(account.id);
          }}
        >
          Set Area + Start
        </Button>
      </div>
    </div>
  );
}
