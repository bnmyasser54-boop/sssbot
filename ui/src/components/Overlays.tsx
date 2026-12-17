import { AnimatePresence, motion } from 'framer-motion';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useEffect } from 'react';
import { useHub } from '../store/hub';
import { accountLabel } from '../lib/hub';
import { cx } from './ui';

export function Toasts() {
  const { state, actions } = useHub();
  return (
    <div className="pointer-events-none fixed top-[92px] right-4 z-40 flex w-[320px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      <AnimatePresence initial={false}>
        {state.toasts.map((toast) => (
          <ToastItem key={toast.id} id={toast.id} text={toast.text} kind={toast.kind} onDismiss={actions.dismissToast} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastItem({
  id,
  text,
  kind,
  onDismiss,
}: {
  id: string;
  text: string;
  kind: 'info' | 'success' | 'warning';
  onDismiss: (id: string) => void;
}) {
  useEffect(() => {
    const t = window.setTimeout(() => onDismiss(id), 3600);
    return () => window.clearTimeout(t);
  }, [id, onDismiss]);
  const Icon = kind === 'success' ? CircleCheck : kind === 'warning' ? CircleAlert : Info;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 28 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 18 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={cx(
        'pointer-events-auto flex items-start gap-2.5 rounded-md border bg-panel-2 px-3 py-2.5 text-[13px] text-ink shadow-[0_12px_32px_-12px_rgba(0,0,0,0.9)]',
        kind === 'success' ? 'border-ok/40' : kind === 'warning' ? 'border-warn/40' : 'border-line-2',
      )}
    >
      <Icon size={15} className={cx('mt-0.5 shrink-0', kind === 'success' ? 'text-ok' : kind === 'warning' ? 'text-warn' : 'text-accent-2')} />
      <span className="min-w-0 flex-1 leading-5">{text}</span>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => onDismiss(id)}
        className="mt-0.5 text-faint transition-colors hover:text-ink"
      >
        <X size={13} />
      </button>
    </motion.div>
  );
}

export function ConfirmDialog() {
  const { state, actions } = useHub();
  const confirm = state.confirm;
  const account = confirm ? state.accounts.find((a) => a.id === confirm.accountId) : null;
  return (
    <AnimatePresence>
      {confirm && account && (
        <motion.div
          key="backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={actions.cancelConfirm}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[400px] rounded-lg border border-line bg-panel shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-line px-5 py-3 text-[13px] font-semibold text-ink/85">Stop and close account</div>
            <div className="px-5 py-4 text-[13.5px] leading-6 text-muted">
              <span className="font-semibold text-ink">{accountLabel(account)}</span> is still running. The bot will be stopped before the tab is closed.
            </div>
            <div className="flex justify-end gap-2 border-t border-line bg-panel-2 px-5 py-3">
              <button
                type="button"
                onClick={actions.cancelConfirm}
                className="h-8 rounded-[5px] border border-line-2 bg-panel-3 px-3.5 text-[13px] font-semibold text-ink transition-all duration-300 hover:border-accent/50 hover:bg-panel-2"
              >
                Cancel
              </button>
              <button
                type="button"
                autoFocus
                onClick={actions.confirmClose}
                className="h-8 rounded-[5px] bg-bad px-3.5 text-[13px] font-semibold text-white transition-all duration-300 hover:bg-[#f05a5f] active:scale-[0.97]"
              >
                Stop & close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
