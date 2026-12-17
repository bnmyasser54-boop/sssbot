import { motion } from 'framer-motion';
import { Bot, ChevronRight, LogOut, Play, Plus, Square, TrendingUp, Users, Wifi, type LucideIcon } from 'lucide-react';
import type { Account } from '../types';
import { accountLabel, accountStatus, getCharacter, inGame } from '../lib/hub';
import { fmt, fmtCompact } from '../lib/format';
import { useHub } from '../store/hub';
import { Button, GroupBox, Portrait, StatusBadge } from '../components/ui';
import { EngineSettingsBox } from '../components/EngineSettingsBox';

function Tile({ icon: Icon, label, value, caption, tone }: { icon: LucideIcon; label: string; value: string | number; caption: string; tone: 'accent' | 'ok' | 'violet' | 'sand' }) {
  const toneClass = { accent: 'text-accent-2 border-accent/30 bg-accent/10', ok: 'text-ok border-ok/30 bg-ok/10', violet: 'text-[#9d8ff5] border-violet/40 bg-violet/10', sand: 'text-sand border-sand/30 bg-sand/10' }[tone];
  return (
    <div className="flex items-center gap-3 rounded-md border border-line bg-panel px-4 py-3.5 transition-colors duration-300 hover:border-line-2">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md border ${toneClass}`}>
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] tracking-wide text-faint uppercase">{label}</div>
        <div className="font-mono text-[20px] leading-tight font-semibold tabular-nums text-ink">{value}</div>
        <div className="truncate text-[11.5px] text-muted">{caption}</div>
      </div>
    </div>
  );
}

function AccountRow({ account, index }: { account: Account; index: number }) {
  const { actions } = useHub();
  const character = getCharacter(account);
  const status = accountStatus(account);
  const ready = inGame(account);
  const running = account.bot === 'running' || account.bot === 'starting';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.05 * index, ease: [0.22, 1, 0.36, 1] }}
      onClick={() => actions.openAccount(account.id)}
      className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 transition-colors duration-300 last:border-b-0 hover:bg-white/[0.025]"
    >
      <div className="flex min-w-[200px] flex-1 items-center gap-3">
        <Portrait
          src={character?.portrait ? `/portraits/${character.portrait}.png` : null}
          size={42}
          ring={running ? 'ring-2 ring-ok/40' : status.key === 'online' ? 'ring-2 ring-accent/30' : undefined}
        />
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-semibold">{accountLabel(account)}</div>
          <div className="truncate text-[12px] text-muted">
            {account.username || 'no username set'} · {account.server}
          </div>
        </div>
      </div>

      <div className="hidden w-[150px] md:block">
        <div className="truncate text-[13px] text-ink/90">{character ? character.name : 'No character'}</div>
        <div className="truncate text-[12px] text-muted">
          {character ? `Lv ${character.level} · ${character.build.split('·')[0].trim()}` : 'Not logged in'}
        </div>
      </div>

      <div className="w-[104px]"><StatusBadge account={account} /></div>

      <div className={`min-w-[140px] flex-1 truncate text-[12.5px] ${status.key === 'offline' ? 'text-faint' : 'text-muted'}`}>
        {account.activity}
      </div>

      <div className="hidden w-[150px] text-right lg:block">
        <div className="font-mono text-[12.5px] tabular-nums text-ink/90">
          {fmtCompact(account.stats.expPerHour)} <span className="text-faint">EXP/h</span>
        </div>
        <div className="font-mono text-[11.5px] tabular-nums text-muted">{fmt(account.stats.kills)} kills · {fmtCompact(account.stats.goldGained)} gold</div>
      </div>

      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        {ready && account.bot === 'stopped' && (
          <Button size="sm" variant="primary" icon={<Play size={12} />} onClick={() => actions.startBot(account.id)}>
            Start
          </Button>
        )}
        {ready && running && (
          <Button size="sm" variant="danger" icon={<Square size={10} />} onClick={() => actions.stopBot(account.id)}>
            Stop
          </Button>
        )}
        {ready && (
          <Button size="sm" variant="ghost" icon={<LogOut size={13} />} title="Log out" onClick={() => actions.logout(account.id)}>
            <span className="hidden sm:inline">Log out</span>
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => actions.openAccount(account.id)}>
          Open <ChevronRight size={12} />
        </Button>
      </div>
    </motion.div>
  );
}

export function AllAccountsPage() {
  const { state, actions } = useHub();
  const { accounts } = state;
  const inGameCount = accounts.filter(inGame).length;
  const running = accounts.filter((a) => a.bot === 'running' || a.bot === 'starting').length;
  const expTotal = accounts.reduce((sum, a) => sum + (a.bot === 'running' ? a.stats.expPerHour : 0), 0);

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-5 md:px-7">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-accent-2 uppercase">
            <Users size={12} /> Oasis Hub
          </div>
          <h1 className="text-[22px] leading-tight font-bold tracking-tight">All Accounts</h1>
          <p className="mt-1 max-w-[640px] text-[13px] text-muted">
            Each bot runs in the background for one account. Open a tab to control a single account, or manage every bot from here.
          </p>
        </div>
        <Button variant="primary" icon={<Plus size={14} />} onClick={actions.addAccount}>
          Add account
        </Button>
      </header>

      <EngineSettingsBox className="mb-4" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={Users} label="Accounts" value={accounts.length} caption={`${accounts.length - inGameCount} offline`} tone="sand" />
        <Tile icon={Wifi} label="In game" value={inGameCount} caption={`of ${accounts.length} accounts`} tone="accent" />
        <Tile icon={Bot} label="Bots running" value={running} caption={running ? 'simulating live' : 'all stopped'} tone="ok" />
        <Tile icon={TrendingUp} label="EXP / hour" value={fmtCompact(expTotal)} caption="combined running accounts" tone="violet" />
      </div>

      <GroupBox title={`Accounts (${accounts.length})`} className="mt-4" bodyClassName="p-0">
        <div className="hidden border-b border-line bg-panel-2/60 px-4 py-2 text-[10.5px] font-semibold tracking-[0.12em] text-faint uppercase md:grid md:grid-cols-[minmax(200px,1fr)_150px_104px_minmax(140px,1fr)_150px_200px]">
          <span>Account</span>
          <span>Character</span>
          <span>Status</span>
          <span>Activity</span>
          <span className="text-right">Session</span>
          <span className="text-right">Actions</span>
        </div>
        {accounts.map((a, i) => (
          <AccountRow key={a.id} account={a} index={i} />
        ))}
      </GroupBox>

      <p className="mt-4 text-[12px] text-faint">
        Tip: the control bar below always targets the opened account. On this tab it applies to every account at once.
      </p>
    </div>
  );
}
