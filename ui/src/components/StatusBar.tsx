import { cls } from '../lib/format';
import { useStore } from '../state/store';

export function StatusBar() {
  const conn = useStore((s) => s.conn);
  const demo = useStore((s) => s.demo);
  const engineVersion = useStore((s) => s.engineVersion);
  const order = useStore((s) => s.order);
  const accounts = useStore((s) => s.accounts);

  const list = order.map((id) => accounts[id]).filter(Boolean);
  const running = list.filter((a) => a.state !== 'stopped' && a.state !== 'error').length;

  const connLabel =
    conn === 'online' ? 'Engine connected' : conn === 'offline' ? 'Engine offline — retrying…' : 'Connecting to engine…';

  return (
    <footer className="statusbar">
      <span className={cls('status-item', `conn-${conn}`)}>
        <i className={cls('dot', conn === 'online' ? 's-live' : conn === 'offline' ? 's-error' : 's-busy')} />
        {connLabel}
      </span>
      {demo && (
        <span className="chip chip-warn" title="Sessions are simulated until the injection transport lands (Phase 2)">
          DEMO ENGINE
        </span>
      )}
      <span className="status-item">
        {running}/{list.length} running
      </span>
      <span className="status-spacer" />
      {engineVersion && <span className="status-item dim">engine {engineVersion}</span>}
      <span className="status-item dim">Silkroad Hub · Phase 1</span>
    </footer>
  );
}
