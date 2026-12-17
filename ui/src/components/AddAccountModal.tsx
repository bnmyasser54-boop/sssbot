import { AnimatePresence, motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { send } from '../lib/ws';
import { useHub } from '../store/hub';
import { Button, Field, PasswordInput, Select, TextInput } from './ui';

const SERVER_OPTIONS = [
  { value: 'Zenger Online', label: 'Zenger Online (ISRO · Rigid)' },
  { value: 'iSRO (International)', label: 'iSRO (International)' },
  { value: 'TRSRO', label: 'TRSRO (Turkey)' },
  { value: 'Custom', label: 'Custom server…' },
];

export function AddAccountModal() {
  const { state, actions } = useHub();
  const open = state.addOpen;

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [server, setServer] = useState('Zenger Online');
  const [customServer, setCustomServer] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setName('');
      setUsername('');
      setPassword('');
      setServer('Zenger Online');
      setCustomServer('');
      setError('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && actions.closeAdd();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, actions]);

  const submit = () => {
    const finalServer = server === 'Custom' ? customServer.trim() : server;
    if (!name.trim()) return setError('Display name is required — it becomes the tab title.');
    if (!username.trim()) return setError('Username is required.');
    if (!finalServer) return setError('Enter a server name.');
    send({ type: 'account.add', name: name.trim(), username: username.trim(), password, server: finalServer });
    actions.closeAdd();
    actions.toast(`Adding "${name.trim()}" to the hub…`, 'info');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="add-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={actions.closeAdd}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Add account"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[440px] overflow-hidden rounded-lg border border-line bg-panel shadow-[0_24px_64px_-16px_rgba(0,0,0,0.9)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line bg-panel-2 px-5 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent/15 text-accent-2">
                  <Plus size={15} />
                </span>
                <div>
                  <div className="text-[13.5px] font-bold text-ink">Add account</div>
                  <div className="text-[11.5px] text-muted">Each account gets its own tab in the hub</div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={actions.closeAdd}
                className="flex h-7 w-7 items-center justify-center rounded-md text-faint transition-colors hover:bg-white/[0.06] hover:text-ink"
              >
                <X size={14} />
              </button>
            </div>

            <div className="flex flex-col gap-4 px-5 py-4">
              <Field label="Display name (tab title)" hint="Only used inside the hub — not your login name.">
                <TextInput
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Blade Farm"
                  maxLength={32}
                  onKeyDown={(e) => e.key === 'Enter' && submit()}
                />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Username">
                  <TextInput
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="account login"
                    autoComplete="off"
                  />
                </Field>
                <Field label="Password" hint="Stored locally only.">
                  <PasswordInput value={password} onChange={setPassword} placeholder="••••••••" />
                </Field>
              </div>

              <Field label="Server">
                <Select value={server} onChange={setServer} options={SERVER_OPTIONS} />
                {server === 'Custom' && (
                  <div className="mt-2">
                    <TextInput
                      value={customServer}
                      onChange={(e) => setCustomServer(e.target.value)}
                      placeholder="Server name"
                    />
                  </div>
                )}
              </Field>

              {error && (
                <div className="rounded-[5px] border border-bad/40 bg-bad/10 px-3 py-2 text-[12.5px] text-[#ff8f94]">
                  {error}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-line bg-panel-2 px-5 py-3">
              <Button variant="ghost" onClick={actions.closeAdd}>
                Cancel
              </Button>
              <Button variant="primary" icon={<Plus size={14} />} onClick={submit}>
                Add account
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
