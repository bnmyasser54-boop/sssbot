import { useState } from 'react';
import { Search, ShoppingCart, PackageOpen, Coins } from 'lucide-react';
import type { Account, ItemsConfig } from '../types';
import { DEGREES, ITEM_FILTER, PAGE_BY_KEY } from '../data/mock';
import { fmt } from '../lib/format';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Button, Checkbox, Field, GroupBox, Select, Stat, Stepper, TextInput, cx } from '../components/ui';

export function ItemsPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const items = account.items;
  const set = (patch: Partial<ItemsConfig>) => actions.updateItems(account.id, patch);
  const [query, setQuery] = useState('');
  const [pickupPet, setPickupPet] = useState(false);
  const filtered = ITEM_FILTER.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()));
  const allowed = Object.values(items.filter).filter(Boolean).length;

  return (
    <PageShell
      account={account}
      page={PAGE_BY_KEY.items}
      right={
        <div className="flex gap-5">
          <Stat label="Allowed" value={`${allowed} / ${ITEM_FILTER.length}`} />
          <Stat label="Pickup delay" value={`${items.pickupDelay} ms`} />
        </div>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <GroupBox title="Pickup settings" action={<PackageOpen size={13} className="text-muted" />}>
            <div className="space-y-2.5">
              <Checkbox checked={items.pickGold} onChange={(pickGold) => set({ pickGold })} label="Pick up gold" />
              <Checkbox checked={items.pickItems} onChange={(pickItems) => set({ pickItems })} label="Pick up items" />
              <Checkbox
                checked={items.onlyFiltered}
                onChange={(onlyFiltered) => set({ onlyFiltered })}
                label="Pick up only filtered items"
                hint="Items that are not allowed in the filter are ignored."
              />
              <Field label="Pick up items of degree at least" className="pt-1">
                <Select value={items.minDegree} onChange={(minDegree) => set({ minDegree })} options={DEGREES.map((d) => ({ value: d, label: d }))} />
              </Field>
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="text-ink/90">Delay between pickups</span>
                <Stepper value={items.pickupDelay} onChange={(pickupDelay) => set({ pickupDelay })} min={0} max={5000} step={100} width="w-16" suffix="ms" />
              </div>
              <Checkbox checked={pickupPet} onChange={setPickupPet} label="Use pickup pet" hint="Loot is transferred to the pet inventory first." />
            </div>
          </GroupBox>

          <GroupBox title="Shopping" action={<ShoppingCart size={13} className="text-muted" />}>
            <div className="space-y-2.5">
              <Checkbox checked={items.buyPotions} onChange={(buyPotions) => set({ buyPotions })} label="Buy HP / MP potions when empty" />
              <Checkbox checked={items.buyAmmo} onChange={(buyAmmo) => set({ buyAmmo })} label="Buy arrows / bolts when empty" />
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="flex items-center gap-1.5 text-ink/90">
                  <Coins size={13} className="text-warn" /> Shopping limit
                </span>
                <Stepper value={items.shopLimit} onChange={(shopLimit) => set({ shopLimit })} min={0} max={50000000} step={500000} width="w-20" />
                <span className="text-muted">gold</span>
              </div>
              <Button
                size="sm"
                className="mt-1"
                onClick={() => {
                  actions.log(account.id, 'normal', `Shopping list saved: ${items.buyPotions ? 'potions' : 'no potions'}, ${items.buyAmmo ? 'ammo' : 'no ammo'}, limit ${fmt(items.shopLimit)} gold.`);
                  actions.toast('Shopping settings saved', 'success');
                }}
              >
                Save shopping list
              </Button>
            </div>
          </GroupBox>
        </div>

        <GroupBox title="Item filter" bodyClassName="p-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-faint" />
              <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search items" className="h-8 pl-8" />
            </div>
            <span className="text-[12px] text-muted">
              {filtered.length} items · <span className="text-ink/80">{fmt(allowed)} allowed</span>
            </span>
          </div>
          <div className="max-h-[560px] overflow-y-auto">
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 z-10 bg-panel-2">
                <tr className="text-[10.5px] tracking-[0.12em] text-faint uppercase">
                  <th className="w-12 px-4 py-2 text-left font-semibold">Pick</th>
                  <th className="px-2 py-2 text-left font-semibold">Item</th>
                  <th className="px-2 py-2 text-left font-semibold">Type</th>
                  <th className="px-4 py-2 text-right font-semibold">Min. value</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((f) => {
                  const on = !!items.filter[f.id];
                  return (
                    <tr key={f.id} className={cx('border-t border-line transition-colors duration-300 hover:bg-white/[0.02]', on ? '' : 'opacity-60')}>
                      <td className="px-4 py-1.5">
                        <Checkbox checked={on} onChange={(v) => set({ filter: { ...items.filter, [f.id]: v } })} label={<span className="sr-only">{f.name}</span>} />
                      </td>
                      <td className={cx('px-2 py-1.5 font-medium', on ? 'text-ink' : 'text-muted')}>{f.name}</td>
                      <td className="px-2 py-1.5 text-muted">{f.type}</td>
                      <td className="px-4 py-1.5 text-right font-mono text-[12px] tabular-nums text-muted">{f.value ? fmt(f.value) : '—'}</td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-muted">
                      No items match “{query}”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </GroupBox>
      </div>
    </PageShell>
  );
}
