import type { Account, SessionState } from '@shared/protocol';
import { cls } from '../lib/format';
import { useStore } from '../state/store';
import { send } from '../lib/ws';
import { IconClose, IconHome, IconPlus } from './icons';

export const stateDotClass = (state: SessionState): string => {
  switch (state) {
    case 'ingame':
      return 's-live';
    case 'launching':
    case 'connecting':
    case 'authenticating':
      return 's-busy';
    case 'error':
      return 's-error';
    default:
      return 's-stopped';
  }
};

export const stateLabel = (state: SessionState): string => {
  switch (state) {
    case 'ingame':
      return 'In game';
    case 'launching':
      return 'Launching';
    case 'connecting':
      return 'Connecting';
    case 'authenticating':
      return 'Authenticating';
    case 'error':
      return 'Error';
    default:
      return 'Stopped';
  }
};

export function TabBar() {
  const order = useStore((s) => s.order);
  const accounts = useStore((s) => s.accounts);
  const active = useStore((s) => s.active);
  const setActive = useStore((s) => s.setActive);
  const openModal = useStore((s) => s.openModal);
  const removeAccountLocal = useStore((s) => s.removeAccountLocal);

  const requestRemove = (a: Account) => {
    if (a.state !== 'stopped') {
      const ok = window.confirm(`"${a.name}" is ${stateLabel(a.state).toLowerCase()}. Stop and remove it?`);
      if (!ok) return;
    }
    send({ type: 'account.remove', id: a.id });
    removeAccountLocal(a.id);
  };

  return (
    <div className="tabbar" role="tablist" aria-label="Accounts">
      <button
        role="tab"
        aria-selected={active === 'hub'}
        className={cls('tab', 'tab-hub', active === 'hub' && 'active')}
        onClick={() => setActive('hub')}
      >
        <IconHome width={14} height={14} />
        <span>Hub</span>
      </button>

      {order.map((id) => {
        const a = accounts[id];
        if (!a) return null;
        return (
          <div
            key={id}
            role="tab"
            aria-selected={active === id}
            tabIndex={0}
            className={cls('tab', active === id && 'active')}
            onClick={() => setActive(id)}
            onKeyDown={(e) => e.key === 'Enter' && setActive(id)}
            title={`${a.name} · @${a.username} · ${a.server}`}
          >
            <span className={cls('dot', stateDotClass(a.state))} />
            <span className="tab-label">{a.name}</span>
            <button
              className="tab-x"
              aria-label={`Close ${a.name}`}
              onClick={(e) => {
                e.stopPropagation();
                requestRemove(a);
              }}
            >
              <IconClose width={11} height={11} />
            </button>
          </div>
        );
      })}

      <button className="tab-add" onClick={openModal} title="Add account" aria-label="Add account">
        <IconPlus width={14} height={14} />
      </button>
    </div>
  );
}
