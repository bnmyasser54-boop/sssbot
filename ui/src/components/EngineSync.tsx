import { useEffect } from 'react';
import type { ServerMsg } from '@shared/protocol';
import { fromEngineAccount, mapLogLevel } from '../lib/engine';
import { connectEngine, onEngineMessage } from '../lib/ws';
import { useHub } from '../store/hub';

/**
 * Subscribes the UI to the engine's WebSocket and translates every engine
 * message into hub actions. Mounted once inside the provider shell.
 */
export function EngineSync() {
  const { actions } = useHub();

  useEffect(() => {
    const off = onEngineMessage((m: ServerMsg) => {
      switch (m.type) {
        case 'hello.ok':
          actions.hydrate(m.accounts.map(fromEngineAccount));
          if (m.config) actions.syncConfig(m.config);
          break;
        case 'account.added':
          actions.importAccount(fromEngineAccount(m.account));
          break;
        case 'account.updated':
          actions.syncEngine(m.account);
          break;
        case 'account.removed':
          actions.closeAccount(m.id);
          break;
        case 'account.log':
          actions.engineLog(m.id, mapLogLevel(m.entry.level), m.entry.msg);
          break;
        case 'config':
          actions.syncConfig(m.config);
          break;
        case 'error':
          actions.toast(m.message, 'warning');
          break;
      }
    });
    connectEngine();
    return off;
  }, [actions]);

  return null;
}
