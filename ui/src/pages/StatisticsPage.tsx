import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Account, Stats } from '../types';
import { PAGE_BY_KEY } from '../data/mock';
import { fmt, fmtDuration } from '../lib/format';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Button, Checkbox, GroupBox, cx } from '../components/ui';

type StatKey = keyof Stats;

const PROGNOSIS: { label: string; key: StatKey }[] = [
  { label: 'Experience / hour', key: 'expPerHour' },
  { label: 'Gold / hour', key: 'goldPerHour' },
  { label: 'Kills / hour', key: 'killsPerHour' },
  { label: 'Items / hour', key: 'itemsPerHour' },
  { label: 'Skill points / hour', key: 'spPerHour' },
];

const TRACKING: { label: string; key: StatKey }[] = [
  { label: 'Time botting', key: 'seconds' },
  { label: 'Deaths', key: 'deaths' },
  { label: 'Experience gained', key: 'expGained' },
  { label: 'Gold Gained', key: 'goldGained' },
  { label: 'Kills', key: 'kills' },
  { label: 'Level ups', key: 'levelUps' },
  { label: 'Items looted', key: 'itemsLooted' },
  { label: 'Skill points gained', key: 'spGained' },
];

const SECTIONS: { title: string; rows: { label: string; key: StatKey }[] }[] = [
  {
    title: 'Player',
    rows: [
      { label: 'Skill points / hour', key: 'spPerHour' },
      { label: 'Experience / hour', key: 'expPerHour' },
      { label: 'Skill points gained', key: 'spGained' },
      { label: 'Level ups', key: 'levelUps' },
      { label: 'Experience gained', key: 'expGained' },
    ],
  },
  { title: 'Deaths', rows: [{ label: 'Deaths', key: 'deaths' }] },
  {
    title: 'Loot',
    rows: [
      { label: 'Items / hour', key: 'itemsPerHour' },
      { label: 'Gold / hour', key: 'goldPerHour' },
      { label: 'Items looted', key: 'itemsLooted' },
      { label: 'Gold Gained', key: 'goldGained' },
    ],
  },
  { title: 'Enemy', rows: [{ label: 'Kills / hour', key: 'killsPerHour' }, { label: 'Kills', key: 'kills' }] },
  { title: 'Bot', rows: [{ label: 'Time botting', key: 'seconds' }] },
];

function valueOf(key: StatKey, stats: Stats): string {
  if (key === 'seconds') return fmtDuration(stats.seconds);
  return fmt(stats[key]);
}

export function StatisticsPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const [visible, setVisible] = useState<Record<string, boolean>>(() =>
    Object.fromEntries([...PROGNOSIS, ...TRACKING].map((r) => [r.key, true])),
  );
  const toggle = (key: string) => setVisible((v) => ({ ...v, [key]: !v[key] }));
  const running = account.bot === 'running';

  return (
    <PageShell
      account={account}
      page={PAGE_BY_KEY.statistics}
      right={
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span className={cx('h-1.5 w-1.5 rounded-full', running ? 'animate-pulse-soft bg-ok' : 'bg-faint')} />
          {running ? 'Live - updated every tick' : 'Bot stopped - showing last session'}
        </div>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <div className="space-y-4">
          <GroupBox title="Prognosis">
            <div className="space-y-2">
              {PROGNOSIS.map((r) => (
                <Checkbox key={r.key} checked={!!visible[r.key]} onChange={() => toggle(r.key)} label={r.label} />
              ))}
            </div>
          </GroupBox>
          <GroupBox title="Tracking">
            <div className="space-y-2">
              {TRACKING.map((r) => (
                <Checkbox key={r.key} checked={!!visible[r.key]} onChange={() => toggle(r.key)} label={r.label} />
              ))}
            </div>
          </GroupBox>
        </div>

        <GroupBox
          title="Statistics"
          bodyClassName="p-0"
          action={
            <Button
              size="sm"
              variant="ghost"
              icon={<RotateCcw size={12} />}
              onClick={() => {
                actions.resetStats(account.id);
                actions.log(account.id, 'normal', 'Statistics reset.');
                actions.toast('Statistics reset', 'info');
              }}
            >
              Reset
            </Button>
          }
        >
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-panel-2 text-[11px] tracking-wide text-faint uppercase">
                <th className="px-4 py-2 text-left font-semibold">Name</th>
                <th className="px-4 py-2 text-left font-semibold">Value</th>
              </tr>
            </thead>
            {SECTIONS.map((section) => {
              const rows = section.rows.filter((r) => visible[r.key]);
              if (rows.length === 0) return null;
              return (
                <tbody key={section.title}>
                  <tr className="border-t border-line bg-panel-2/40">
                    <td colSpan={2} className="px-4 py-1.5 text-[12px] font-semibold text-ink/85">
                      {section.title}
                    </td>
                  </tr>
                  {rows.map((r) => (
                    <tr key={r.key} className="border-t border-line/60 transition-colors duration-300 hover:bg-white/[0.02]">
                      <td className="px-4 py-2 text-ink/85">{r.label}</td>
                      <td className="px-4 py-2 font-mono text-[12.5px] tabular-nums text-ink transition-colors duration-300">
                        {valueOf(r.key, account.stats)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        </GroupBox>
      </div>
    </PageShell>
  );
}
