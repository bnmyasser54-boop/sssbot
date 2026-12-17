import { useState } from 'react';
import { UserPlus, Users, LogOut } from 'lucide-react';
import type { Account, PartyMember } from '../types';
import { PAGE_BY_KEY } from '../data/mock';
import { getCharacter } from '../lib/hub';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Bar, Button, Checkbox, GroupBox, Stepper, cx } from '../components/ui';

export function PartyPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const { party } = account;
  const character = getCharacter(account);
  const inParty = party.length > 0;
  const [autoParty, setAutoParty] = useState({ autoForm: false, accept: true, guildOnly: false, autoJoin: false, minLevel: 60 });
  const [buffing, setBuffing] = useState({ heal: true, cure: true, keepAlive: false });

  const formParty = () => {
    const members: PartyMember[] = [
      { id: 'p-you', name: character?.name ?? 'You', level: character?.level ?? 1, role: 'Leader', hp: 100, mp: 100, distance: 0, leader: true },
      { id: 'p-new-1', name: 'Misuzu', level: 92, role: 'Wizard', hp: 100, mp: 88, distance: 22 },
      { id: 'p-new-2', name: 'Tarkin', level: 88, role: 'Warrior', hp: 100, mp: 100, distance: 35 },
      { id: 'p-new-3', name: 'Yuna', level: 95, role: 'Bard', hp: 100, mp: 90, distance: 14 },
    ];
    actions.setParty(account.id, members);
    actions.log(account.id, 'normal', 'Party formed with 3 members.');
    actions.toast('Party formed', 'success');
  };

  const leaveParty = () => {
    actions.setParty(account.id, []);
    actions.log(account.id, 'normal', 'Left the party.');
    actions.toast('Left the party', 'info');
  };

  return (
    <PageShell
      account={account}
      page={PAGE_BY_KEY.party}
      right={
        inParty ? (
          <Button size="sm" variant="outline" icon={<LogOut size={13} />} onClick={leaveParty}>
            Leave party
          </Button>
        ) : (
          <Button size="sm" variant="primary" icon={<UserPlus size={13} />} onClick={formParty}>
            Form party
          </Button>
        )
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <GroupBox title={inParty ? `Party · ${party.length} members` : 'Party'} bodyClassName="p-0">
          {inParty ? (
            <div className="divide-y divide-line">
              {party.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors duration-300 hover:bg-white/[0.02]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-2 bg-panel-2 text-[12px] font-semibold text-accent-2">
                    {m.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="w-[150px] min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cx('truncate text-[13.5px] font-semibold', m.leader ? 'text-sand' : 'text-ink')}>{m.name}</span>
                      {m.leader && (
                        <span className="rounded bg-sand/15 px-1.5 py-px text-[10px] font-semibold tracking-wide text-sand uppercase">Leader</span>
                      )}
                    </div>
                    <div className="truncate text-[12px] text-muted">
                      Lv {m.level} · {m.role}
                    </div>
                  </div>
                  <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
                    <Bar value={m.hp} max={100} color="bg-ok" label={`HP ${m.hp}%`} className="h-[14px] text-[10px]" />
                    <Bar value={m.mp} max={100} color="bg-accent" label={`MP ${m.mp}%`} className="h-[14px] text-[10px]" />
                  </div>
                  <div className="w-[90px] text-right font-mono text-[12px] tabular-nums text-muted">{m.distance} m</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-line-2 bg-panel-2 text-muted">
                <Users size={20} />
              </div>
              <div className="mt-3 text-[14px] font-semibold">Not in a party</div>
              <p className="mt-1 max-w-[320px] text-[12.5px] text-muted">
                Form a party to share experience with nearby players. Party buffing and resurrection become available.
              </p>
              <Button variant="primary" size="sm" icon={<UserPlus size={13} />} className="mt-4" onClick={formParty}>
                Form party
              </Button>
            </div>
          )}
        </GroupBox>

        <div className="space-y-4">
          <GroupBox title="Auto party">
            <div className="space-y-2.5">
              <Checkbox
                checked={autoParty.autoForm}
                onChange={(autoForm) => setAutoParty((s) => ({ ...s, autoForm }))}
                label="Auto form party"
                hint="Invite online guild members automatically."
              />
              <Checkbox checked={autoParty.accept} onChange={(accept) => setAutoParty((s) => ({ ...s, accept }))} label="Accept party requests" />
              <Checkbox checked={autoParty.guildOnly} onChange={(guildOnly) => setAutoParty((s) => ({ ...s, guildOnly }))} label="Only accept guild members" />
              <Checkbox checked={autoParty.autoJoin} onChange={(autoJoin) => setAutoParty((s) => ({ ...s, autoJoin }))} label="Auto join party matching" />
              <div className="flex items-center gap-3 pt-1 text-[13px]">
                <span className="text-muted">Minimum level</span>
                <Stepper value={autoParty.minLevel} onChange={(minLevel) => setAutoParty((s) => ({ ...s, minLevel }))} min={1} max={120} width="w-12" />
              </div>
            </div>
            <p className="mt-3 text-[11.5px] text-faint">Auto party settings are stored per profile and applied while the bot is running.</p>
          </GroupBox>

          <GroupBox title="Party buffing">
            <div className="space-y-2.5">
              <Checkbox
                checked={account.skills.resurrect}
                onChange={(resurrect) => actions.updateSkills(account.id, { resurrect })}
                label="Resurrect dead party members"
              />
              <Checkbox
                checked={buffing.heal}
                onChange={(heal) => setBuffing((s) => ({ ...s, heal }))}
                label="Heal members below the potion threshold"
              />
              <Checkbox
                checked={buffing.cure}
                onChange={(cure) => setBuffing((s) => ({ ...s, cure }))}
                label="Cure bad status on members"
              />
              <Checkbox
                checked={buffing.keepAlive}
                onChange={(keepAlive) => setBuffing((s) => ({ ...s, keepAlive }))}
                label="Keep party alive when the leader dies"
                hint="Resurrect the leader and continue training."
              />
            </div>
          </GroupBox>
        </div>
      </div>
    </PageShell>
  );
}
