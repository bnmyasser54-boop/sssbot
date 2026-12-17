import { Pill, Skull, Undo2 } from 'lucide-react';
import type { Account, ProtectionConfig, Threshold } from '../types';
import { CURE_SKILLS, PAGE_BY_KEY, TOWN_REASONS } from '../data/mock';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Button, Checkbox, GroupBox, Select, Stepper, cx } from '../components/ui';

function ThresholdRow({
  threshold,
  onChange,
  label,
  suffix = '%',
}: {
  threshold: Threshold;
  onChange: (t: Threshold) => void;
  label: string;
  suffix?: string;
}) {
  return (
    <div className={cx('flex flex-wrap items-center gap-2 text-[13px] transition-opacity duration-300', !threshold.enabled && 'text-muted')}>
      <Checkbox checked={threshold.enabled} onChange={(enabled) => onChange({ ...threshold, enabled })} />
      <span className="min-w-[150px]">{label} <span className="text-faint">*</span></span>
      <span className="text-faint">&lt;</span>
      <Stepper value={threshold.value} onChange={(value) => onChange({ ...threshold, value })} min={5} max={95} step={5} width="w-12" />
      <span>{suffix}</span>
    </div>
  );
}

export function ProtectionPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const p = account.protection;
  const set = (patch: Partial<ProtectionConfig>) => actions.updateProtection(account.id, patch);
  const toggleTown = (reason: string, on: boolean) =>
    set({ backToTown: on ? [...p.backToTown, reason] : p.backToTown.filter((r) => r !== reason) });

  return (
    <PageShell account={account} page={PAGE_BY_KEY.protection}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <GroupBox title="Health / Mana recovery">
            <div className="space-y-2.5">
              <ThresholdRow label="Use HP potions if HP" threshold={p.hpPotion} onChange={(hpPotion) => set({ hpPotion })} />
              <ThresholdRow label="Use MP potions if MP" threshold={p.mpPotion} onChange={(mpPotion) => set({ mpPotion })} />
              <ThresholdRow label="Use Vigor Potions if HP" threshold={p.vigorHp} onChange={(vigorHp) => set({ vigorHp })} />
              <ThresholdRow label="Use Vigor Potions if MP" threshold={p.vigorMp} onChange={(vigorMp) => set({ vigorMp })} />
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[13px]">
                <Checkbox checked={p.skillHp.enabled} onChange={(enabled) => set({ skillHp: { ...p.skillHp, enabled } })} />
                <span className="min-w-[150px]">Use skill if HP</span>
                <span className="text-faint">&lt;</span>
                <Stepper value={p.skillHp.value} onChange={(value) => set({ skillHp: { ...p.skillHp, value } })} min={5} max={95} step={5} width="w-12" />
                <span>%</span>
                <span className="ml-2 text-[12px] text-muted">Skill:</span>
                <Select value={p.skillName} onChange={(skillName) => set({ skillName })} options={CURE_SKILLS.map((s) => ({ value: s, label: s }))} className="w-36" />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <Checkbox checked={p.skillMp.enabled} onChange={(enabled) => set({ skillMp: { ...p.skillMp, enabled } })} />
                <span className="min-w-[150px]">Use skill if MP</span>
                <span className="text-faint">&lt;</span>
                <Stepper value={p.skillMp.value} onChange={(value) => set({ skillMp: { ...p.skillMp, value } })} min={5} max={95} step={5} width="w-12" />
                <span>%</span>
              </div>
            </div>
          </GroupBox>

          <GroupBox title="Bad status">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Checkbox checked={p.universalPills} onChange={(universalPills) => set({ universalPills })} label={<span>Use Universal Pills <span className="text-faint">*</span></span>} />
              <div className="flex items-center gap-2">
                <Checkbox checked={p.pillSkill} onChange={(pillSkill) => set({ pillSkill })} label="Use Skill" />
                <Select value={p.skillName} onChange={(skillName) => set({ skillName })} options={CURE_SKILLS.map((s) => ({ value: s, label: s }))} className="w-36" />
              </div>
            </div>
            <p className="mt-2 text-[11.5px] text-faint">Pills are used automatically when the character is stunned, frozen or knocked down.</p>
          </GroupBox>

          <GroupBox title="Recovery - Pet">
            <div className="space-y-2.5">
              <ThresholdRow label="Use HP potions if HP" threshold={p.petHp} onChange={(petHp) => set({ petHp })} />
              <ThresholdRow label="Use HGP potions if hunger" threshold={p.petHunger} onChange={(petHunger) => set({ petHunger })} />
              <Checkbox checked={p.revivePet} onChange={(revivePet) => set({ revivePet })} label="Use abnormal state recovery potions" />
              <div className="flex flex-wrap items-center gap-5">
                <Checkbox checked={p.autoSummonPet} onChange={(autoSummonPet) => set({ autoSummonPet })} label="Revive growth & fellow pet" />
                <Checkbox checked={p.autoSummonPet} onChange={(autoSummonPet) => set({ autoSummonPet })} label="Auto summon growth && fellow pet" />
              </div>
            </div>
          </GroupBox>
        </div>

        <div className="space-y-4">
          <GroupBox title="Back to town" action={<Undo2 size={13} className="text-muted" />}>
            <div className="space-y-2">
              {TOWN_REASONS.map((reason) => {
                const checked = p.backToTown.includes(reason);
                return (
                  <div key={reason} className="flex flex-wrap items-center gap-2 text-[13px]">
                    <Checkbox checked={checked} onChange={(on) => toggleTown(reason, on)} label={reason} />
                    {reason === 'Dead with delay of' && (
                      <>
                        <Stepper value={p.deadDelay} onChange={(deadDelay) => set({ deadDelay })} min={0} max={300} step={5} width="w-12" />
                        <span className="text-muted">sec</span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </GroupBox>

          <GroupBox title="Stat points">
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 text-[13px]">
                <Checkbox checked={p.increaseInt > 0} onChange={(on) => set({ increaseInt: on ? 1 : 0 })} />
                <span className="w-24">Increase INT</span>
                <Stepper value={p.increaseInt} onChange={(increaseInt) => set({ increaseInt })} min={0} max={50} width="w-12" />
              </div>
              <div className="flex items-center gap-3 text-[13px]">
                <Checkbox checked={p.increaseStr > 0} onChange={(on) => set({ increaseStr: on ? 1 : 0 })} />
                <span className="w-24">Increase STR</span>
                <Stepper value={p.increaseStr} onChange={(increaseStr) => set({ increaseStr })} min={0} max={50} width="w-12" />
              </div>
              <Checkbox checked={p.statPointsWhenStopped} onChange={(statPointsWhenStopped) => set({ statPointsWhenStopped })} label="Enabled if bot is stopped" />
              <Button
                size="sm"
                className="mt-1 w-full"
                onClick={() => {
                  actions.log(account.id, 'normal', `Stat points applied: +${p.increaseInt} INT, +${p.increaseStr} STR.`);
                  actions.toast('Stat points distributed', 'success');
                  set({ increaseInt: 0, increaseStr: 0 });
                }}
              >
                Run
              </Button>
            </div>
            <p className="mt-3 text-[11.5px] text-faint">
              <span className="text-ink/70">*</span> Will also be executed if the bot is not started
            </p>
          </GroupBox>

          <div className="flex items-center gap-3 rounded-md border border-line bg-panel px-4 py-3 text-[12.5px] text-muted">
            <Pill size={15} className="shrink-0 text-accent-2" />
            <span>
              Protection runs on every tick. {p.universalPills ? 'Universal pills are enabled.' : 'Universal pills are disabled.'}{' '}
              {p.backToTown.length} return-to-town rules active.
            </span>
            <Skull size={15} className="ml-auto shrink-0 text-faint" />
          </div>
        </div>
      </div>
    </PageShell>
  );
}
