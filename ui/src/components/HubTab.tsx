import type { MouseEvent } from 'react';
import type { Account } from '@shared/protocol';
import { avatarStyle, cls, fmtGold, fmtInt, xpPct } from '../lib/format';
import { send } from '../lib/ws';
import { useStore } from '../state/store';
import { IconPlus, IconServer, IconStop, IconPlay, IconTrash, IconChevron } from './icons';
import { stateDotClass, stateLabel } from './TabBar';

function AccountCard({ account }: { account: Account }) {
  const setActive = useStore((s) => s.setActive);
  const removeAccountLocal = useStore((s) => s.removeAccountLocal);
  const busy = account.state !== 'stopped' && account.state !== 'error';
  const pct = xpPct(account.stats.exp, account.stats.expNeeded);

  const toggle = (e: MouseEvent) => {
    e.stopPropagation();
    send(busy ? { type: 'account.stop', id: account.id } : { type: 'account.start', id: account.id });
  };

  const remove = (e: MouseEvent) => {
    e.stopPropagation();
    if (busy && !window.confirm(`"${account.name}" is running. Stop and remove it?`)) return;
    send({ type: 'account.remove', id: account.id });
    removeAccountLocal(account.id);
  };

  return (
    <article className="card account-card" onClick={() => setActive(account.id)}>
      <header className="card-head">
        <div className="avatar" style={avatarStyle(account.name)}>
          {account.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="card-id">
          <strong>{account.name}</strong>
          <span>@{account.username}</span>
        </div>
        <span className={cls('badge', stateDotClass(account.state))}>
          <i className={cls('dot', stateDotClass(account.state))} />
          {stateLabel(account.state)}
        </span>
      </header>

      <div className="card-server">
        <IconServer width={13} height={13} />
        {account.server}
        <span className="card-loc">· {account.stats.location}</span>
      </div>

      <div className="card-stats">
        <div>
          <label>Level</label>
          <b>{account.stats.level}</b>
        </div>
        <div>
          <label>Gold</label>
          <b className="gold">{fmtGold(account.stats.gold)}</b>
        </div>
        <div>
          <label>Kills</label>
          <b>{fmtInt(account.stats.kills)}</b>
        </div>
      </div>

      <div className="xpbar" title={`${fmtInt(account.stats.exp)} / ${fmtInt(account.stats.expNeeded)} exp`}>
        <div className="xpbar-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="xpbar-label">
        <span>EXP</span>
        <span>{pct.toFixed(1)}%</span>
      </div>

      <footer className="card-actions" onClick={(e) => e.stopPropagation()}>
        <button className={cls('btn', busy ? 'btn-danger' : 'btn-primary')} onClick={toggle}>
          {busy ? <IconStop width={12} height={12} /> : <IconPlay width={12} height={12} />}
          {busy ? 'Stop' : 'Start'}
        </button>
        <button className="btn btn-ghost" onClick={() => setActive(account.id)}>
          Open <IconChevron width={12} height={12} />
        </button>
        <button className="btn btn-icon" onClick={remove} title="Remove account">
          <IconTrash width={14} height={14} />
        </button>
      </footer>
    </article>
  );
}

export function HubTab() {
  const order = useStore((s) => s.order);
  const accounts = useStore((s) => s.accounts);
  const openModal = useStore((s) => s.openModal);

  const list = order.map((id) => accounts[id]).filter(Boolean);
  const running = list.filter((a) => a.state !== 'stopped' && a.state !== 'error').length;

  return (
    <div className="page fade-in">
      <div className="page-toolbar">
        <div className="page-title">
          <h1>Accounts</h1>
          <span className="muted">
            {list.length} total · {running} running
          </span>
        </div>
        <div className="toolbar-actions">
          <button
            className="btn btn-ghost"
            disabled={list.length === 0 || running === list.length}
            onClick={() => send({ type: 'hub.startAll' })}
          >
            <IconPlay width={12} height={12} /> Start all
          </button>
          <button
            className="btn btn-ghost"
            disabled={running === 0}
            onClick={() => send({ type: 'hub.stopAll' })}
          >
            <IconStop width={12} height={12} /> Stop all
          </button>
          <button className="btn btn-primary" onClick={openModal}>
            <IconPlus width={13} height={13} /> Add account
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">🏰</div>
          <h2>No accounts yet</h2>
          <p>Add your first Silkroad account — each one gets its own tab, just like a browser.</p>
          <button className="btn btn-primary" onClick={openModal}>
            <IconPlus width={13} height={13} /> Add account
          </button>
        </div>
      ) : (
        <div className="card-grid">
          {list.map((a) => (
            <AccountCard key={a.id} account={a} />
          ))}
        </div>
      )}
    </div>
  );
}
