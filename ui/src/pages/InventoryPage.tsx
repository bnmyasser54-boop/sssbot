import { useState } from 'react';
import { ArrowUp, CircleDot, Coins, Crosshair, Diamond, FlaskConical, FlaskRound, Gem, HardHat, ScrollText, Shirt, Shield, Swords, Ticket, Trash2, Wand, Warehouse, type LucideIcon } from 'lucide-react';
import type { Account, ItemIcon } from '../types';
import { PAGE_BY_KEY, RARITY } from '../data/mock';
import { fmt, fmtCompact } from '../lib/format';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Bar, Button, GroupBox, Stat, cx } from '../components/ui';

const ICONS: Record<ItemIcon, LucideIcon> = {
  sword: Swords,
  spear: Wand,
  bow: Crosshair,
  shield: Shield,
  armor: Shirt,
  helm: HardHat,
  potion: FlaskConical,
  scroll: ScrollText,
  gem: Gem,
  stone: Diamond,
  elixir: FlaskRound,
  arrow: ArrowUp,
  ring: CircleDot,
  ticket: Ticket,
};

const SLOTS = 40;

export function InventoryPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const [selectedId, setSelectedId] = useState<string | null>(account.inventory[0]?.id ?? null);
  const selected = account.inventory.find((i) => i.id === selectedId) ?? account.inventory[0] ?? null;
  const slots = Array.from({ length: SLOTS }, (_, i) => account.inventory[i] ?? null);
  const totalValue = account.inventory.reduce((sum, i) => sum + i.value * i.qty, 0);

  return (
    <PageShell
      account={account}
      page={PAGE_BY_KEY.inventory}
      right={
        <div className="flex gap-5">
          <Stat label="Slots" value={`${account.inventory.length} / ${SLOTS}`} />
          <Stat label="Gold" value={fmt(account.gold)} />
          <Stat label="Inventory value" value={fmtCompact(totalValue)} />
        </div>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <GroupBox title="Inventory" bodyClassName="p-3">
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-5 xl:grid-cols-8">
            {slots.map((item, i) => {
              if (!item) return <div key={`empty-${i}`} className="aspect-square rounded-md border border-dashed border-line/80 bg-bg/60" />;
              const rarity = RARITY[item.rarity];
              const Icon = ICONS[item.icon];
              const isSelected = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={`${item.name}${item.plus ? ` +${item.plus}` : ''}`}
                  onClick={() => setSelectedId(item.id)}
                  className={cx(
                    'relative flex aspect-square items-center justify-center rounded-md border bg-panel-2 transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98]',
                    rarity.border,
                    rarity.glow,
                    isSelected ? 'ring-2 ring-accent ring-offset-1 ring-offset-panel' : 'hover:border-line-2',
                  )}
                >
                  <Icon size={22} className={cx('transition-transform duration-300', rarity.text, isSelected && 'scale-110')} />
                  {item.plus ? (
                    <span className="absolute top-0.5 left-1 font-mono text-[10px] font-semibold text-sand">+{item.plus}</span>
                  ) : null}
                  {item.qty > 1 && (
                    <span className="absolute right-1 bottom-0.5 font-mono text-[10px] text-ink/90 [text-shadow:0_1px_2px_#000]">{item.qty}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-5 text-[12px] text-muted">
            <span className="flex items-center gap-1.5">
              <Coins size={13} className="text-warn" /> Gold <span className="font-mono text-ink tabular-nums">{fmt(account.gold)}</span>
            </span>
            <span>
              {account.inventory.filter((i) => i.rarity !== 'common').length} rare or better items
            </span>
          </div>
        </GroupBox>

        <GroupBox title="Item properties">
          {selected ? (
            <div>
              <div className="flex items-start gap-3">
                <div className={cx('flex h-14 w-14 shrink-0 items-center justify-center rounded-md border bg-panel-2', RARITY[selected.rarity].border, RARITY[selected.rarity].glow)}>
                  {(() => {
                    const Icon = ICONS[selected.icon];
                    return <Icon size={24} className={RARITY[selected.rarity].text} />;
                  })()}
                </div>
                <div className="min-w-0">
                  <div className={cx('text-[14.5px] leading-tight font-semibold', RARITY[selected.rarity].text)}>
                    {selected.name}
                    {selected.plus ? <span className="ml-1 text-sand">+{selected.plus}</span> : null}
                  </div>
                  <div className="mt-1 text-[12px] text-muted">
                    {selected.degree ? `${RARITY[selected.rarity].label} · ${selected.degree}°` : RARITY[selected.rarity].label} · {selected.kind}
                  </div>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
                <div>
                  <dt className="text-faint">Quantity</dt>
                  <dd className="font-mono text-ink tabular-nums">{selected.qty}</dd>
                </div>
                <div>
                  <dt className="text-faint">Value</dt>
                  <dd className="font-mono text-ink tabular-nums">{fmt(selected.value)} gold</dd>
                </div>
                <div className="col-span-2">
                  <dt className="mb-1 text-faint">Durability</dt>
                  <dd>
                    <Bar value={selected.durability} max={100} color={selected.durability > 60 ? 'bg-ok' : selected.durability > 30 ? 'bg-warn' : 'bg-bad'} label={`${selected.durability}%`} />
                  </dd>
                </div>
              </dl>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant="danger"
                  icon={<Trash2 size={13} />}
                  onClick={() => {
                    actions.removeItem(account.id, selected.id);
                    actions.log(account.id, 'normal', `Dropped ${selected.name}.`);
                    actions.toast(`${selected.name} dropped`, 'warning');
                    setSelectedId(null);
                  }}
                >
                  Drop
                </Button>
                <Button
                  size="sm"
                  icon={<Warehouse size={13} />}
                  onClick={() => {
                    actions.log(account.id, 'normal', `${selected.name} moved to storage.`);
                    actions.toast(`${selected.name} moved to storage`, 'success');
                  }}
                >
                  Store
                </Button>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-[12.5px] text-muted">Select an item to see its properties.</div>
          )}
        </GroupBox>
      </div>
    </PageShell>
  );
}
