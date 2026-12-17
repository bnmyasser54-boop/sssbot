import { Check, ChevronDown, Eye, EyeOff, Minus, Plus, UserRound } from 'lucide-react';
import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import type { Account } from '../types';
import { accountStatus } from '../lib/hub';
import { clamp, fmt } from '../lib/format';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** OasisBot-style group box: bordered panel with a centred header strip. */
export function GroupBox({
  title,
  children,
  className,
  action,
  bodyClassName,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <section className={cx('overflow-hidden rounded-md border border-line bg-panel', className)}>
      <header className="relative flex h-8 items-center justify-center border-b border-line bg-panel-2 px-3">
        <h3 className="text-[12.5px] font-medium text-ink/85">{title}</h3>
        {action && <div className="absolute right-2 flex items-center">{action}</div>}
      </header>
      <div className={cx('p-4', bodyClassName)}>{children}</div>
    </section>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  disabled,
  hint,
  className,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx('group flex items-start gap-2.5 select-none', disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer', className)}>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'mt-[2px] flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border transition-all duration-300',
          checked ? 'border-accent bg-accent text-white' : 'border-line-2 bg-panel-2 group-hover:border-accent/70',
        )}
      >
        <Check
          size={12}
          strokeWidth={3}
          className={cx('transition-all duration-300', checked ? 'scale-100 opacity-100' : 'scale-50 opacity-0')}
        />
      </button>
      {(label || hint) && (
        <span className="min-w-0">
          {label && <span className="block text-[13px] leading-5 text-ink/90">{label}</span>}
          {hint && <span className="block text-[12px] leading-4 text-muted">{hint}</span>}
        </span>
      )}
    </label>
  );
}

export function Radio({
  checked,
  onChange,
  label,
  name,
  className,
}: {
  checked: boolean;
  onChange: () => void;
  label: ReactNode;
  name?: string;
  className?: string;
}) {
  return (
    <label className={cx('group flex cursor-pointer items-center gap-2.5 select-none', className)}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      <span
        className={cx(
          'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-all duration-300',
          checked ? 'border-accent' : 'border-line-2 bg-panel-2 group-hover:border-accent/70',
        )}
      >
        <span className={cx('h-2 w-2 rounded-full bg-accent transition-all duration-300', checked ? 'scale-100' : 'scale-0')} />
      </span>
      <span className="text-[13px] leading-5 text-ink/90">{label}</span>
    </label>
  );
}

function StepButton({ onClick, children, label }: { onClick: () => void; children: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-[26px] w-[26px] items-center justify-center rounded-[3px] border border-line-2 bg-panel-3 text-ink/80 transition-all duration-200 hover:border-accent/60 hover:bg-panel-2 hover:text-ink active:scale-95"
    >
      {children}
    </button>
  );
}

/** Bot-style [-] value [+] stepper. */
export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  width = 'w-14',
  suffix,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  width?: string;
  suffix?: string;
  className?: string;
}) {
  return (
    <span className={cx('inline-flex items-center gap-1.5', className)}>
      <StepButton label="Decrease" onClick={() => onChange(Math.max(min, value - step))}>
        <Minus size={12} />
      </StepButton>
      <span
        className={cx(
          'inline-flex h-[26px] items-center justify-center rounded-[3px] border border-line bg-bg px-2 font-mono text-[12px] tabular-nums text-ink',
          width,
        )}
      >
        {fmt(value)}
      </span>
      <StepButton label="Increase" onClick={() => onChange(Math.min(max, value + step))}>
        <Plus size={12} />
      </StepButton>
      {suffix && <span className="ml-0.5 text-[12px] text-muted">{suffix}</span>}
    </span>
  );
}

export const inputClass =
  'h-8 w-full rounded-[4px] border border-line bg-panel-2 px-2.5 text-[13px] text-ink placeholder:text-faint transition-colors duration-300 hover:border-line-2 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20';

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cx(inputClass, className)} />;
}

export function PasswordInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className={cx(inputClass, 'pr-9 font-mono')}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute top-1/2 right-1.5 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-faint transition-colors hover:text-ink"
      >
        {show ? <EyeOff size={13} /> : <Eye size={13} />}
      </button>
    </div>
  );
}

export function Select({
  value,
  onChange,
  options,
  placeholder,
  className,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div className={cx('relative', className)}>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cx(
          inputClass,
          'cursor-pointer appearance-none pr-8 disabled:cursor-not-allowed disabled:opacity-50',
          value === '' && 'text-faint',
        )}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-panel-2 text-ink">
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={13} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted" />
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('block', className)}>
      <span className="mb-1.5 block text-[12px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11.5px] text-faint">{hint}</span>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cx('inline-block h-4 w-4 animate-spin-slow rounded-full border-2 border-white/25 border-t-white', className)}
      aria-hidden="true"
    />
  );
}

type ButtonVariant = 'default' | 'primary' | 'violet' | 'sand' | 'danger' | 'ghost' | 'outline';

const variants: Record<ButtonVariant, string> = {
  default: 'border border-line-2 bg-panel-3 text-ink hover:border-accent/50 hover:bg-panel-2',
  primary: 'bg-accent text-white shadow-[0_6px_18px_-8px_rgba(47,156,245,0.8)] hover:bg-accent-2 hover:text-[#06121f]',
  violet: 'bg-violet text-white shadow-[0_6px_18px_-8px_rgba(106,90,224,0.8)] hover:bg-[#7b6cf0]',
  sand: 'bg-sand text-[#1c1711] shadow-[0_6px_18px_-8px_rgba(202,179,139,0.7)] hover:bg-[#dcc7a4]',
  danger: 'bg-bad text-white shadow-[0_6px_18px_-8px_rgba(229,72,77,0.8)] hover:bg-[#f05a5f]',
  ghost: 'text-muted hover:bg-white/[0.05] hover:text-ink',
  outline: 'border border-accent/50 text-accent-2 hover:bg-accent/10',
};

const sizes = {
  sm: 'h-7 gap-1.5 px-2.5 text-[12px]',
  md: 'h-9 gap-2 px-4 text-[13px]',
  lg: 'h-10 gap-2 px-5 text-[14px]',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: keyof typeof sizes;
  icon?: ReactNode;
  loading?: boolean;
}

export function Button({ variant = 'default', size = 'md', icon, loading, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center rounded-[5px] font-semibold whitespace-nowrap transition-all duration-300 active:scale-[0.97]',
        sizes[size],
        variants[variant],
        (disabled || loading) && 'pointer-events-none opacity-40',
        className,
      )}
    >
      {loading ? <Spinner className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} /> : icon}
      {children}
    </button>
  );
}

export function IconButton({
  className,
  title,
  children,
  onClick,
  size = 'h-7 w-7',
}: {
  className?: string;
  title: string;
  children: ReactNode;
  onClick: () => void;
  size?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cx(
        'flex items-center justify-center rounded-md text-muted transition-all duration-300 hover:bg-white/[0.06] hover:text-ink active:scale-95',
        size,
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Bar({
  value,
  max,
  color = 'bg-accent',
  label,
  className,
}: {
  value: number;
  max: number;
  color?: string;
  label?: ReactNode;
  className?: string;
}) {
  const pct = max > 0 ? clamp((value / max) * 100, 0, 100) : 0;
  return (
    <div className={cx('relative h-[18px] w-full overflow-hidden rounded-[3px] border border-line bg-bg', className)}>
      <div className={cx('h-full transition-[width] duration-700 ease-out', color)} style={{ width: `${pct}%` }} />
      <div className="absolute inset-0 flex items-center justify-center font-mono text-[11px] tabular-nums text-ink [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
        {label ?? `${fmt(value)} / ${fmt(max)}`}
      </div>
    </div>
  );
}

export function StatusBadge({ account, className }: { account: Account; className?: string }) {
  const s = accountStatus(account);
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-[3px] text-[11px] font-semibold tracking-wide whitespace-nowrap uppercase',
        s.border,
        s.bg,
        s.text,
        className,
      )}
    >
      <span className={cx('h-1.5 w-1.5 rounded-full', s.dot, s.key === 'running' && 'animate-pulse-soft')} />
      {s.label}
    </span>
  );
}

export function Portrait({
  src,
  size = 40,
  className,
  ring,
}: {
  src: string | null;
  size?: number;
  className?: string;
  ring?: string;
}) {
  return (
    <div
      className={cx(
        'relative shrink-0 overflow-hidden rounded-md border border-line-2 bg-gradient-to-b from-panel-3 to-bg',
        ring,
        className,
      )}
      style={{ width: size, height: size }}
    >
      {src ? (
        <img src={src} alt="" draggable={false} className="h-full w-full object-cover object-top" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-faint">
          <UserRound size={Math.round(size * 0.5)} />
        </div>
      )}
    </div>
  );
}

export function Stat({ label, value, mono = true, className }: { label: string; value: ReactNode; mono?: boolean; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <div className="text-[11px] tracking-wide text-faint uppercase">{label}</div>
      <div className={cx('truncate text-[14px] font-semibold text-ink', mono && 'font-mono tabular-nums')}>{value}</div>
    </div>
  );
}
