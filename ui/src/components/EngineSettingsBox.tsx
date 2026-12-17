import { useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { useHub } from '../store/hub';
import { Button, Field, GroupBox, Select, TextInput } from './ui';

/** True when running inside the Tauri desktop shell (not plain browser dev). */
const isTauri =
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/**
 * Engine-level settings (shown on All Accounts and on each account's General
 * page): demo simulation vs real injected client + path to sro_client.exe.
 */
export function EngineSettingsBox({ className }: { className?: string }) {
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
          label="Mode"
          hint={
            mode === 'injected'
              ? 'Launches the client, injects the DLL and drives it — no proxy, no disconnect'
              : 'Simulated sessions so the UI can be tested without the game'
          }
        >
          <Select
            value={mode}
            onChange={setMode}
            options={[
              { value: 'demo', label: 'Demo (simulation)' },
              { value: 'injected', label: 'Real client (injection)' },
            ]}
          />
        </Field>
        <Field
          label="Client executable"
          hint={
            mode === 'demo'
              ? 'Only used in real-client mode, e.g. C:\\Silkroad\\sro_client.exe'
              : 'Full path to sro_client.exe — use Browse to pick it'
          }
        >
          <div className="flex gap-2">
            <TextInput
              className="min-w-0 flex-1"
              value={gamePath}
              onChange={(e) => setGamePath(e.target.value)}
              placeholder="C:\Silkroad\sro_client.exe"
              disabled={mode === 'demo'}
              spellCheck={false}
            />
            {isTauri && (
              <Button
                size="sm"
                variant="outline"
                icon={<FolderOpen size={13} />}
                disabled={mode === 'demo'}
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
        <p className="text-[11.5px] leading-4 text-faint">
          {mode === 'injected'
            ? 'Start any account after saving — the engine opens the client suspended, injects silkroad_inject.dll and follows the login until the character enters the world.'
            : 'Demo mode runs simulated sessions so the UI can be tested without the game.'}
        </p>
        <Button
          size="sm"
          variant="primary"
          disabled={!dirty || saving}
          onClick={() => {
            setSaving(true);
            actions.saveConfig({
              mode: mode as 'demo' | 'injected',
              gamePath: gamePath.trim(),
            });
            actions.toast(
              mode === 'injected' ? 'Engine set to real client mode' : 'Engine set to demo mode',
              'success',
            );
            setTimeout(() => setSaving(false), 400);
          }}
        >
          {dirty ? 'Save engine settings' : 'Saved'}
        </Button>
      </div>
    </GroupBox>
  );
}
