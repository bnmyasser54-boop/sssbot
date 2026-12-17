import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Account, LogLevel } from '../types';
import { PAGE_BY_KEY } from '../data/mock';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Button, Checkbox, GroupBox, cx } from '../components/ui';

const LEVELS: { key: LogLevel; label: string; color: string }[] = [
  { key: 'normal', label: 'Normal', color: 'text-ink/75' },
  { key: 'debug', label: 'Debug', color: 'text-faint' },
  { key: 'warning', label: 'Warning', color: 'text-warn' },
  { key: 'error', label: 'Error', color: 'text-bad' },
];

export function LogPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const [enabled, setEnabled] = useState(true);
  const [levels, setLevels] = useState<Record<LogLevel, boolean>>({ normal: true, debug: true, warning: true, error: true });
  const listRef = useRef<HTMLDivElement>(null);
  const lines = enabled ? account.logs.filter((l) => levels[l.level]) : [];

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [lines.length]);

  return (
    <PageShell
      account={account}
      page={PAGE_BY_KEY.log}
      right={
        <span className="text-[12px] text-muted">
          {lines.length} of {account.logs.length} entries
        </span>
      }
    >
      <GroupBox title="Log" bodyClassName="p-0">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-4 py-2.5">
          <Checkbox checked={enabled} onChange={setEnabled} label="Enabled" />
          {LEVELS.map((l) => (
            <Checkbox
              key={l.key}
              checked={levels[l.key]}
              onChange={(v) => setLevels((s) => ({ ...s, [l.key]: v }))}
              label={<span className={l.color}>{l.label}</span>}
              disabled={!enabled}
            />
          ))}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            icon={<Trash2 size={12} />}
            onClick={() => {
              actions.clearLog(account.id);
              actions.toast('Log cleared', 'info');
            }}
          >
            Clear
          </Button>
        </div>
        <div ref={listRef} className="h-[440px] overflow-y-auto px-4 py-3 font-mono text-[12.5px] leading-6">
          {lines.length === 0 && (
            <div className="py-12 text-center font-sans text-[13px] text-muted">
              {enabled ? 'No log entries match the selected levels.' : 'Logging is disabled.'}
            </div>
          )}
          {lines.map((line) => (
            <div key={line.id} className="animate-fade-up flex gap-3">
              <span className="shrink-0 text-faint tabular-nums">{line.time}</span>
              <span className={cx('w-[62px] shrink-0 font-semibold uppercase', LEVELS.find((l) => l.key === line.level)?.color)}>{line.level}</span>
              <span className={cx('min-w-0 break-words', line.level === 'normal' ? 'text-ink/85' : line.level === 'debug' ? 'text-muted' : 'text-ink/80')}>
                {line.text}
              </span>
            </div>
          ))}
        </div>
      </GroupBox>
    </PageShell>
  );
}
