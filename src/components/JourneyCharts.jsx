// The charts on Game world → Journey: the ladder players climb, the ladder by sign-up week, the
// first-run funnel and the next-step cards. Plain HTML + CSS, one blue ramp for every magnitude
// (the same ramp as Audience), every number on hover and on the page.
import { useState } from 'react';
import { Pills, n } from './Panels.jsx';

// Sequential blue, light → dark; nothing there stays grey
const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
const EMPTY = '#F1F3F5';
const BAR = '#2370cd';
const BAR_LIGHT = '#cce3fd';
const BAR_MID = '#6aabf1';
const INK = '#1A1A2E';

const pctOf = (a, b) => (b ? Math.round((100 * a) / b) : null);
const pctText = (a, b) => { const p = pctOf(a, b); return p == null ? '—' : `${p}%`; };
const cellColour = share => (share == null || share <= 0 ? EMPTY : RAMP[Math.min(RAMP.length - 1, Math.floor(share * RAMP.length))]);
const cellInk = share => (share != null && share >= 3 / 7 ? '#fff' : INK);
const weekLabel = w => new Date(`${w}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dur = s => (s == null ? '' : s < 120 ? `${s}s` : s < 7200 ? `${Math.round(s / 60)}m` : s < 172800 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`);

/** Wraps a mark; shows `tip` (lines of text) above it on hover or focus. */
function Tip({ tip, children, className = '' }) {
  return (
    <div className={`group relative ${className}`} tabIndex={0}>
      {children}
      <div role="tooltip"
           className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#1A1A2E] px-2.5 py-1.5 text-[11px] leading-snug text-white shadow-lg group-hover:block group-focus:block">
        {[].concat(tip).filter(Boolean).map((l, i) => <div key={i} className={i === 0 ? 'font-bold' : 'text-white/80'}>{l}</div>)}
      </div>
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500">
      {items.map(([colour, label]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: colour }} />{label}
        </span>
      ))}
    </div>
  );
}

function RampKey() {
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
      0%
      <span className="flex h-2.5 overflow-hidden rounded-sm">
        {[EMPTY, ...RAMP].map(c => <span key={c} className="w-4" style={{ background: c }} />)}
      </span>
      100%
    </div>
  );
}

// ── The ladder now ───────────────────────────────────────────────────────────

/** Where players stand now: a funnel of everyone who has reached each rung (or higher), how many
 *  stand on it, and how many climbed from the rung below. The two steps to watch are marked. */
export function RungLadder({ rungs, now }) {
  const at = rungs.map((_, i) => now.find(x => x.rung === i)?.players ?? 0);
  const reached = at.map((_, i) => at.slice(i).reduce((a, b) => a + b, 0));
  const total = reached[0];
  const watch = { 3: 'brings a person in', 5: 'guests become hosts' };
  const step = i => pctText(reached[i], reached[i - 1]);
  // Most sign-ups sit on New, which flattens every bar above it: by default the bars are
  // measured against those who played, with New shown as its own line.
  const [scale, setScale] = useState('played');
  const from = scale === 'played' ? 1 : 0;
  const base = Math.max(1, reached[from]);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Hero label="Players" value={n(total)} sub={`${n(total - at[0])} past New`} />
        <Hero label="2 → 3 Connected" value={step(3)} sub={`${n(reached[3])} of ${n(reached[2])} hooked brought a person in`} watch />
        <Hero label="4 → 5 Host" value={step(5)} sub={`${n(reached[5])} of ${n(reached[4])} in a group became hosts`} watch />
      </div>
      <div className="rounded-xl border border-[#E0E0E0] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-sm font-bold text-[#1A1A2E]">The ladder</div>
            <Pills options={[['played', 'Of those who played'], ['all', 'Of everyone']]} value={scale} onChange={setScale} />
          </div>
          <Legend items={[[BAR, 'Reached this rung or higher'], [BAR_LIGHT, 'Stands on it now']]} />
        </div>
        {from === 1 && (
          <p className="mb-2 text-xs text-gray-500">
            <span className="font-semibold text-gray-600">0 {rungs[0]}:</span> {n(at[0])} signed up and haven't played yet; {n(reached[1])} of {n(total)} ({pctText(reached[1], total)}) have.
          </p>
        )}
        <ul className="flex flex-col">
          {rungs.map((r, i) => i < from ? null : (
            <li key={r}>
              {i > from && (
                <div className="grid grid-cols-[9rem_1fr] items-center gap-3 py-0.5">
                  <span />
                  <span className={`text-[11px] ${watch[i] ? 'font-bold text-[#E8453C]' : 'text-gray-400'}`}>
                    ↓ {step(i)} climbed{watch[i] ? ` · watch: ${watch[i]}` : ''}
                  </span>
                </div>
              )}
              <Tip tip={[`${i} ${r}`, `${n(reached[i])} reached it or higher (${pctText(reached[i], base)} ${from ? 'of those who played' : 'of everyone'})`, `${n(at[i])} stand on it now`]}>
                <div className="grid grid-cols-[9rem_1fr_5.5rem] items-center gap-3 rounded py-1 hover:bg-gray-50">
                  <span className="truncate text-xs font-semibold text-gray-600"><span className="mr-1.5 text-gray-400">{i}</span>{r}</span>
                  <span className="relative h-5 rounded bg-gray-100">
                    {reached[i] > 0 && (
                      <span className="absolute inset-y-0 left-0 rounded" style={{ width: `max(4px, ${(100 * reached[i]) / base}%)`, background: BAR }} />
                    )}
                    {at[i] > 0 && (
                      <span className="absolute inset-y-[5px] left-0 rounded-sm" style={{ width: `max(3px, ${(100 * at[i]) / base}%)`, background: BAR_LIGHT }} />
                    )}
                  </span>
                  <span className="text-right text-xs tabular-nums">
                    <span className="font-bold text-[#1A1A2E]">{n(reached[i])}</span>
                    <span className="ml-1.5 text-gray-400">{pctText(reached[i], base)}</span>
                  </span>
                </div>
              </Tip>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Hero({ label, value, sub, watch }) {
  return (
    <div className={`rounded-xl border bg-white p-4 shadow-sm ${watch ? 'border-[#E8453C]/40' : 'border-[#E0E0E0]'}`}>
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{label}{watch && <span className="ml-1.5 text-[#E8453C]">watch</span>}</div>
      <div className="text-3xl font-extrabold text-[#1A1A2E] tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-gray-400">{sub}</div>
    </div>
  );
}

// ── Heatmaps ─────────────────────────────────────────────────────────────────

/** Weeks down, steps across; each cell is the share of that week's sign-ups who got there. */
function Heatmap({ cols, rows, empty }) {
  if (!rows.length) return <p className="rounded-xl border border-[#E0E0E0] bg-white py-6 text-center text-sm text-gray-400">{empty}</p>;
  const maxBase = Math.max(1, ...rows.map(r => r.base));
  return (
    <div className="overflow-x-auto rounded-xl border border-[#E0E0E0] bg-white p-3">
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: `6rem 6.5rem repeat(${cols.length}, minmax(4.25rem, 1fr))`, minWidth: `${12.5 + cols.length * 4.4}rem` }}>
        <div className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wide text-gray-400">Week of</div>
        <div className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wide text-gray-400">Signed up</div>
        {cols.map(c => <div key={c} className="px-1 pb-1 text-center text-[10px] font-bold uppercase leading-tight tracking-wide text-gray-400">{c}</div>)}
        {rows.map(r => (
          <Row key={r.key} r={r} maxBase={maxBase} />
        ))}
      </div>
    </div>
  );
}

function Row({ r, maxBase }) {
  return (
    <>
      <div className="flex items-center whitespace-nowrap px-1 text-xs font-semibold text-[#1A1A2E]">{weekLabel(r.key)}</div>
      <div className="flex items-center gap-1.5 px-1">
        <span className="h-2 rounded-sm" style={{ width: `${Math.max(3, (52 * r.base) / maxBase)}px`, background: BAR }} />
        <span className="text-xs tabular-nums text-gray-600">{n(r.base)}</span>
      </div>
      {r.cells.map(c => {
        const share = r.base ? c.players / r.base : null;
        return (
          <Tip key={c.key} tip={c.tip}>
            <div className="flex h-10 flex-col items-center justify-center rounded text-xs tabular-nums transition-[outline] hover:outline hover:outline-2 hover:outline-[#1A1A2E]"
                 style={{ background: cellColour(share), color: cellInk(share) }}>
              <span className="font-bold">{share == null ? '—' : `${Math.round(share * 100)}%`}</span>
              {c.sub && <span className="text-[10px] opacity-75">{c.sub}</span>}
            </div>
          </Tip>
        );
      })}
    </>
  );
}

/** The ladder by sign-up week, by day 1, 7 or 30. */
export function CohortHeatmap({ rungs, cohorts }) {
  const [by, setBy] = useState(7);
  const rows = cohorts.map(c => ({
    key: c.week,
    base: c.players,
    cells: [1, 2, 3, 4, 5, 6].map(i => {
      const players = c.reached[i]?.[by] ?? 0;
      return { key: i, players, tip: [`${i} ${rungs[i]} · week of ${weekLabel(c.week)}`, `${n(players)} of ${n(c.players)} by day ${by} (${pctText(players, c.players)})`] };
    }),
  }));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RampKey />
        <Pills options={[[1, 'By day 1'], [7, 'By day 7'], [30, 'By day 30']]} value={by} onChange={setBy} />
      </div>
      <Heatmap cols={rungs.slice(1).map((r, i) => `${i + 1} ${r}`)} rows={rows} empty="No sign-ups in the last 8 weeks" />
    </div>
  );
}

// ── First run ────────────────────────────────────────────────────────────────

/** New players' first session and week: a funnel for all weeks or one week, then every week. */
export function FirstRunCharts({ ftue }) {
  const steps = ftue.steps.filter(st => st.key !== 'signed_up');
  const weeks = ftue.cohorts;
  const [pick, setPick] = useState('all');
  const chosen = pick === 'all' ? weeks : weeks.filter(c => c.week === pick);
  const base = chosen.reduce((a, c) => a + (c.steps.signed_up?.players ?? 0), 0);
  const one = pick === 'all' ? null : chosen[0];
  const funnel = steps.map(st => ({
    ...st,
    players: chosen.reduce((a, c) => a + (c.steps[st.key]?.players ?? 0), 0),
    medianS: one?.steps[st.key]?.medianS ?? null,
  }));
  const rows = weeks.map(c => {
    const b = c.steps.signed_up?.players ?? 0;
    return {
      key: c.week,
      base: b,
      cells: steps.map(st => {
        const v = c.steps[st.key];
        const players = v?.players ?? 0;
        return {
          key: st.key, players, sub: players ? dur(v?.medianS) : '',
          tip: [`${st.label} · week of ${weekLabel(c.week)}`, `${n(players)} of ${n(b)} (${pctText(players, b)})`, players ? `median ${dur(v?.medianS)} after sign-up` : null],
        };
      }),
    };
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-[#E0E0E0] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-[#1A1A2E]">
            {n(base)} signed up{one ? ` in the week of ${weekLabel(one.week)}` : ' in the last 8 weeks'}
          </div>
          <Pills options={[['all', 'All weeks'], ...weeks.map(c => [c.week, weekLabel(c.week)])]} value={pick} onChange={setPick} />
        </div>
        <ul className="flex flex-col gap-1">
          {funnel.map((st, i) => {
            const prev = i ? funnel[i - 1].players : base;
            const lost = prev - st.players;
            return (
              <li key={st.key}>
                <Tip tip={[st.label, `${n(st.players)} of ${n(base)} (${pctText(st.players, base)})`, st.medianS != null ? `median ${dur(st.medianS)} after sign-up` : null]}>
                  <div className="grid grid-cols-[10.5rem_1fr_4.5rem_5rem] items-center gap-3 rounded py-0.5 hover:bg-gray-50">
                    <span className="truncate text-xs font-semibold text-gray-600">{st.label}</span>
                    <span className="h-4 rounded bg-gray-100">
                      {st.players > 0 && <span className="block h-4 rounded" style={{ width: `max(4px, ${(100 * st.players) / Math.max(1, base)}%)`, background: BAR }} />}
                    </span>
                    <span className="text-right text-xs tabular-nums">
                      <span className="font-bold text-[#1A1A2E]">{pctText(st.players, base)}</span>
                      <span className="ml-1 text-gray-400">{n(st.players)}</span>
                    </span>
                    <span className="text-right text-[11px] tabular-nums text-gray-400">
                      {one ? (st.players ? dur(st.medianS) : '') : lost > 0 && prev ? `−${pctText(lost, prev)}` : ''}
                    </span>
                  </div>
                </Tip>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-[11px] text-gray-400">
          {one ? 'Right: median time from sign-up.' : 'Right: lost since the step above. Pick a week to see median times.'}
        </p>
      </div>
      <div className="flex justify-end"><RampKey /></div>
      <Heatmap cols={steps.map(st => st.label)} rows={rows} empty="No sign-ups in the last 8 weeks" />
    </div>
  );
}

// ── Next-step cards ──────────────────────────────────────────────────────────

/** One row per card and placement: shown, with tapped and converted nested inside it. */
export function CardBars({ cards, flag }) {
  if (!cards.length) return <p className="rounded-xl border border-[#E0E0E0] bg-white py-6 text-center text-sm text-gray-400">No cards shown yet</p>;
  const max = Math.max(1, ...cards.map(c => c.shown));
  return (
    <div className="rounded-xl border border-[#E0E0E0] bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Legend items={[[BAR_LIGHT, 'Shown'], [BAR_MID, 'Tapped'], [BAR, 'Converted (step reached within 7 days)']]} />
        <span className="text-[11px] text-gray-400">Rewrite: {n(flag.minShows)}+ shows under {Math.round(flag.tapRate * 100)}% taps</span>
      </div>
      <ul className="flex flex-col gap-1.5">
        {cards.map(c => (
          <li key={`${c.card}|${c.moment}`}>
            <Tip tip={[`${c.card}${c.moment ? ` · ${c.moment}` : ''}`, `Shown ${n(c.shown)}`, `Tapped ${n(c.tapped)} (${pctText(c.tapped, c.shown)})`, `Dismissed ${n(c.dismissed)} (${pctText(c.dismissed, c.shown)})`, `Converted ${n(c.converted)} (${pctText(c.converted, c.shown)})`]}>
              <div className={`grid grid-cols-[minmax(0,13rem)_1fr_9rem] items-center gap-3 rounded px-1 py-1 hover:bg-gray-50 ${c.flagged ? 'bg-red-50' : ''}`}>
                <span className="min-w-0">
                  <span className="block truncate font-mono text-xs text-[#1A1A2E]">{c.card}</span>
                  <span className="flex items-center gap-1.5 text-[11px] text-gray-400">
                    {c.moment || '—'}
                    {c.flagged && <span className="rounded bg-red-600 px-1 font-sans text-[10px] font-bold uppercase text-white">⚠ rewrite</span>}
                  </span>
                </span>
                <span className="relative h-5">
                  <span className="absolute inset-y-0 left-0 rounded" style={{ width: `max(4px, ${(100 * c.shown) / max}%)`, background: BAR_LIGHT }} />
                  {c.tapped > 0 && <span className="absolute inset-y-[3px] left-0 rounded-sm" style={{ width: `max(3px, ${(100 * c.tapped) / max}%)`, background: BAR_MID }} />}
                  {c.converted > 0 && <span className="absolute inset-y-[6px] left-0 rounded-sm" style={{ width: `max(3px, ${(100 * c.converted) / max}%)`, background: BAR }} />}
                </span>
                <span className="grid grid-cols-3 text-right text-[11px] tabular-nums">
                  <span><span className="block font-bold text-[#1A1A2E]">{n(c.shown)}</span><span className="text-gray-400">shown</span></span>
                  <span><span className="block font-bold text-[#1A1A2E]">{pctText(c.tapped, c.shown)}</span><span className="text-gray-400">tap</span></span>
                  <span><span className="block font-bold text-[#1A1A2E]">{pctText(c.converted, c.shown)}</span><span className="text-gray-400">conv</span></span>
                </span>
              </div>
            </Tip>
          </li>
        ))}
      </ul>
    </div>
  );
}
