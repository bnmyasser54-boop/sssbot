import { create } from 'zustand';
import type { Account, LogEntry, ServerMsg } from '@shared/protocol';

const LOG_CAP = 500;

export type ConnState = 'connecting' | 'online' | 'offline';

interface UIState {
  conn: ConnState;
  engineVersion: string;
  demo: boolean;
  accounts: Record<string, Account>;
  order: string[];
  /** 'hub' or an account id */
  active: string;
  logs: Record<string, LogEntry[]>;
  modalOpen: boolean;

  setConn: (c: ConnState) => void;
  hydrate: (msg: Extract<ServerMsg, { type: 'hello.ok' }>) => void;
  upsertAccount: (account: Account) => void;
  removeAccountLocal: (id: string) => void;
  pushLog: (id: string, entry: LogEntry) => void;
  clearLogsLocal: (id: string) => void;
  setActive: (id: string) => void;
  openModal: () => void;
  closeModal: () => void;
}

export const useStore = create<UIState>((set) => ({
  conn: 'connecting',
  engineVersion: '',
  demo: false,
  accounts: {},
  order: [],
  active: 'hub',
  logs: {},
  modalOpen: false,

  setConn: (conn) => set({ conn }),

  hydrate: (msg) => {
    const accounts: Record<string, Account> = {};
    const order: string[] = [];
    for (const a of msg.accounts) {
      accounts[a.id] = a;
      order.push(a.id);
    }
    set({
      accounts,
      order,
      engineVersion: msg.engine,
      demo: msg.demo,
      conn: 'online',
      active: 'hub',
      logs: {},
    });
  },

  upsertAccount: (account) =>
    set((s) => {
      const exists = !!s.accounts[account.id];
      return {
        accounts: { ...s.accounts, [account.id]: account },
        order: exists ? s.order : [...s.order, account.id],
      };
    }),

  removeAccountLocal: (id) =>
    set((s) => {
      const accounts = { ...s.accounts };
      delete accounts[id];
      const logs = { ...s.logs };
      delete logs[id];
      return {
        accounts,
        logs,
        order: s.order.filter((x) => x !== id),
        active: s.active === id ? 'hub' : s.active,
      };
    }),

  pushLog: (id, entry) =>
    set((s) => {
      const list = s.logs[id] ?? [];
      const next = list.length >= LOG_CAP ? [...list.slice(list.length - LOG_CAP + 1), entry] : [...list, entry];
      return { logs: { ...s.logs, [id]: next } };
    }),

  clearLogsLocal: (id) =>
    set((s) => {
      const logs = { ...s.logs };
      delete logs[id];
      return { logs };
    }),

  setActive: (active) => set({ active }),
  openModal: () => set({ modalOpen: true }),
  closeModal: () => set({ modalOpen: false }),
}));
