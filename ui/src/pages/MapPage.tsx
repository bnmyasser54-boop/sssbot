import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Crosshair, LocateFixed } from 'lucide-react';
import type { Account } from '../types';
import { MOBS_BY_REGION, PAGE_BY_KEY, TRAINING_AREAS, type Mob } from '../data/mock';
import { currentPosition, getCharacter, hashString, inGame, regionOf } from '../lib/hub';
import { useHub } from '../store/hub';
import { PageShell } from '../components/PageShell';
import { Button, GroupBox, Stepper, cx } from '../components/ui';

const WORLD_RANGE = 650;

interface Entity {
  wx: number;
  wy: number;
  tx: number;
  ty: number;
  mob: Mob;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createEntities(account: Account, region: { x: number; y: number }, radius: number): Entity[] {
  const rnd = mulberry32(hashString(`${account.id}:${account.training.region}`));
  const mobs = MOBS_BY_REGION[account.training.region] ?? MOBS_BY_REGION.Donwhang;
  return Array.from({ length: 14 }, (_, i) => {
    const angle = rnd() * Math.PI * 2;
    const dist = 40 + rnd() * radius * 3.2;
    const wx = Math.round(region.x + Math.cos(angle) * dist);
    const wy = Math.round(region.y + Math.sin(angle) * dist);
    return { wx, wy, tx: wx, ty: wy, mob: mobs[i % mobs.length] };
  });
}

const MOB_COLOR = { normal: '#e5484d', champion: '#e9a23b', giant: '#ff7a45', unique: '#a56ef5' } as const;

function MapCanvas({ account, entities, onPick }: { account: Account; entities: Entity[]; onPick: (x: number, y: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const hoverRef = useRef<{ sx: number; sy: number } | null>(null);
  const worldRef = useRef<(sx: number, sy: number) => { x: number; y: number }>(() => ({ x: 0, y: 0 }));
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const [size, setSize] = useState(0);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  const training = account.training;
  const region = regionOf(account);
  const pos = currentPosition(account);
  const characterName = getCharacter(account)?.name ?? 'Player';
  const partyCount = account.party.length;

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setImage(img);
    };
    img.src = '/maps/donwhang.jpg';
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => setSize(Math.floor(el.clientWidth));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size < 40) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const half = size / 2;
    const toScreen = (wx: number, wy: number) => ({
      sx: half + ((wx - region.x) / WORLD_RANGE) * half,
      sy: half + ((wy - region.y) / WORLD_RANGE) * half,
    });
    worldRef.current = (sx, sy) => ({
      x: Math.round(region.x + ((sx - half) / half) * WORLD_RANGE),
      y: Math.round(region.y + ((sy - half) / half) * WORLD_RANGE),
    });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobs = entities.map((e) => ({ ...e }));
    let raf = 0;
    const start = performance.now();
    let last = start;

    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const time = (now - start) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      if (image) {
        ctx.globalAlpha = 0.42;
        ctx.drawImage(image, 0, 0, size, size);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#141416';
        ctx.fillRect(0, 0, size, size);
      }
      const vignette = ctx.createRadialGradient(half, half, size * 0.15, half, half, size * 0.8);
      vignette.addColorStop(0, 'rgba(14,14,15,0)');
      vignette.addColorStop(1, 'rgba(14,14,15,0.94)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = "rgba(255,255,255,0.09)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 12; i++) {
        const p = (size / 12) * i + 0.5;
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
      }
      ctx.stroke();

      const centre = toScreen(training.x, training.y);
      const radiusPx = Math.max(6, (training.radius / WORLD_RANGE) * half);
      ctx.fillStyle = 'rgba(47,156,245,0.10)';
      ctx.beginPath();
      ctx.arc(centre.sx, centre.sy, radiusPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = reduce ? 0 : -time * 10;
      ctx.strokeStyle = 'rgba(98,180,255,0.95)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centre.sx, centre.sy, radiusPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(98,180,255,0.95)';
      ctx.fillText(`TRAINING AREA  R${training.radius}`, centre.sx, Math.min(size - 8, centre.sy + radiusPx + 14));

      for (const m of mobs) {
        if (!reduce) {
          const dx = m.tx - m.wx;
          const dy = m.ty - m.wy;
          const d = Math.hypot(dx, dy);
          if (d < 4) {
            const a = Math.random() * Math.PI * 2;
            const dist = Math.random() * training.radius * 2.2;
            m.tx = training.x + Math.cos(a) * dist;
            m.ty = training.y + Math.sin(a) * dist;
          } else {
            const sp = 14 * dt;
            m.wx += (dx / d) * sp;
            m.wy += (dy / d) * sp;
          }
        }
        const s = toScreen(m.wx, m.wy);
        ctx.fillStyle = MOB_COLOR[m.mob.type];
        if (m.mob.type === 'unique') {
          ctx.save();
          ctx.translate(s.sx, s.sy);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-4, -4, 8, 8);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(s.sx, s.sy, m.mob.type === 'giant' ? 4.5 : m.mob.type === 'champion' ? 3.8 : 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (let i = 0; i < partyCount; i++) {
        const a = (reduce ? 0 : time * 0.08) + i * 1.7;
        const d = 40 + i * 14;
        const s = toScreen(pos.x + Math.cos(a) * d, pos.y + Math.sin(a) * d);
        ctx.fillStyle = '#2fb368';
        ctx.beginPath();
        ctx.arc(s.sx, s.sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      const p = toScreen(pos.x, pos.y);
      if (!reduce) {
        const pulse = (time % 2.4) / 2.4;
        ctx.strokeStyle = `rgba(98,180,255,${(1 - pulse).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 6 + pulse * 18, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2f9cf5';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 11px "Manrope", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(237,237,242,0.95)';
      ctx.fillText(characterName, p.sx + 10, p.sy + 4);

      const h = hoverRef.current;
      if (h) {
        ctx.strokeStyle = 'rgba(202,179,139,0.7)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(h.sx, 0);
        ctx.lineTo(h.sx, size);
        ctx.moveTo(0, h.sy);
        ctx.lineTo(size, h.sy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, training.x, training.y, training.radius, region.x, region.y, pos.x, pos.y, image, entities, partyCount, characterName]);

  const pointFromEvent = (e: MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    return { sx, sy, ...worldRef.current(sx, sy) };
  };

  return (
    <div ref={wrapRef} className="relative w-full overflow-hidden rounded-md border border-line bg-bg" style={{ aspectRatio: '1 / 1' }}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full cursor-crosshair"
        onMouseMove={(e) => {
          const p = pointFromEvent(e);
          hoverRef.current = { sx: p.sx, sy: p.sy };
          setHover({ x: p.x, y: p.y });
        }}
        onMouseLeave={() => {
          hoverRef.current = null;
          setHover(null);
        }}
        onClick={(e) => {
          const p = pointFromEvent(e);
          onPickRef.current(p.x, p.y);
        }}
      />
      <div className="pointer-events-none absolute top-2 left-2 rounded bg-bg/75 px-2 py-1 font-mono text-[11px] text-ink/85 backdrop-blur-sm">
        {region.region} · {region.name}
      </div>
      <div className="pointer-events-none absolute right-2 bottom-2 rounded bg-bg/75 px-2 py-1 font-mono text-[11px] text-muted backdrop-blur-sm">
        {hover ? (
          <>
            X <span className="text-ink">{hover.x}</span> · Y <span className="text-ink">{hover.y}</span> · click to set
          </>
        ) : (
          'Click the map to set the training centre'
        )}
      </div>
    </div>
  );
}

export function MapPage({ account }: { account: Account }) {
  const { actions } = useHub();
  const t = account.training;
  const region = regionOf(account);
  const pos = currentPosition(account);
  const entities = useMemo(() => createEntities(account, region, t.radius), [account, region.x, region.y, t.radius]);
  const ready = inGame(account);

  const nearby = useMemo(
    () =>
      entities
        .map((e) => ({ ...e, distance: Math.round(Math.hypot(e.wx - pos.x, e.wy - pos.y)) }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 7),
    [entities, pos.x, pos.y],
  );

  const pick = (x: number, y: number) => {
    actions.updateTraining(account.id, { x, y });
    actions.log(account.id, 'normal', `Training area set from minimap: X: ${x} Y: ${y} Radius: ${t.radius}`);
    actions.toast(`Training centre moved to X ${x} · Y ${y}`, 'success');
  };

  const loadArea = (area: (typeof TRAINING_AREAS)[number]) => {
    actions.updateTraining(account.id, { region: area.region, x: area.x, y: area.y, radius: area.radius });
    actions.log(account.id, 'normal', `Training area loaded: ${area.name} (${area.region}) X: ${area.x} Y: ${area.y} Radius: ${area.radius}`);
    actions.toast(`${area.name} loaded`, 'success');
  };

  return (
    <PageShell
      account={account}
      page={PAGE_BY_KEY.map}
      right={
        <span className="rounded-md border border-line bg-panel px-2.5 py-1.5 font-mono text-[12px] text-muted">
          Position <span className="text-ink/85">X {pos.x} · Y {pos.y}</span>
        </span>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <GroupBox title="Minimap" action={<span className="text-[11px] text-muted">{region.region}</span>} bodyClassName="p-3">
          <MapCanvas account={account} entities={entities} onPick={pick} />
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="font-mono text-[12.5px] text-sand">
              X {t.x} · Y {t.y} · R {t.radius}
            </div>
            <span className="flex items-center gap-2 text-[12.5px] text-muted">
              Radius
              <Stepper value={t.radius} onChange={(radius) => actions.updateTraining(account.id, { radius })} min={10} max={300} step={5} />
            </span>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button
                size="sm"
                icon={<LocateFixed size={13} />}
                onClick={() => {
                  actions.updateTraining(account.id, { x: pos.x, y: pos.y });
                  actions.log(account.id, 'normal', `Training area set to current position: X: ${pos.x} Y: ${pos.y}`);
                  actions.toast('Area set to the current position', 'success');
                }}
              >
                Use current position
              </Button>
              <Button
                size="sm"
                variant="violet"
                icon={<Crosshair size={13} />}
                disabled={!ready || account.bot !== 'stopped'}
                title={!ready ? 'Log in to set an area' : 'Set the area to the current position and start the bot'}
                onClick={() => actions.setAreaAndStart(account.id)}
              >
                Set Area + Start
              </Button>
            </div>
          </div>
        </GroupBox>

        <div className="space-y-4">
          <GroupBox title="Training areas" bodyClassName="p-2">
            {TRAINING_AREAS.map((area) => {
              const loaded = area.region === t.region;
              return (
                <div key={area.id} className="flex items-center gap-3 rounded-md px-2 py-2 transition-colors duration-300 hover:bg-white/[0.03]">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium">{area.name}</div>
                    <div className="truncate text-[11.5px] text-muted">
                      {area.region} · {area.mob} · Lv {area.mobLevel}
                    </div>
                  </div>
                  <Button size="sm" variant={loaded ? 'outline' : 'default'} onClick={() => loadArea(area)}>
                    {loaded ? 'Loaded' : 'Load'}
                  </Button>
                </div>
              );
            })}
          </GroupBox>

          <GroupBox title="Nearby entities" bodyClassName="p-2">
            {nearby.map((e, i) => (
              <div key={`${e.mob.name}-${i}`} className="flex items-center gap-2.5 px-2 py-1.5 text-[12.5px]">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: MOB_COLOR[e.mob.type] }} />
                <span className="flex-1 truncate text-ink/85">{e.mob.name}</span>
                <span className="text-muted">Lv {e.mob.level}</span>
                <span className="w-14 text-right font-mono text-[11.5px] tabular-nums text-muted">{e.distance} m</span>
              </div>
            ))}
          </GroupBox>

          <GroupBox title="Legend" bodyClassName="p-3">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px] text-muted">
              {([
                ['#ffffff', 'You'],
                ['#2fb368', 'Party member'],
                ['#e5484d', 'Monster'],
                ['#e9a23b', 'Champion'],
                ['#ff7a45', 'Giant'],
                ['#a56ef5', 'Unique'],
              ] as const).map(([color, label]) => (
                <span key={label} className={cx('flex items-center gap-2')}>
                  <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                  {label}
                </span>
              ))}
            </div>
          </GroupBox>
        </div>
      </div>
    </PageShell>
  );
}
