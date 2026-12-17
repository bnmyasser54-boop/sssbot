import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { cls } from '../lib/format';
import { send } from '../lib/ws';
import { useStore } from '../state/store';
import { IconClose, IconPlus, IconUser } from './icons';

const SERVER_SUGGESTIONS = ['Zenger Online', 'iSRO (International)', 'TRSRO', 'Custom…'];

export function AddAccountModal() {
  const open = useStore((s) => s.modalOpen);
  const closeModal = useStore((s) => s.closeModal);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [server, setServer] = useState('Zenger Online');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setName('');
      setUsername('');
      setPassword('');
      setServer('Zenger Online');
      setError('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeModal();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeModal]);

  if (!open) return null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Display name is required (this becomes the tab title).');
    if (!username.trim()) return setError('Username is required.');
    if (server === 'Custom…') return setError('Pick a server or type a custom name first.');
    send({ type: 'account.add', name: name.trim(), username: username.trim(), password, server });
    closeModal();
  };

  return (
    <div className="overlay" onMouseDown={closeModal}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Add account" onMouseDown={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div className="modal-title">
            <span className="modal-icon">
              <IconUser width={16} height={16} />
            </span>
            <div>
              <h2>Add account</h2>
              <p className="muted">Each account gets its own tab in the hub.</p>
            </div>
          </div>
          <button className="btn btn-icon" onClick={closeModal} aria-label="Close">
            <IconClose width={14} height={14} />
          </button>
        </header>

        <form onSubmit={submit} className="modal-body">
          <label className="field">
            <span>Display name (tab title)</span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Blade Farm"
              maxLength={32}
            />
          </label>

          <div className="field-row">
            <label className="field">
              <span>Username</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="account login"
                autoComplete="off"
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </label>
          </div>

          <label className="field">
            <span>Server</span>
            <input
              list="server-suggestions"
              value={server}
              onChange={(e) => setServer(e.target.value)}
              placeholder="Zenger Online"
            />
            <datalist id="server-suggestions">
              {SERVER_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>

          <p className="hint">🔒 Passwords are stored only in <code>engine/data</code> on this PC — never sent anywhere.</p>

          {error && <div className="form-error">{error}</div>}

          <footer className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={closeModal}>
              Cancel
            </button>
            <button type="submit" className={cls('btn', 'btn-primary')}>
              <IconPlus width={13} height={13} /> Add account
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
