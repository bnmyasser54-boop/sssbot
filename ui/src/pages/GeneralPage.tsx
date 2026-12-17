import { useEffect, useState } from 'react';
import { Check, ChevronRight, LogIn, LogOut, Monitor, MonitorSmartphone, Eye, EyeOff, Repeat } from 'lucide-react';
import type { Account, Character } from '../types';
import { CLIENTS, GATEWAYS, LOGIN_STEPS, PAGE_BY_KEY, SERVERS } from '../data/mock';
import { getCharacter, inGame } from '../lib/hub';
import { fmt, fmtDuration } from '../lib/format';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Bar, Button, Checkbox, Field, GroupBox, PasswordInput, Portrait, Radio, Select, Spinner, Stat, StatusBadge, Stepper, TextInput, cx } from '../components/ui';

function defaultCharacterId(account: Account): string {
  if (!account.characters.length) return '';
  if (account.general.autoCharSelect === 'higher') return [...account.characters].sort((a, b) => b.level - a.level)[0].id;
  return account.characters[0].id;
}

function ConnectingSteps({ account }: { account: Account }) {
  const progress = (account.loginStep / LOGIN_STEPS.length) * 100;
  return (
    <div className="mx-auto max-w-[440px] py-1">
      <div className="flex items-center gap-3">
        <Spinner className="h-6 w-6 border-accent/30 border-t-accent" />
        <div>
          <div className="text-[14px] font-semibold">{LOGIN_STEPS[account.loginStep - 1] ?? 'Preparing login'}…</div>
          <div className="text-[12px] text-muted">{account.username || 'Account'} · {account.server} · {account.gateway}</div>
        </div>
      </div>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-bg">
        <div className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out" style={{ width: `${progress}%` }} />
      </div>
      <ol className="mt-4 space-y-2">
        {LOGIN_STEPS.map((step, i) => {
          const done = i < account.loginStep;
          const current = i === account.loginStep;
          return (
            <li key={step} className={cx('flex items-center gap-2.5 text-[13px] transition-colors duration-500', done ? 'text-ink' : 'text-faint')}>
              <span className={cx('flex h-4 w-4 items-center justify-center rounded-full border transition-colors duration-500', done ? 'border-accent bg-accent text-white' : 'border-line-2')}>
                {done ? <Check size={10} strokeWidth={3} /> : current ? <Spinner className="h-2.5 w-2.5 border-accent/40 border-t-accent" /> : null}
              </span>
              {step}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function LoginPanel({ account, bottom }: { account: Account; bottom?: boolean }) {
  const { actions } = useHub();
  const [draftChar, setDraftChar] = useState(() => defaultCharacterId(account));
  const connecting = account.connection === 'connecting';
  const online = inGame(account);

  useEffect(() => {
    if (!account.characters.some((c) => c.id === draftChar)) setDraftChar(defaultCharacterId(account));
  }, [account, draftChar]);

  return (
    <div id="login-panel">
      <GroupBox
        title={connecting ? 'Logging in' : bottom ? 'Account login · switch character or log out' : 'Account login'}
        action={<span className="text-[11px] text-muted">{account.server} · {account.gateway}</span>}
        className={cx('transition-shadow duration-500', !bottom && 'shadow-[0_0_0_1px_rgba(47,156,245,0.15)]')}
      >
        {connecting ? (
          <ConnectingSteps account={account} />
        ) : (
          <div className="grid gap-x-6 gap-y-3 md:grid-cols-2">
            <div className="space-y-3">
              <Field label="Username">
                <TextInput
                  value={account.username}
                  onChange={(e) => actions.patch(account.id, { username: e.target.value })}
                  placeholder="Enter account username"
                  autoComplete="off"
                />
              </Field>
              <Field label="Password">
                <PasswordInput value={account.password} onChange={(v) => actions.patch(account.id, { password: v })} placeholder="Password" />
              </Field>
              <Field label="Secondary password" hint="Only for accounts protected by a secondary password">
                <TextInput placeholder="(optional)" autoComplete="off" />
              </Field>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Server">
                  <Select value={account.server} options={SERVERS.map((s) => ({ value: s, label: s }))} onChange={(v) => actions.patch(account.id, { server: v })} />
                </Field>
                <Field label="Gateway">
                  <Select value={account.gateway} options={GATEWAYS.map((g) => ({ value: g, label: g }))} onChange={(v) => actions.patch(account.id, { gateway: v })} />
                </Field>
              </div>
              <Field label="Client version">
                <Select value={account.client} options={CLIENTS.map((c) => ({ value: c, label: c }))} onChange={(v) => actions.patch(account.id, { client: v })} />
              </Field>
              <Field
                label="Character"
                hint={account.characters.length ? 'Known characters on this account' : 'Characters are loaded automatically after the first login'}
              >
                <Select
                  value={draftChar}
                  placeholder={account.characters.length ? 'Select a character' : 'No characters yet'}
                  options={account.characters.map((c) => ({ value: c.id, label: `${c.name} · Lv ${c.level} · ${c.build.split('·')[0].trim()}` }))}
                  onChange={setDraftChar}
                />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 md:col-span-2">
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Checkbox
                  checked={account.general.autoLogin}
                  onChange={(v) => actions.updateGeneral(account.id, { autoLogin: v })}
                  label="Enable automated login"
                />
                <Checkbox
                  checked={account.general.autoStartBot}
                  onChange={(v) => actions.updateGeneral(account.id, { autoStartBot: v })}
                  label="Auto start bot"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {online && (
                  <Button variant="outline" icon={<LogOut size={14} />} onClick={() => actions.logout(account.id)}>
                    Log out
                  </Button>
                )}
                <Button variant="primary" icon={<LogIn size={14} />} onClick={() => actions.login(account.id, draftChar || null)}>
                  {online ? 'Switch character' : 'Log in'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </GroupBox>
    </div>
  );
}

function CharacterOverview({ account, character }: { account: Account; character: Character }) {
  const { actions } = useHub();
  return (
    <section className="mb-4 overflow-hidden rounded-md border border-line bg-panel transition-shadow duration-500 hover:border-line-2">
      <div className="flex flex-col gap-5 p-4 md:flex-row">
        <Portrait src={character.portrait ? `/portraits/${character.portrait}.png` : null} size={124} className="rounded-md" ring="ring-1 ring-line-2" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h2 className="text-[20px] leading-none font-bold">{character.name}</h2>
            <StatusBadge account={account} />
            <span className="text-[13px] text-muted">Lv {character.level} · {character.build}</span>
          </div>
          <div className="mt-1.5 text-[12.5px] text-muted">
            Guild {character.guild || 'none'} · {account.server} / {account.gateway} · {account.client}
          </div>
          <div className="mt-3 grid gap-2 md:grid-cols-3">
            <Bar value={character.hp} max={100} color="bg-ok" label={`HP ${fmt((character.hp / 100) * character.maxHp)} / ${fmt(character.maxHp)}`} />
            <Bar value={character.mp} max={100} color="bg-accent" label={`MP ${fmt((character.mp / 100) * character.maxMp)} / ${fmt(character.maxMp)}`} />
            <Bar value={character.exp} max={100} color="bg-violet" label={`EXP ${character.exp.toFixed(1)}%`} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
            <Stat label="STR" value={fmt(account.str)} />
            <Stat label="INT" value={fmt(account.int)} />
            <Stat label="Gold" value={fmt(account.gold)} />
            <Stat label="SP" value={fmt(account.sp)} />
          </div>
        </div>
        <div className="flex flex-col justify-between gap-3 border-t border-line pt-4 md:w-[232px] md:border-l md:border-t-0 md:pt-0 md:pl-5">
          <div>
            <div className="text-[11px] tracking-wide text-faint uppercase">Activity</div>
            <div className="mt-1 text-[13px] leading-5 text-ink/90">{account.activity}</div>
            <div className="mt-0.5 font-mono text-[11.5px] text-muted">
              {account.bot === 'running' ? `bot running for ${fmtDuration(account.stats.seconds)}` : `bot ${account.bot}`}
            </div>
          </div>
          <div>
            <div className="text-[11px] tracking-wide text-faint uppercase">Training area</div>
            <div className="mt-1 font-mono text-[12.5px] text-sand">
              {account.training.region} · X {account.training.x} Y {account.training.y} · R {account.training.radius}
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => actions.go('training')}>Training</Button>
            <Button size="sm" onClick={() => actions.go('map')}>Map</Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function CharacterSelect({ account }: { account: Account }) {
  const { actions } = useHub();
  return (
    <GroupBox title="Select a character to enter the world" className="mb-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {account.characters.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => actions.selectCharacter(account.id, c.id)}
            className="group flex items-center gap-3 rounded-md border border-line bg-panel-2 p-3 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/60 hover:bg-panel-3 active:scale-[0.99]"
          >
            <Portrait src={c.portrait ? `/portraits/${c.portrait}.png` : null} size={52} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-semibold">{c.name}</div>
              <div className="truncate text-[12px] text-muted">Lv {c.level} · {c.build}</div>
            </div>
            <ChevronRight size={15} className="text-accent-2 opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100" />
          </button>
        ))}
      </div>
    </GroupBox>
  );
}

function SettingsGrid({ account, dimmed }: { account: Account; dimmed?: boolean }) {
  const { actions } = useHub();
  const g = account.general;
  const set = (patch: Partial<typeof g>) => actions.updateGeneral(account.id, patch);
  const online = inGame(account);
  const scrollLogin = () => document.getElementById('login-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  return (
    <div className={cx('grid gap-4 transition-opacity duration-500 lg:grid-cols-2', dimmed && 'opacity-70')}>
      <div className="space-y-4">
        <GroupBox title="Start game">
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              icon={<Monitor size={13} />}
              onClick={() => {
                actions.log(account.id, 'normal', 'Client started: sro_client.exe (' + account.client + ')');
                actions.toast('Silkroad client launched for ' + (account.username || 'account'), 'success');
              }}
            >
              Start Client
            </Button>
            <Button
              size="sm"
              icon={<MonitorSmartphone size={13} />}
              onClick={() => {
                set({ clientless: true });
                actions.log(account.id, 'normal', 'Switched to clientless mode.');
                actions.toast('Clientless mode enabled', 'info');
              }}
            >
              Start Clientless
            </Button>
            <Button size="sm" icon={g.clientVisible ? <Eye size={13} /> : <EyeOff size={13} />} onClick={() => { set({ clientVisible: !g.clientVisible }); actions.toast(g.clientVisible ? 'Client window hidden' : 'Client window shown', 'info'); }}>
              Client Visibility
            </Button>
            <Button
              size="sm"
              icon={<Repeat size={13} />}
              onClick={() => {
                set({ clientless: true });
                actions.log(account.id, 'normal', 'Going clientless - the bot continues without a game window.');
                actions.toast('Went clientless', 'success');
              }}
            >
              Go Clientless
            </Button>
          </div>
          {g.clientless && <p className="mt-3 text-[12px] text-accent-2">Running in clientless mode - no game window is needed.</p>}
        </GroupBox>

        <GroupBox title="Automated login">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Account">
              <div className="flex h-8 items-center rounded-[4px] border border-line bg-panel-2 px-2.5 text-[13px] text-ink/85">
                {account.username || <span className="text-faint">No Selected</span>}
              </div>
            </Field>
            <Field label="Player">
              <Select
                value={account.activeCharacterId ?? ''}
                placeholder={account.characters.length ? 'No Selected' : 'No characters'}
                options={account.characters.map((c) => ({ value: c.id, label: `${c.name} · Lv ${c.level}` }))}
                onChange={(v) => {
                  if (v && online) actions.selectCharacter(account.id, v);
                }}
              />
            </Field>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <Checkbox checked={g.autoLogin} onChange={(v) => set({ autoLogin: v })} label="Enable automated login" />
            <Button size="sm" onClick={scrollLogin}>
              Setup
            </Button>
          </div>
          <Field label="Captcha" className="mt-3">
            <TextInput value={g.captcha} onChange={(e) => set({ captcha: e.target.value })} placeholder="Leave empty unless the login captcha never changes" />
          </Field>
          <div className="mt-3">
            <Checkbox checked={g.staticCaptcha} onChange={(v) => set({ staticCaptcha: v })} label="Enable static captcha solve" hint="Please use this only if the captcha never changes." />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <Checkbox checked={g.loginDelay > 0} onChange={(v) => set({ loginDelay: v ? 10 : 0 })} label="Enable login delay" />
            <Stepper value={g.loginDelay || 10} onChange={(v) => set({ loginDelay: v })} min={1} max={120} suffix="seconds" />
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Checkbox checked={g.autoStartBot} onChange={(v) => set({ autoStartBot: v })} label="Auto start bot" />
            <Checkbox checked={g.autoHideClient} onChange={(v) => set({ autoHideClient: v })} label="Auto Hide Client" />
            <Radio checked={g.autoCharSelect === 'first'} onChange={() => set({ autoCharSelect: 'first' })} name="auto-select" label="Auto Select (First)" />
            <Radio checked={g.autoCharSelect === 'higher'} onChange={() => set({ autoCharSelect: 'higher' })} name="auto-select" label="Auto Select (Higher)" />
            <Radio checked={g.autoCharSelect === 'none'} onChange={() => set({ autoCharSelect: 'none' })} name="auto-select" label="Manual selection" />
          </div>
        </GroupBox>
      </div>

      <div className="space-y-4">
        <GroupBox title="Client settings">
          <Checkbox
            checked={g.stayConnected}
            onChange={(v) => set({ stayConnected: v })}
            label="Stay connected if client exits unexpectedly"
            hint="If the client exits due to a crash, the bot will automatically switch to clientless mode and continue its tasks."
          />
          <div className="mt-3">
            <Checkbox checked={g.clientless} onChange={(v) => set({ clientless: v })} label="Clientless mode" hint="Run without a visible game window. Uses less memory per account." />
          </div>
        </GroupBox>

        <GroupBox title="Bot settings">
          <Checkbox checked={g.autoHideClient} onChange={(v) => set({ autoHideClient: v })} label="Move bot to system tray when minimized" hint="If activated, when the bot is minimized, it will automatically switch to tray mode and continue to run there." />
        </GroupBox>

        <GroupBox title="Server pending">
          <div className="space-y-2.5">
            <Checkbox checked={g.pendingAutoHide} onChange={(v) => set({ pendingAutoHide: v })} label="Auto hide the pending window" />
            <Checkbox checked={g.pendingLogs} onChange={(v) => set({ pendingLogs: v })} label="Enable pending queue logs" />
            <div className="flex items-center gap-2">
              <Checkbox checked={g.pendingNotify} onChange={(v) => set({ pendingNotify: v })} label="Enable queue notification on" />
              <Stepper value={g.pendingAt} onChange={(v) => set({ pendingAt: v })} min={1} max={200} />
              <span className="text-[12px] text-muted">people left</span>
            </div>
            <Button
              size="sm"
              className="mt-1"
              onClick={() => {
                actions.log(account.id, 'normal', 'Pending window toggled.');
                actions.toast('Pending window toggled', 'info');
              }}
            >
              Toggle Pending Window
            </Button>
          </div>
        </GroupBox>
      </div>
    </div>
  );
}

function EngineClientBox() {
  const { state, actions } = useHub();
  const cfg = state.config;
  const [mode, setMode] = useState<string>(cfg?.mode ?? 'demo');
  const [gamePath, setGamePath] = useState(cfg?.gamePath ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (cfg) {
      setMode(cfg.mode);
      setGamePath(cfg.gamePath);
    }
  }, [cfg]);

  const dirty = cfg !== null && (cfg.mode !== mode || cfg.gamePath !== gamePath.trim());

  return (
    <GroupBox title="Engine · Game client" className="mb-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Mode" hint="Demo simulates sessions · Real client injects the DLL into sro_client">
          <Select
            value={mode}
            onChange={setMode}
            options={[
              { value: 'demo', label: 'Demo (simulation)' },
              { value: 'injected', label: 'Real client (injection)' },
            ]}
          />
        </Field>
        <Field label="Client executable" hint="Absolute path, e.g. C:\\Silkroad\\sro_client.exe">
          <TextInput
            value={gamePath}
            onChange={(e) => setGamePath(e.target.value)}
            placeholder="C:\Silkroad\sro_client.exe"
            disabled={mode === 'demo'}
            spellCheck={false}
          />
        </Field>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-[11.5px] leading-4 text-faint">
          {mode === 'injected'
            ? 'The engine launches the client suspended, injects silkroad_inject.dll and drives it over a local pipe — no proxy, no disconnect.'
            : 'Demo mode runs simulated sessions so the UI can be tested without the game.'}
        </p>
        <Button
          size="sm"
          variant="primary"
          disabled={!dirty || saving}
          onClick={() => {
            setSaving(true);
            actions.saveConfig({ mode: mode as 'demo' | 'injected', gamePath: gamePath.trim() });
            actions.toast(mode === 'injected' ? 'Engine set to real client mode' : 'Engine set to demo mode', 'success');
            setTimeout(() => setSaving(false), 400);
          }}
        >
          {dirty ? 'Save engine settings' : 'Saved'}
        </Button>
      </div>
    </GroupBox>
  );
}

export function GeneralPage({ account }: { account: Account }) {
  const character = getCharacter(account);
  const connecting = account.connection === 'connecting';
  const online = account.connection === 'online';

  return (
    <PageShell
      account={account}
      page={PAGE_BY_KEY.general}
      right={
        character ? (
          <StatusBadge account={account} />
        ) : (
          <span className="text-[12px] text-muted">
            {online ? 'Character selection' : 'Not in game'} · <span className="text-sand">{account.server}</span>
          </span>
        )
      }
    >
      <EngineClientBox />
      {!online || connecting ? (
        <>
          <LoginPanel account={account} />
          <div className="mt-4">
            <SettingsGrid account={account} dimmed />
          </div>
        </>
      ) : (
        <>
          {character ? <CharacterOverview account={account} character={character} /> : <CharacterSelect account={account} />}
          <SettingsGrid account={account} />
          <div className="mt-4">
            <LoginPanel account={account} bottom />
          </div>
        </>
      )}
    </PageShell>
  );
}
