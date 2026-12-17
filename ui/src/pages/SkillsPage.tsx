import { Flame, Snowflake, Zap, Sparkles } from 'lucide-react';
import type { Account, SkillsConfig } from '../types';
import { BUFFS, IMBUES, PAGE_BY_KEY, SKILLS } from '../data/mock';
import { getCharacter } from '../lib/hub';
import { fmt } from '../lib/format';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Checkbox, GroupBox, Select, Stat, cx } from '../components/ui';

const IMBUE_ICON = { none: Sparkles, fire: Flame, cold: Snowflake, lightning: Zap } as const;

export function SkillsPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const character = getCharacter(account);
  if (!character) return null;
  const skills = SKILLS[character.weapon];
  const skillsConfig = account.skills;
  const set = (patch: Partial<SkillsConfig>) => actions.updateSkills(account.id, patch);
  const enabledCount = skills.filter((s) => skillsConfig.enabled[s.id]).length;
  const buffCount = BUFFS.filter((b) => skillsConfig.buffs[b.id]).length;
  const ImbueIcon = IMBUE_ICON[skillsConfig.imbue];

  return (
    <PageShell
      account={account}
      page={PAGE_BY_KEY.skills}
      right={
        <div className="flex gap-4">
          <Stat label="Skill points" value={fmt(account.sp)} />
          <Stat label="Enabled" value={`${enabledCount} / ${skills.length}`} />
          <Stat label="Active buffs" value={String(buffCount)} />
        </div>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <GroupBox
          title={`Player skills · ${character.build}`}
          action={<span className="text-[11px] text-muted">{character.weapon} mastery</span>}
          bodyClassName="p-0"
        >
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[10.5px] tracking-[0.12em] text-faint uppercase">
                <th className="w-12 px-4 py-2 text-left font-semibold">Use</th>
                <th className="px-2 py-2 text-left font-semibold">Skill</th>
                <th className="px-2 py-2 text-left font-semibold">Type</th>
                <th className="px-2 py-2 text-right font-semibold">Lv</th>
                <th className="px-4 py-2 text-left font-semibold">Note</th>
              </tr>
            </thead>
            <tbody>
              {skills.map((s) => {
                const enabled = !!skillsConfig.enabled[s.id];
                const isBuff = s.type.startsWith('Buff') || s.type.startsWith('Cure');
                return (
                  <tr key={s.id} className="border-t border-line transition-colors duration-300 hover:bg-white/[0.02]">
                    <td className="px-4 py-2">
                      <Checkbox
                        checked={enabled}
                        onChange={(v) => set({ enabled: { ...skillsConfig.enabled, [s.id]: v } })}
                        label={<span className="sr-only">{s.name}</span>}
                      />
                    </td>
                    <td className={cx('px-2 py-2 font-medium', enabled ? 'text-ink' : 'text-muted', isBuff && 'text-accent-2')}>{s.name}</td>
                    <td className="px-2 py-2 text-muted">{s.type}</td>
                    <td className="px-2 py-2 text-right font-mono text-[12px] tabular-nums text-muted">{s.level}</td>
                    <td className="px-4 py-2 text-[12px] text-muted">{s.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t border-line px-4 py-2 text-[11.5px] text-faint">
            Disabled skills are skipped in the attack rotation. Fields are cast at the target position.
          </p>
        </GroupBox>

        <div className="space-y-4">
          <GroupBox title="Imbue">
            <div className="flex items-center gap-3">
              <span className={cx('flex h-9 w-9 items-center justify-center rounded-md border', skillsConfig.imbue === 'none' ? 'border-line-2 text-muted' : 'border-accent/40 bg-accent/10 text-accent-2')}>
                <ImbueIcon size={16} />
              </span>
              <Select
                value={skillsConfig.imbue}
                onChange={(v) => set({ imbue: v as SkillsConfig['imbue'] })}
                options={IMBUES}
                className="flex-1"
              />
            </div>
            <p className="mt-2 text-[12px] text-muted">The imbue is applied to every attack while the bot is running.</p>
          </GroupBox>

          <GroupBox title="Active buffs">
            <div className="space-y-2.5">
              {BUFFS.map((b) => (
                <Checkbox
                  key={b.id}
                  checked={!!skillsConfig.buffs[b.id]}
                  onChange={(v) => set({ buffs: { ...skillsConfig.buffs, [b.id]: v } })}
                  label={b.name}
                  hint={`${b.school} · ${b.desc}`}
                />
              ))}
            </div>
          </GroupBox>

          <GroupBox title="Advanced">
            <div className="space-y-2.5">
              <Checkbox checked={skillsConfig.ordered} onChange={(v) => set({ ordered: v })} label="Use skills in order" hint="Cast enabled skills top to bottom, then repeat." />
              <Checkbox checked={skillsConfig.castBuffsFirst} onChange={(v) => set({ castBuffsFirst: v })} label="Cast buffs before attacking" />
              <Checkbox checked={skillsConfig.resurrect} onChange={(v) => set({ resurrect: v })} label="Resurrect party members" />
            </div>
          </GroupBox>
        </div>
      </div>
    </PageShell>
  );
}
