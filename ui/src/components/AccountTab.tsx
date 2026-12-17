import { useEffect, useMemo, useRef } from 'react';
import type { Account } from '@shared/protocol';
import { avatarStyle, cls, fmtClock, fmtGold, fmtInt, fmtUptime, xpPct } from '../lib/format';
import { send } from '../lib/ws';
import { useStore } from '../state/store';
import {
  IconBag,
  IconPlay,
  IconPotion,
  IconRefresh,
  IconShield,
  IconSparkle,
  IconStop,
  IconTerminal,
  IconMap,
  IconSword,
} from './icons';
import { stateDotClass, stateLabel } from './TabBar';

const MODULES = [
  { key: 'training', name: 'Training', desc: 'Attack nearby monsters automatically', Icon: IconSword },
  { key: 'pickup', name: 'Pickup', desc: 'Pick up drops by rarity & price', Icon: IconBag },
  { key: 'protection', name: 'Protection', desc: 'Auto potion, runaway on low HP', Icon: IconShield },
  { key: 'buffs', name: 'Buffs', desc: 'Keep class buffs active', Icon: IconSparkle },
  { key: 'potion', name: 'Auto potion', desc: 'HP/MP thresholds & timing', Icon: IconPotion },
  { key: 'town', name: 'Town loop', desc: 'Repair & sell when inventory is full', Icon: IconMap },
];

function LogConsole({ account }: { account: Account }) {
  const logs = useStore((s) => s.logs[account.id] ?? EMPTY);
  const boxRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);

  useEffect(() => {
    const box = boxRef.current;
    if (box && stickRef.current) box.scrollTop = box.scrollHeight;
  }, [logs]);

  const onScroll = () => {
    const box = boxRef.current;
    if (!box) return;
    stickRef.current = box.scrollHeight - box.scrollTop - box.clientHeight < 48;
  };

  return (
    <section className="panel log-panel">
      <header className="panel-head">
        <h3>
          <IconTerminal width={14} height={14} /> Live log
        </h3>
        <button className="btn btn-ghost btn-xs" onClick={() => send({ type: 'logs.clear', id: account.id })}>
          Clear
        </button>
      </header>
      <div className="log" ref={boxRef} onScroll={onScroll}>
        {logs.length === 0 ? (
          <div className="log-empty">No activity yet — press Start to attach the bot engine.</div>
        ) : (
          logs.map((e) => (
            <div key={e.id} className={`log-line l-${e.level}`}>
              <span className="log-t">{fmtClock(e.t)}</span>
              <span className="log-msg">{e.msg}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

const EMPTY: never[] = [];

export function AccountTab({ id }: { id: string }) {
  const account = useStore((s) => s.accounts[id]);
  const setActive = useStore((s) => s.setActive);

  const pct = useMemo(
    () => (account ? xpPct(account.stats.exp, account.stats.expNeeded) : 0),
    [account],
  );

  if (!account) {
    return (
      <div className="page fade-in">
        <div className="empty">
          <div className="empty-icon">🔍</div>
          <h2>Account not found</h2>
          <button className="btn btn-primary" onClick={() => setActive('hub')}>
            Back to Hub
          </button>
        </div>
      </div>
    );
  }

  const busy = account.state !== 'stopped' && account.state !== 'error';
  const s = account.stats;

  return (
    <div className="page fade-in" key={id}>
      <div className="acc-header">
        <div className="avatar lg" style={avatarStyle(account.name)}>
          {account.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="acc-id">
          <h1>{account.name}</h1>
          <span className="muted">
            @{account.username} · {account.server} · <b>{s.charName}</b>
          </span>
        </div>
        <span className={cls('badge lg', stateDotClass(account.state))}>
          <i className={cls('dot', stateDotClass(account.state))} />
          {stateLabel(account.state)}
        </span>
        <div className="toolbar-actions">
          <button
            className="btn btn-ghost"
            disabled={!busy}
            onClick={() => {
              send({ type: 'account.stop', id });
              setTimeout(() => send({ type: 'account.start', id }), 350);
            }}
          >
            <IconRefresh width={13} height={13} /> Restart
          </button>
          <button
            className={cls('btn', busy ? 'btn-danger' : 'btn-primary')}
            onClick={() => send(busy ? { type: 'account.stop', id } : { type: 'account.start', id })}
          >
            {busy ? <IconStop width={12} height={12} /> : <IconPlay width={12} height={12} />}
            {busy ? 'Stop' : 'Start'}
          </button>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat-tile">
          <label>Level</label>
          <b>{s.level}</b>
        </div>
        <div className="stat-tile">
          <label>Experience</label>
          <b>
            {fmtInt(s.exp)} <span className="dim">/ {fmtInt(s.expNeeded)}</span>
          </b>
          <div className="xpbar slim">
            <div className="xpbar-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="stat-tile">
          <label>Gold</label>
          <b className="gold">{fmtGold(s.gold)}</b>
        </div>
        <div className="stat-tile">
          <label>Kills</label>
          <b>{fmtInt(s.kills)}</b>
        </div>
        <div className="stat-tile">
          <label>Uptime</label>
          <b className="mono">{fmtUptime(s.uptimeSec)}</b>
        </div>
        <div className="stat-tile">
          <label>Location</label>
          <b className="sm">{s.location}</b>
        </div>
      </div>

      <div className="acc-columns">
        <section className="panel">
          <header className="panel-head">
            <h3>Bot modules</h3>
            <span className="chip chip-warn">Phase 3 — bot brain</span>
          </header>
          <div className="module-grid">
            {MODULES.map(({ key, name, desc, Icon }) => (
              <div key={key} className="module" title="Arrives in Phase 3">
                <div className="module-icon">
                  <Icon width={16} height={16} />
                </div>
                <div className="module-text">
                  <strong>{name}</strong>
                  <span>{desc}</span>
                </div>
                <label className="switch disabled">
                  <input type="checkbox" disabled />
                  <span className="slider" />
                </label>
              </div>
            ))}
          </div>
        </section>

        <LogConsole account={account} />
      </div>
    </div>
  );
}
