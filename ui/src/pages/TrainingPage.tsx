import { Compass, Crosshair, FolderOpen, Disc } from 'lucide-react';
import type { Account, TrainingConfig } from '../types';
import { AVOID_TYPES, PAGE_BY_KEY, TRAINING_AREAS } from '../data/mock';
import { currentPosition } from '../lib/hub';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Button, Checkbox, Field, GroupBox, Radio, Select, Stepper, TextInput } from '../components/ui';

export function TrainingPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const t = account.training;
  const set = (patch: Partial<TrainingConfig>) => actions.updateTraining(account.id, patch);
  const area = TRAINING_AREAS.find((a) => a.region === t.region);

  const useCurrent = () => {
    const pos = currentPosition(account);
    set({ x: pos.x, y: pos.y });
    actions.log(account.id, 'normal', `Training area set to current position: X: ${pos.x} Y: ${pos.y} Radius: ${t.radius}`);
    actions.toast('Area set to the current position', 'success');
  };

  return (
    <PageShell
      account={account}
      page={PAGE_BY_KEY.training}
      right={
        <span className="rounded-md border border-line bg-panel px-2.5 py-1.5 text-[12px] text-muted">
          <Compass size={12} className="mr-1.5 inline text-sand" />
          {t.region} · <span className="font-mono text-ink/80">X {t.x} Y {t.y} R {t.radius}</span>
          {area && <span className="ml-2 text-faint">{area.mob} · Lv {area.mobLevel}</span>}
        </span>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <GroupBox title="Area">
            <div className="space-y-3">
              <Field label="X">
                <TextInput type="number" value={t.x} onChange={(e) => set({ x: Number(e.target.value) || 0 })} className="font-mono" />
              </Field>
              <Field label="Y">
                <TextInput type="number" value={t.y} onChange={(e) => set({ y: Number(e.target.value) || 0 })} className="font-mono" />
              </Field>
              <div className="flex items-end gap-2">
                <Field label="Radius" className="flex-1">
                  <TextInput type="number" value={t.radius} onChange={(e) => set({ radius: Math.max(10, Number(e.target.value) || 10) })} className="font-mono" />
                </Field>
                <Button size="sm" className="h-8" onClick={useCurrent}>
                  Current
                </Button>
                <Button
                  size="sm"
                  className="h-8"
                  title="Choose a saved area on the Map page"
                  onClick={() => actions.go('map')}
                >
                  <FolderOpen size={13} />
                </Button>
              </div>
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-2 text-[12.5px] text-ink/85">If there is no enemy nearby...</div>
              <div className="space-y-2">
                <Radio checked={t.noEnemy === 'center'} onChange={() => set({ noEnemy: 'center' })} label="Go back to center" name="no-enemy" />
                <Radio checked={t.noEnemy === 'walk'} onChange={() => set({ noEnemy: 'walk' })} label="Walk around" name="no-enemy" />
              </div>
            </div>
          </GroupBox>

          <GroupBox title="Avoidance" bodyClassName="p-0">
            <div className="max-h-[252px] overflow-y-auto p-2">
              <div className="border-b border-line px-1 py-1.5">
                <Checkbox checked={t.avoid.length === 0} onChange={() => set({ avoid: [] })} label="No custom behavior" />
              </div>
              <div className="grid grid-cols-1 gap-0.5 pt-1 sm:grid-cols-2 lg:grid-cols-1">
                {AVOID_TYPES.map((type) => (
                  <div key={type} className="px-1 py-0.5">
                    <Checkbox
                      checked={t.avoid.includes(type)}
                      onChange={(v) => set({ avoid: v ? [...t.avoid, type] : t.avoid.filter((a) => a !== type) })}
                      label={type}
                    />
                  </div>
                ))}
              </div>
            </div>
          </GroupBox>
        </div>

        <div className="space-y-4">
          <GroupBox title="Back to training">
            <Field label="Walkscript">
              <div className="flex gap-2">
                <TextInput
                  value={t.walkscript}
                  onChange={(e) => set({ walkscript: e.target.value })}
                  placeholder="(none) - record or browse a walkscript"
                  className="flex-1"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-accent-2"
                  onClick={() => {
                    actions.log(account.id, 'normal', 'Walkscript recorder opened.');
                    actions.toast('Walkscript recorder opened - walking back will be recorded', 'info');
                  }}
                >
                  <Disc size={13} /> Record
                </Button>
                <Button
                  size="sm"
                  className="h-8"
                  onClick={() => {
                    set({ walkscript: `scripts/${account.username || 'account'}_return.rs` });
                    actions.toast('Walkscript loaded', 'success');
                  }}
                >
                  Browse
                </Button>
              </div>
            </Field>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              <Checkbox checked={t.useMount} onChange={(v) => set({ useMount: v })} label="Use mount if available" />
              <Checkbox checked={t.castBuffs} onChange={(v) => set({ castBuffs: v })} label="Cast buffs" />
              <Checkbox checked={t.speedDrug} onChange={(v) => set({ speedDrug: v })} label="Use speed drug" />
              <Checkbox checked={t.useReverse} onChange={(v) => set({ useReverse: v })} label="Use Reverse" />
            </div>
          </GroupBox>

          <GroupBox title="Berzerk">
            <div className="space-y-2.5">
              <Checkbox checked={t.berzerkFull} onChange={(v) => set({ berzerkFull: v })} label="Enter berzerk mode when full" />
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink/90">
                <Checkbox checked={t.berzerkCount > 0} onChange={(v) => set({ berzerkCount: v ? 5 : 0 })} />
                <span>Being attacked by more than</span>
                <Stepper value={t.berzerkCount} onChange={(v) => set({ berzerkCount: v })} min={0} max={50} />
                <span>monsters</span>
              </div>
              <Checkbox
                checked={t.counterAttack}
                onChange={(v) => set({ counterAttack: v })}
                label="If being attacked by a monster type that should be avoided"
                hint={t.counterAttack ? 'Counter attack weaker mobs first' : undefined}
              />
            </div>
          </GroupBox>

          <GroupBox title="Advanced">
            <div className="space-y-3">
              <Checkbox checked={t.ignorePillar} onChange={(v) => set({ ignorePillar: v })} label="Ignore Dimension Pillar" />
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="text-muted">If avoid:</span>
                <Select
                  value={t.avoidBehavior}
                  onChange={(v) => set({ avoidBehavior: v as TrainingConfig['avoidBehavior'] })}
                  options={[
                    { value: 'walk', label: 'Walk around' },
                    { value: 'center', label: 'Go back to center' },
                    { value: 'counter', label: 'Counter attack' },
                  ]}
                  className="w-48"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="violet"
                  icon={<Crosshair size={13} />}
                  disabled={!inGameReady(account)}
                  title="Set the training area to the current position and start the bot"
                  onClick={() => actions.setAreaAndStart(account.id)}
                >
                  Set Area + Start
                </Button>
                <span className="text-[12px] text-faint">Uses the current position and the radius above.</span>
              </div>
            </div>
          </GroupBox>
        </div>
      </div>
    </PageShell>
  );
}

function inGameReady(account: Account) {
  return account.connection === 'online' && account.activeCharacterId !== null && account.bot === 'stopped';
}
