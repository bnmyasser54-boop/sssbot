import { useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { useHub } from '../store/hub';
import { Button, Checkbox, Field, GroupBox, TextInput } from './ui';

/** True when running inside the Tauri desktop shell (not plain browser dev). */
const isTauri =
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/**
 * Engine-level settings (shown on All Accounts and on each account's General
 * page): path to sro_client.exe. Real-client (injection) is the only mode —
 * demo simulation was removed in v0.3.6.
 */
export function EngineSettingsBox({ className }: { className?: string }) {
  const { state, actions } = useHub();
  const cfg = state.config;
  const [gamePath, setGamePath] = useState(cfg?.gamePath ?? '');
  const [plain, setPlain] = useState(cfg?.launchMode === 'plain');
  const [noHooks, setNoHooks] = useState(cfg?.noHooks === true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (cfg) {
      setGamePath(cfg.gamePath);
      setPlain(cfg.launchMode === 'plain');
      setNoHooks(cfg.noHooks === true);
    }
  }, [cfg]);

  const dirty =
    cfg !== null &&
    (cfg.gamePath !== gamePath.trim() ||
      (cfg.launchMode === 'plain') !== plain ||
      (cfg.noHooks === true) !== noHooks);

  const browse = async () => {
    try {
      const picked = await invoke<string | null>('pick_game_exe');
      if (picked) setGamePath(picked);
    } catch (err) {
      console.warn('[ui] file dialog failed:', err);
    }
  };

  return (
    <GroupBox title="Engine · Game client" className={className ?? 'mb-4'}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Client executable"
          hint="Full path to sro_client.exe — use Browse to pick it"
        >
          <div className="flex gap-2">
            <TextInput
              className="min-w-0 flex-1"
              value={gamePath}
              onChange={(e) => setGamePath(e.target.value)}
              placeholder="C:\Silkroad\sro_client.exe"
              spellCheck={false}
            />
            {isTauri && (
              <Button
                size="sm"
                variant="outline"
                icon={<FolderOpen size={13} />}
                onClick={() => void browse()}
                title="Browse for sro_client.exe"
              >
                Browse
              </Button>
            )}
          </div>
        </Field>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
          <Checkbox
            checked={plain}
            onChange={setPlain}
            label="Plain launch (diagnostic)"
            hint="Open the game with no injection — proves the client itself loads"
          />
          <Checkbox
            checked={noHooks}
            onChange={setNoHooks}
            label="DLL without hooks (diagnostic)"
            hint="Inject and connect, but never patch winsock — isolates hook side-effects"
          />
        </div>
        <p className="mt-2 text-[11.5px] leading-4 text-faint">
          Start any account after saving — the engine opens the client, injects
          silkroad_inject.dll and follows the login until the character enters the world.
        </p>
        <Button
          size="sm"
          variant="primary"
          disabled={!dirty || saving}
          onClick={() => {
            setSaving(true);
            actions.saveConfig({
              mode: 'injected',
              gamePath: gamePath.trim(),
              launchMode: plain ? 'plain' : 'inject',
              noHooks,
            });
            actions.toast('Engine settings saved', 'success');
            setTimeout(() => setSaving(false), 400);
          }}
        >
          {dirty ? 'Save engine settings' : 'Saved'}
        </Button>
      </div>
    </GroupBox>
  );
}
