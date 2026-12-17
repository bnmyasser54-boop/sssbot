import { createContext, useCallback, useContext, useMemo, useReducer, useRef, type ReactNode } from 'react';
import type {
  Account,
  BotState,
  ChatChannel,
  Character,
  ChatMessage,
  GeneralConfig,
  HubState,
  ItemsConfig,
  LogLevel,
  PageKey,
  PartyMember,
  ProtectionConfig,
  SkillsConfig,
  Toast,
  TrainingConfig,
  LogEntry,
} from '../types';
import { createInitialAccounts, LOGIN_STEPS, starterInventory } from '../data/mock';
import { send } from '../lib/ws';
import { deriveStats, enterWorldPatch, mapConnection } from '../lib/engine';
import type { Account as EngineAccount, EngineConfig } from '@shared/protocol';
import { accountLabel, currentPosition, inGame } from '../lib/hub';
import { nowTime, uid } from '../lib/format';

export type Action =
  | { type: 'SET_ACTIVE'; id: string | 'all' }
  | { type: 'SET_PAGE'; page: PageKey }
  | { type: 'TOGGLE_SIDEBAR' }
  | { type: 'HYDRATE'; accounts: Account[] }
  | { type: 'OPEN_ADD' }
  | { type: 'CLOSE_ADD' }
  | { type: 'SET_CONFIG'; config: EngineConfig }
  | { type: 'ADD_ACCOUNT'; account: Account }
  | { type: 'CLOSE_ACCOUNT'; id: string }
  | { type: 'CONFIRM_CLOSE'; accountId: string | null }
  | { type: 'PATCH'; id: string; patch: Partial<Account> }
  | { type: 'UPDATE_GENERAL'; id: string; patch: Partial<GeneralConfig> }
  | { type: 'UPDATE_TRAINING'; id: string; patch: Partial<TrainingConfig> }
  | { type: 'UPDATE_PROTECTION'; id: string; patch: Partial<ProtectionConfig> }
  | { type: 'UPDATE_SKILLS'; id: string; patch: Partial<SkillsConfig> }
  | { type: 'UPDATE_ITEMS'; id: string; patch: Partial<ItemsConfig> }
  | { type: 'LOGIN_START'; id: string }
  | { type: 'LOGIN_STEP'; id: string; step: number }
  | { type: 'LOGIN_DONE'; id: string; characters: Character[]; activeCharacterId: string | null; logs: LogEntry[] }
  | { type: 'SELECT_CHARACTER'; id: string; characterId: string; logs: LogEntry[] }
  | { type: 'LOGOUT'; id: string; logs: LogEntry[] }
  | { type: 'BOT'; id: string; bot: BotState; activity: string; logs: LogEntry[] }
  | { type: 'ADD_LOG'; id: string; level: LogLevel; text: string }
  | { type: 'CLEAR_LOG'; id: string }
  | { type: 'ADD_CHAT'; id: string; message: Omit<ChatMessage, 'id' | 'time'> }
  | { type: 'RESET_STATS'; id: string }
  | { type: 'REMOVE_ITEM'; id: string; itemId: string }
  | { type: 'SET_PARTY'; id: string; party: PartyMember[] }
  | { type: 'TOAST'; toast: Toast }
  | { type: 'DISMISS_TOAST'; id: string };

function initState(): HubState {
  return {
    accounts: createInitialAccounts(),
    activeId: 'all',
    page: 'general',
    sidebarCollapsed: false,
    toasts: [],
    confirm: null,
    addOpen: false,
    config: null,
  };
}

function patchAccount(state: HubState, id: string, fn: (a: Account) => Account): HubState {
  let changed = false;
  const accounts = state.accounts.map((a) => {
    if (a.id !== id) return a;
    changed = true;
    return fn(a);
  });
  return changed ? { ...state, accounts } : state;
}

function appendLogs(logs: LogEntry[], extra: LogEntry[], limit = 250): LogEntry[] {
  return extra.length ? [...logs, ...extra].slice(-limit) : logs;
}

function reducer(state: HubState, action: Action): HubState {
  switch (action.type) {
    case 'SET_ACTIVE':
      return { ...state, activeId: action.id };
    case 'SET_PAGE':
      return { ...state, page: action.page };
    case 'TOGGLE_SIDEBAR':
      return { ...state, sidebarCollapsed: !state.sidebarCollapsed };
    case 'HYDRATE': {
      // Engine is the source of truth: the account list is replaced wholesale.
      const ids = new Set(action.accounts.map((a) => a.id));
      const activeId = state.activeId === 'all' || ids.has(state.activeId) ? state.activeId : 'all';
      return { ...state, accounts: action.accounts, activeId, confirm: null };
    }
    case 'OPEN_ADD':
      return { ...state, addOpen: true };
    case 'CLOSE_ADD':
      return { ...state, addOpen: false };
    case 'SET_CONFIG':
      return { ...state, config: action.config };
    case 'ADD_ACCOUNT': {
      const exists = state.accounts.some((a) => a.id === action.account.id);
      if (exists) {
        return {
          ...state,
          accounts: state.accounts.map((a) => (a.id === action.account.id ? action.account : a)),
          addOpen: false,
        };
      }
      return {
        ...state,
        accounts: [...state.accounts, action.account],
        activeId: action.account.id,
        page: 'general',
        confirm: null,
        addOpen: false,
      };
    }
    case 'CLOSE_ACCOUNT': {
      const accounts = state.accounts.filter((a) => a.id !== action.id);
      return { ...state, accounts, activeId: state.activeId === action.id ? 'all' : state.activeId, confirm: null };
    }
    case 'CONFIRM_CLOSE':
      return { ...state, confirm: action.accountId ? { kind: 'close', accountId: action.accountId } : null };
    case 'PATCH':
      return patchAccount(state, action.id, (a) => ({ ...a, ...action.patch }));
    case 'UPDATE_GENERAL':
      return patchAccount(state, action.id, (a) => ({ ...a, general: { ...a.general, ...action.patch } }));
    case 'UPDATE_TRAINING':
      return patchAccount(state, action.id, (a) => ({ ...a, training: { ...a.training, ...action.patch } }));
    case 'UPDATE_PROTECTION':
      return patchAccount(state, action.id, (a) => ({ ...a, protection: { ...a.protection, ...action.patch } }));
    case 'UPDATE_SKILLS':
      return patchAccount(state, action.id, (a) => ({ ...a, skills: { ...a.skills, ...action.patch } }));
    case 'UPDATE_ITEMS':
      return patchAccount(state, action.id, (a) => ({ ...a, items: { ...a.items, ...action.patch } }));
    case 'LOGIN_START':
      return patchAccount(state, action.id, (a) => ({
        ...a,
        connection: 'connecting',
        loginStep: 0,
        bot: 'stopped',
        activeCharacterId: null,
        activity: 'Connecting...',
      }));
    case 'LOGIN_STEP':
      return patchAccount(state, action.id, (a) => ({ ...a, loginStep: action.step, activity: `${LOGIN_STEPS[action.step - 1] ?? 'Connecting...'}...` }));
    case 'LOGIN_DONE': {
      return patchAccount(state, action.id, (a) => {
        const selected = action.characters.find((c) => c.id === action.activeCharacterId) ?? null;
        const magical = selected ? selected.weapon === 'spear' || selected.weapon === 'sword' || selected.weapon === 'staff' : false;
        return {
          ...a,
          connection: 'online',
          loginStep: LOGIN_STEPS.length,
          characters: action.characters,
          activeCharacterId: action.activeCharacterId,
          activity: selected ? `Idle in ${a.training.region}` : 'Character selection',
          logs: appendLogs(a.logs, action.logs),
          inventory: a.inventory.length ? a.inventory : starterInventory(),
          gold: a.gold || 125000,
          sp: selected ? selected.level * 142 : a.sp,
          str: selected ? Math.round(selected.level * (magical ? 1.2 : 6.4)) : a.str,
          int: selected ? Math.round(selected.level * (magical ? 6.4 : 1.2)) : a.int,
        };
      });
    }
    case 'SELECT_CHARACTER':
      return patchAccount(state, action.id, (a) => {
        const char = a.characters.find((c) => c.id === action.characterId);
        if (!char) return a;
        const magical = char.weapon === 'spear' || char.weapon === 'sword' || char.weapon === 'staff';
        return {
          ...a,
          activeCharacterId: char.id,
          activity: 'Entering world...',
          logs: appendLogs(a.logs, action.logs),
          sp: char.level * 142,
          str: Math.round(char.level * (magical ? 1.2 : 6.4)),
          int: Math.round(char.level * (magical ? 6.4 : 1.2)),
        };
      });
    case 'LOGOUT':
      return patchAccount(state, action.id, (a) => ({
        ...a,
        connection: 'offline',
        loginStep: 0,
        bot: 'stopped',
        activeCharacterId: null,
        activity: 'Offline',
        logs: appendLogs(a.logs, action.logs),
      }));
    case 'BOT':
      return patchAccount(state, action.id, (a) => ({ ...a, bot: action.bot, activity: action.activity, logs: appendLogs(a.logs, action.logs) }));
    case 'ADD_LOG':
      return patchAccount(state, action.id, (a) => ({
        ...a,
        logs: appendLogs(a.logs, [{ id: uid('log'), time: nowTime(), level: action.level, text: action.text }]),
      }));
    case 'CLEAR_LOG':
      return patchAccount(state, action.id, (a) => ({ ...a, logs: [] }));
    case 'ADD_CHAT':
      return patchAccount(state, action.id, (a) => ({
        ...a,
        chat: [...a.chat.slice(-200), { ...action.message, id: uid('msg'), time: nowTime() }],
      }));
    case 'RESET_STATS':
      return patchAccount(state, action.id, (a) => ({
        ...a,
        stats: {
          ...a.stats,
          kills: 0, deaths: 0, goldGained: 0, itemsLooted: 0, expGained: 0, spGained: 0, levelUps: 0, seconds: 0,
        },
      }));
    case 'REMOVE_ITEM':
      return patchAccount(state, action.id, (a) => ({ ...a, inventory: a.inventory.filter((i) => i.id !== action.itemId) }));
    case 'SET_PARTY':
      return patchAccount(state, action.id, (a) => ({ ...a, party: action.party }));
    case 'TOAST':
      return { ...state, toasts: [...state.toasts, action.toast].slice(-4) };
    case 'DISMISS_TOAST':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) };
    default:
      return state;
  }
}

export interface HubActions {
  openAccount: (id: string) => void;
  showAll: () => void;
  go: (page: PageKey) => void;
  toggleSidebar: () => void;
  addAccount: () => void;
  requestClose: (id: string) => void;
  closeAccount: (id: string) => void;
  cancelConfirm: () => void;
  confirmClose: () => void;
  hydrate: (accounts: Account[]) => void;
  importAccount: (account: Account) => void;
  syncEngine: (account: EngineAccount) => void;
  engineLog: (id: string, level: LogLevel, text: string) => void;
  openAdd: () => void;
  closeAdd: () => void;
  syncConfig: (config: EngineConfig) => void;
  saveConfig: (patch: Partial<EngineConfig>) => void;
  patch: (id: string, patch: Partial<Account>) => void;
  updateGeneral: (id: string, patch: Partial<GeneralConfig>) => void;
  updateTraining: (id: string, patch: Partial<TrainingConfig>) => void;
  updateProtection: (id: string, patch: Partial<ProtectionConfig>) => void;
  updateSkills: (id: string, patch: Partial<SkillsConfig>) => void;
  updateItems: (id: string, patch: Partial<ItemsConfig>) => void;
  login: (id: string, preferredCharacterId?: string | null) => void;
  logout: (id: string) => void;
  selectCharacter: (id: string, characterId: string) => void;
  startBot: (id: string) => void;
  stopBot: (id: string) => void;
  applySettings: (id: string) => void;
  setAreaAndStart: (id: string) => void;
  startAll: () => void;
  stopAll: () => void;
  applyAll: () => void;
  log: (id: string, level: LogLevel, text: string) => void;
  clearLog: (id: string) => void;
  chat: (id: string, channel: ChatChannel, text: string) => void;
  resetStats: (id: string) => void;
  removeItem: (id: string, itemId: string) => void;
  setParty: (id: string, party: PartyMember[]) => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: string) => void;
}

type HubValue = { state: HubState; actions: HubActions };

const HubContext = createContext<HubValue | null>(null);

export function useHub(): HubValue {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error('useHub must be used inside HubProvider');
  return ctx;
}

export function activeAccount(state: HubState): Account | null {
  return state.accounts.find((a) => a.id === state.activeId) ?? null;
}

const makeLog = (level: LogLevel, text: string): LogEntry => ({ id: uid('log'), time: nowTime(), level, text });
const makeLogs = (entries: [LogLevel, string][]): LogEntry[] => entries.map(([level, text]) => makeLog(level, text));

export function HubProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const find = useCallback((id: string) => stateRef.current.accounts.find((a) => a.id === id) ?? null, []);
  const later = useCallback((ms: number, fn: () => void) => window.setTimeout(fn, ms), []);

  // The engine drives every live update (see EngineSync) — the old local
  // simulation interval was removed on purpose so there is exactly one
  // source of truth for session state, stats and logs.

  const toast = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    dispatch({ type: 'TOAST', toast: { id: uid('toast'), text, kind } });
  }, []);

  const dismissToast = useCallback((id: string) => dispatch({ type: 'DISMISS_TOAST', id }), []);

  const openAccount = useCallback((id: string) => dispatch({ type: 'SET_ACTIVE', id }), []);
  const showAll = useCallback(() => dispatch({ type: 'SET_ACTIVE', id: 'all' }), []);
  const go = useCallback((page: PageKey) => dispatch({ type: 'SET_PAGE', page }), []);
  const toggleSidebar = useCallback(() => dispatch({ type: 'TOGGLE_SIDEBAR' }), []);

  const patch = useCallback((id: string, p: Partial<Account>) => dispatch({ type: 'PATCH', id, patch: p }), []);
  const updateGeneral = useCallback((id: string, p: Partial<GeneralConfig>) => dispatch({ type: 'UPDATE_GENERAL', id, patch: p }), []);
  const updateTraining = useCallback((id: string, p: Partial<TrainingConfig>) => {
    dispatch({ type: 'UPDATE_TRAINING', id, patch: p });
    send({ type: 'account.settings', id, settings: { training: p } });
  }, []);
  const updateProtection = useCallback((id: string, p: Partial<ProtectionConfig>) => {
    dispatch({ type: 'UPDATE_PROTECTION', id, patch: p });
    send({ type: 'account.settings', id, settings: { protection: p } });
  }, []);
  const updateSkills = useCallback((id: string, p: Partial<SkillsConfig>) => dispatch({ type: 'UPDATE_SKILLS', id, patch: p }), []);
  const updateItems = useCallback((id: string, p: Partial<ItemsConfig>) => dispatch({ type: 'UPDATE_ITEMS', id, patch: p }), []);
  const log = useCallback((id: string, level: LogLevel, text: string) => dispatch({ type: 'ADD_LOG', id, level, text }), []);
  const clearLog = useCallback((id: string) => dispatch({ type: 'CLEAR_LOG', id }), []);
  const chat = useCallback((id: string, channel: ChatChannel, text: string) => {
    dispatch({ type: 'ADD_CHAT', id, message: { channel, from: 'You', text, self: true } });
  }, []);
  const resetStats = useCallback((id: string) => dispatch({ type: 'RESET_STATS', id }), []);
  const removeItem = useCallback((id: string, itemId: string) => dispatch({ type: 'REMOVE_ITEM', id, itemId }), []);
  const setParty = useCallback((id: string, party: PartyMember[]) => dispatch({ type: 'SET_PARTY', id, party }), []);

  const addAccount = useCallback(() => {
    // Real credentials go through the modal; the engine confirms with
    // account.added which then imports the account.
    dispatch({ type: 'OPEN_ADD' });
  }, []);

  const openAdd = useCallback(() => dispatch({ type: 'OPEN_ADD' }), []);
  const closeAdd = useCallback(() => dispatch({ type: 'CLOSE_ADD' }), []);

  const syncConfig = useCallback(
    (config: EngineConfig) => dispatch({ type: 'SET_CONFIG', config }),
    [],
  );
  const saveConfig = useCallback((patch: Partial<EngineConfig>) => {
    send({ type: 'config.set', patch });
  }, []);

  const hydrate = useCallback((accounts: Account[]) => dispatch({ type: 'HYDRATE', accounts }), []);

  const importAccount = useCallback((account: Account) => {
    const exists = stateRef.current.accounts.some((a) => a.id === account.id);
    if (exists) {
      dispatch({ type: 'PATCH', id: account.id, patch: account });
    } else {
      dispatch({ type: 'ADD_ACCOUNT', account });
      toast(`Account "${account.name || account.username}" added`, 'success');
    }
  }, [toast]);

  const syncEngine = useCallback((acc: EngineAccount) => {
    const fresh = find(acc.id);
    if (!fresh) return;
    const mapped = mapConnection(acc.state);
    const stats = deriveStats(fresh.stats, acc.stats);
    const patch: Partial<Account> = {
      connection: mapped.connection,
      bot: mapped.bot,
      loginStep: mapped.loginStep,
      gold: acc.stats.gold,
      stats,
    };

    if (mapped.online) {
      if (!fresh.characters.length || !fresh.activeCharacterId) {
        Object.assign(patch, enterWorldPatch(fresh, acc));
      } else {
        if (fresh.activity === 'Offline' || fresh.activity === 'Entering world…') {
          patch.activity = `Idle in ${fresh.training.region}`;
        }
        const main = fresh.characters.find((c) => c.id === fresh.activeCharacterId);
        if (main && main.level !== acc.stats.level) {
          const ups = fresh.connection === 'online' && acc.stats.level > main.level ? acc.stats.level - main.level : 0;
          patch.characters = fresh.characters.map((c) => (c.id === main.id ? { ...c, level: acc.stats.level } : c));
          if (ups > 0) patch.stats = { ...stats, levelUps: fresh.stats.levelUps + ups };
        }
      }
    } else {
      patch.activity = acc.state === 'error' && acc.lastError ? acc.lastError : mapped.activity;
      if (mapped.connection === 'offline') patch.activeCharacterId = null;
    }

    dispatch({ type: 'PATCH', id: acc.id, patch });
  }, [find]);

  const engineLog = useCallback((id: string, level: LogLevel, text: string) => {
    dispatch({ type: 'ADD_LOG', id, level, text });
    const fresh = find(id);
    // While in world, the latest normal line doubles as the live activity.
    if (fresh && fresh.connection === 'online' && level === 'normal') {
      dispatch({ type: 'PATCH', id, patch: { activity: text.length > 44 ? `${text.slice(0, 42)}…` : text } });
    }
  }, [find]);

  const requestClose = useCallback((id: string) => {
    const account = find(id);
    if (!account) return;
    if (account.bot === 'running' || account.bot === 'starting') {
      dispatch({ type: 'CONFIRM_CLOSE', accountId: id });
    } else {
      send({ type: 'account.remove', id });
      dispatch({ type: 'CLOSE_ACCOUNT', id });
    }
  }, [find]);
  const closeAccount = useCallback((id: string) => dispatch({ type: 'CLOSE_ACCOUNT', id }), []);
  const cancelConfirm = useCallback(() => dispatch({ type: 'CONFIRM_CLOSE', accountId: null }), []);

  const stopBot = useCallback((id: string) => {
    const account = find(id);
    if (!account || (account.bot !== 'running' && account.bot !== 'starting')) return;
    send({ type: 'account.stop', id });
    dispatch({ type: 'BOT', id, bot: 'stopping', activity: 'Stopping bot...', logs: [] });
    later(500, () => {
      const fresh = find(id);
      if (!fresh) return;
      const region = fresh.training.region;
      dispatch({
        type: 'BOT',
        id,
        bot: 'stopped',
        activity: fresh.connection === 'online' ? `Idle in ${region}` : 'Offline',
        logs: makeLogs([['normal', 'Bot stopped.']]),
      });
    });
  }, [find, later]);

  const confirmClose = useCallback(() => {
    const confirm = stateRef.current.confirm;
    if (!confirm) return;
    if (confirm.kind === 'close') {
      // The engine stops the session as part of removal.
      send({ type: 'account.remove', id: confirm.accountId });
      dispatch({ type: 'CLOSE_ACCOUNT', id: confirm.accountId });
      dispatch({ type: 'CONFIRM_CLOSE', accountId: null });
    }
  }, []);

  const startBot = useCallback(
    (id: string) => {
      const account = find(id);
      if (!account) return;
      if (!inGame(account)) {
        // Session not in the world yet → full engine start (launch + login).
        if (account.connection === 'connecting' || account.bot === 'starting') return;
        dispatch({ type: 'LOGIN_START', id });
        send({ type: 'account.start', id });
        return;
      }
      if (account.bot !== 'stopped') return;
      dispatch({ type: 'BOT', id, bot: 'starting', activity: 'Starting bot...', logs: [] });
      later(650, () => {
        const fresh = find(id);
        if (!fresh) return;
        dispatch({
          type: 'BOT',
          id,
          bot: 'running',
          activity: `Looking for targets near ${fresh.training.region}`,
          logs: [],
        });
        send({ type: 'account.start', id });
      });
    },
    [find, later],
  );

  const login = useCallback(
    (id: string) => {
      const account = find(id);
      if (!account || account.connection === 'connecting') return;
      dispatch({ type: 'LOGIN_START', id });
      send({ type: 'account.start', id });
    },
    [find],
  );

  const selectCharacter = useCallback((id: string, characterId: string) => {
    const account = find(id);
    if (!account) return;
    const char = account.characters.find((c) => c.id === characterId);
    if (!char) return;
    dispatch({
      type: 'SELECT_CHARACTER',
      id,
      characterId,
      logs: makeLogs([['normal', `Character ${char.name} selected. Entering world...`]]),
    });
    later(1300, () => {
      const fresh = find(id);
      if (!fresh || fresh.connection !== 'online' || fresh.activeCharacterId !== characterId) return;
      dispatch({ type: 'PATCH', id, patch: { activity: `Idle in ${fresh.training.region}` } });
      if (fresh.general.autoStartBot) startBot(id);
    });
  }, [find, later, startBot]);

  const logout = useCallback((id: string) => {
    const account = find(id);
    if (!account) return;
    const wasRunning = account.bot === 'running' || account.bot === 'starting';
    send({ type: 'account.stop', id });
    dispatch({
      type: 'LOGOUT',
      id,
      logs: makeLogs([
        ...(wasRunning ? [['normal', 'Bot stopped.'] as [LogLevel, string]] : []),
        ['normal', 'Logged out.'],
      ]),
    });
    toast(`${accountLabel(account)} logged out`, 'info');
  }, [find, toast]);

  const applySettings = useCallback((id: string) => {
    const account = find(id);
    if (!account) return;
    dispatch({ type: 'ADD_LOG', id, level: 'normal', text: 'Configuration saved to profile "Default".' });
    toast(`Settings applied to ${accountLabel(account)}`, 'success');
  }, [find, toast]);

  const setAreaAndStart = useCallback(
    (id: string) => {
      const account = find(id);
      if (!account) return;
      const pos = currentPosition(account);
      dispatch({ type: 'UPDATE_TRAINING', id, patch: { x: pos.x, y: pos.y } });
      dispatch({
        type: 'ADD_LOG',
        id,
        level: 'normal',
        text: `Training area set: X: ${pos.x} Y: ${pos.y} Radius: ${account.training.radius}`,
      });
      toast(`Area set at X ${pos.x} · Y ${pos.y} - starting ${accountLabel(account)}`, 'success');
      if (!inGame(account)) {
        dispatch({ type: 'LOGIN_START', id });
        send({ type: 'account.start', id });
      } else if (account.bot === 'stopped') {
        later(550, () => startBot(id));
      }
    },
    [find, later, startBot, toast],
  );

  const startAll = useCallback(() => {
    const pending = stateRef.current.accounts.filter((a) => a.bot === 'stopped' && a.connection !== 'connecting');
    send({ type: 'hub.startAll' });
    if (pending.length === 0) toast('No account is ready to start', 'warning');
    else toast(`Starting ${pending.length} session${pending.length > 1 ? 's' : ''}`, 'success');
  }, [toast]);

  const stopAll = useCallback(() => {
    const running = stateRef.current.accounts.filter((a) => a.bot === 'running' || a.bot === 'starting');
    send({ type: 'hub.stopAll' });
    if (running.length === 0) toast('No bot is running', 'warning');
    else toast(`Stopping ${running.length} bot${running.length > 1 ? 's' : ''}`, 'info');
  }, [toast]);

  const applyAll = useCallback(() => {
    const accounts = stateRef.current.accounts;
    accounts.forEach((a) => log(a.id, 'normal', 'Configuration saved to profile "Default".'));
    toast(`Settings applied to ${accounts.length} account${accounts.length > 1 ? 's' : ''}`, 'success');
  }, [log, toast]);

  const actions = useMemo<HubActions>(() => ({
    openAccount, showAll, go, toggleSidebar, addAccount, requestClose, closeAccount, cancelConfirm, confirmClose,
    hydrate, importAccount, syncEngine, engineLog, openAdd, closeAdd, syncConfig, saveConfig,
    patch, updateGeneral, updateTraining, updateProtection, updateSkills, updateItems,
    login, logout, selectCharacter, startBot, stopBot, applySettings, setAreaAndStart, startAll, stopAll, applyAll,
    log, clearLog, chat, resetStats, removeItem, setParty, toast, dismissToast,
  }), [
    openAccount, showAll, go, toggleSidebar, addAccount, requestClose, closeAccount, cancelConfirm, confirmClose,
    hydrate, importAccount, syncEngine, engineLog, openAdd, closeAdd, syncConfig, saveConfig,
    patch, updateGeneral, updateTraining, updateProtection, updateSkills, updateItems,
    login, logout, selectCharacter, startBot, stopBot, applySettings, setAreaAndStart, startAll, stopAll, applyAll,
    log, clearLog, chat, resetStats, removeItem, setParty, toast, dismissToast,
  ]);

  const value = useMemo(() => ({ state, actions }), [state, actions]);
  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
}
