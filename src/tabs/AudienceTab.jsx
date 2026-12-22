// Audience: when people play, where they are, who they are, how newcomers get on, what they
// play and how their sessions go. Real players only (bots, load-test accounts, Google's review
// logins and Play robots are left out; a player's drawer can override that). One filter row
// narrows every section. API: Quizup backend/routes/analytics.js → services/audience.js.

import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { adminFetch, Btn, Spinner } from '../lib/adminUtils.jsx';
import { StatCard, SectionHeading, Table, Pills, n } from '../components/Panels.jsx';

const SECTIONS = ['when', 'where', 'who', 'funnels', 'content', 'sessions', 'features'];
const DAYS = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '12 months']];
const DOW = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const METRICS = [['players', 'Players'], ['opens', 'App opens'], ['games', 'Games'], ['minutes', 'Minutes']];
// Sequential blue, light → dark (dataviz reference ramp); empty cells stay grey
const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
const EMPTY = '#F1F3F5';
const LINE = '#2370cd';

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '—');
const hourLabel = h => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
const dur = s => (s == null ? '—' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`);

function Select({ label, value, onChange, children }) {
  return (
    <label className="flex flex-col gap-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-400">
      {label}
      <select value={value} onChange={e => onChange(e.target.value)}
              className="min-w-[7rem] rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold normal-case tracking-normal text-[#1A1A2E]">
        {children}
      </select>
    </label>
  );
}

function Note({ children }) {
  return <p className="mb-3 text-xs text-gray-400">{children}</p>;
}

function Failed({ what }) {
  return <p className="mb-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">Couldn't load {what}.</p>;
}

/** Horizontal bars with a count and a share; rows: [{ key, label, players }]. */
function BarList({ rows, total, onPick }) {
  const max = Math.max(1, ...rows.map(r => r.players));
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map(r => (
        <li key={r.key}>
          <button type="button" disabled={!onPick} onClick={() => onPick?.(r.key)}
                  className={`grid w-full grid-cols-[minmax(0,9rem)_1fr_3.5rem_2.5rem] items-center gap-2 text-left text-xs ${onPick ? 'hover:bg-gray-50 rounded' : 'cursor-default'}`}>
            <span className="truncate text-gray-600">{r.label}</span>
            <span className="h-3 rounded-sm bg-gray-100">
              {r.players > 0 && <span className="block h-3 rounded-sm" style={{ width: `${(100 * r.players) / max}%`, background: LINE }} />}
            </span>
            <span className="text-right font-bold text-[#1A1A2E]">{n(r.players)}</span>
            <span className="text-right text-gray-400">{pct(r.players, total)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// ── When ──────────────────────────────────────────────────────────────────────

function HeatMap({ grid, metric }) {
  const [hover, setHover] = useState(null);
  const [asTable, setAsTable] = useState(false);
  const cells = useMemo(() => {
    const m = new Map(grid.map(c => [`${c.dow}:${c.hour}`, c]));
    return (d, h) => m.get(`${d}:${h}`) ?? { dow: d, hour: h, players: 0, opens: 0, games: 0, minutes: 0 };
  }, [grid]);
  const max = Math.max(0, ...grid.map(c => c[metric]));
  // A square-root scale, so a few very busy hours don't wash out the rest
  const colour = v => (v <= 0 || max <= 0 ? EMPTY : RAMP[Math.min(RAMP.length - 1, Math.floor(Math.sqrt(v / max) * RAMP.length))]);
  const dayTotal = d => Array.from({ length: 24 }, (_, h) => cells(d, h)[metric]).reduce((a, b) => a + b, 0);
  const hourTotal = h => DOW.reduce((s, [d]) => s + cells(d, h)[metric], 0);
  const dayMax = Math.max(1, ...DOW.map(([d]) => dayTotal(d)));
  const hourMax = Math.max(1, ...Array.from({ length: 24 }, (_, h) => hourTotal(h)));
  const peak = grid.reduce((best, c) => (c[metric] > (best?.[metric] ?? 0) ? c : best), null);
  const dayName = d => DOW.find(x => x[0] === d)[1];
  const totalHint = metric === 'players' ? 'player-hours' : 'total';

  if (asTable) {
    return (
      <div>
        <div className="mb-2 flex justify-end"><Btn onClick={() => setAsTable(false)}>Show the heat map</Btn></div>
        <div className="overflow-x-auto rounded-xl border border-[#E0E0E0] bg-white">
          <table className="text-[11px]">
            <thead><tr className="bg-gray-50 text-gray-500"><th className="px-2 py-1 text-left">Day</th>
              {Array.from({ length: 24 }, (_, h) => <th key={h} className="px-1.5 py-1">{hourLabel(h)}</th>)}</tr></thead>
            <tbody>{DOW.map(([d, label]) => (
              <tr key={d} className="border-t border-gray-100"><td className="px-2 py-1 font-semibold">{label}</td>
                {Array.from({ length: 24 }, (_, h) => <td key={h} className="px-1.5 py-1 text-right">{cells(d, h)[metric] || ''}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#E0E0E0] bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-gray-500">
          {peak ? <>Busiest: <b className="text-[#1A1A2E]">{dayName(peak.dow)} {hourLabel(peak.hour)}–{hourLabel((peak.hour + 1) % 24)}</b> ({n(peak[metric])})</> : 'No activity in this window.'}
        </span>
        <Btn onClick={() => setAsTable(true)}>Show as a table</Btn>
      </div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: '2.5rem repeat(24, minmax(0, 1fr)) 4.5rem' }}
           onMouseLeave={() => setHover(null)}>
        <div />
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} className="text-center text-[9px] text-gray-400">{h % 3 === 0 ? hourLabel(h) : ''}</div>
        ))}
        <div className="pl-2 text-[9px] text-gray-400">{totalHint}</div>
        {DOW.map(([d, label]) => (
          <div key={d} className="contents">
            <div className="flex items-center text-[11px] font-semibold text-gray-500">{label}</div>
            {Array.from({ length: 24 }, (_, h) => {
              const c = cells(d, h);
              const on = hover && hover.dow === d && hover.hour === h;
              return (
                <div key={h} onMouseEnter={() => setHover(c)}
                     className="h-6 rounded-[3px]"
                     style={{ background: colour(c[metric]), outline: on ? '2px solid #1A1A2E' : 'none', outlineOffset: -1 }} />
              );
            })}
            <div className="flex items-center gap-1 pl-2">
              <span className="h-2.5 rounded-sm" style={{ width: `${(100 * dayTotal(d)) / dayMax}%`, maxWidth: '2.5rem', background: LINE }} />
              <span className="text-[10px] text-gray-500">{n(dayTotal(d))}</span>
            </div>
          </div>
        ))}
        <div className="pt-1 text-[9px] text-gray-400">{totalHint}</div>
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} className="flex h-8 items-end justify-center pt-1">
            <span className="w-full rounded-t-sm" style={{ height: `${(100 * hourTotal(h)) / hourMax}%`, background: LINE, minHeight: hourTotal(h) ? 2 : 0 }} />
          </div>
        ))}
        <div />
      </div>
      <div className="mt-3 flex min-h-[1.25rem] flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-gray-600">
          {hover
            ? <><b>{dayName(hover.dow)} {hourLabel(hover.hour)}–{hourLabel((hover.hour + 1) % 24)}</b>: {n(hover.players)} players · {n(hover.opens)} opens · {n(hover.games)} games · {n(hover.minutes)} min</>
            : <span className="text-gray-400">Point at an hour for its numbers.</span>}
        </span>
        <span className="flex items-center gap-1 text-[10px] text-gray-400">
          less {[EMPTY, ...RAMP].map(c => <span key={c} className="h-2.5 w-4 rounded-sm" style={{ background: c }} />)} more
        </span>
      </div>
    </div>
  );
}

function WhenSection({ data, clock, setClock }) {
  const [metric, setMetric] = useState('players');
  const [trend, setTrend] = useState('players');
  const t = data.totals;
  const daily = useMemo(() => {
    // Every day of the window, zeros included, so gaps read as quiet days
    const byDay = new Map(data.daily.map(d => [d.day, d]));
    const out = [];
    const end = new Date(); end.setHours(0, 0, 0, 0);
    for (let i = data.days - 1; i >= 0; i--) {
      const d = new Date(end); d.setDate(end.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      out.push({ players: 0, opens: 0, games: 0, minutes: 0, signups: 0, ...byDay.get(key), day: key });
    }
    return out;
  }, [data]);
  const modes = [['solo', 'Solo'], ['random', 'Quick match'], ['duel', 'Challenges'], ['live', 'Live'], ['room', 'Rooms']];
  return (
    <section className="mb-8">
      <SectionHeading right={<Pills options={[['local', 'Their own time'], ['sydney', 'Sydney time']]} value={clock} onChange={setClock} />}>
        When they play
      </SectionHeading>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Players" value={n(t.players)} sub="did anything in the window" />
        <StatCard label="App opens" value={n(t.opens)} sub={t.players ? `${(t.opens / t.players).toFixed(1)} per player` : null} />
        <StatCard label="Games" value={n(t.games)} sub={modes.filter(([k]) => t[k]).map(([k, l]) => `${l} ${n(t[k])}`).join(' · ') || null} />
        <StatCard label="Time in the app" value={`${n(Math.round(t.minutes / 60))} h`} sub={t.players ? `${Math.round(t.minutes / t.players)} min per player` : null} />
      </div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Pills options={METRICS} value={metric} onChange={setMetric} />
        <span className="text-xs text-gray-400">{clock === 'sydney' ? 'Hours in Sydney time, for timing Live, pushes and deploys.' : "Hours in each player's own time zone."}</span>
      </div>
      <HeatMap grid={data.grid} metric={metric} />
      <div className="mt-4 rounded-xl border border-[#E0E0E0] bg-white p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold text-[#1A1A2E]">Day by day</span>
          <Pills options={[...METRICS, ['signups', 'Sign-ups']]} value={trend} onChange={setTrend} />
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={daily} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="#F0F0F0" vertical={false} />
            <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#9CA3AF' }} tickFormatter={d => d.slice(5)} minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
            <Tooltip contentStyle={{ background: '#fff', border: '1px solid #E0E0E0', borderRadius: 8, fontSize: 12 }}
                     formatter={v => [n(v), [...METRICS, ['signups', 'Sign-ups']].find(m => m[0] === trend)[1]]} />
            <Line type="monotone" dataKey={trend} stroke={LINE} strokeWidth={2} dot={data.days <= 31 ? { r: 3 } : false} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

// ── Where ─────────────────────────────────────────────────────────────────────

function WhereSection({ data, filters, set, countryName }) {
  const total = data.rows.reduce((s, r) => s + r.players, 0);
  const max = Math.max(1, ...data.rows.map(r => r.players));
  const placeLabel = r => {
    if (data.level === 'country') return r.key ? r.label : 'No location';
    if (data.level === 'city') return r.key || 'No city';
    return r.key === '' ? 'Not placed yet' : r.key === '-' ? 'Outside the mapped areas' : r.key;
  };
  const drill = r => {
    if (data.level === 'country' && r.key) set({ cc: r.key, city: '' });
    else if (data.level === 'city' && r.key) set({ city: r.key });
  };
  const crumbs = [['All countries', () => set({ cc: '', city: '' })]];
  if (filters.cc) crumbs.push([countryName(filters.cc), () => set({ city: '' })]);
  if (filters.city) crumbs.push([filters.city, null]);
  return (
    <section className="mb-8">
      <SectionHeading>Where they are</SectionHeading>
      <div className="mb-2 flex flex-wrap items-center gap-1 text-xs">
        {crumbs.map(([label, go], i) => (
          <span key={label} className="flex items-center gap-1">
            {i > 0 && <span className="text-gray-300">›</span>}
            {go && i < crumbs.length - 1
              ? <button type="button" onClick={go} className="font-semibold text-cyan-700 hover:underline">{label}</button>
              : <span className="font-bold text-[#1A1A2E]">{label}</span>}
          </span>
        ))}
        {data.level !== 'zone' && <span className="ml-2 text-gray-400">Tap a row to go in.</span>}
      </div>
      <Table cols={['Place', 'Players', '', 'New', 'Accounts', 'Opens', 'Games', 'Minutes']} empty="Nobody here in this window."
        rows={data.rows.map(r => (
          <tr key={r.key || 'none'} onClick={() => drill(r)}
              className={`border-b border-gray-100 last:border-0 ${data.level !== 'zone' && r.key ? 'cursor-pointer hover:bg-gray-50' : ''}`}>
            <td className="whitespace-nowrap px-4 py-2 font-semibold text-[#1A1A2E]">{placeLabel(r)}</td>
            <td className="whitespace-nowrap px-4 py-2 font-bold">{n(r.players)} <span className="font-normal text-gray-400">{pct(r.players, total)}</span></td>
            <td className="w-32 px-2 py-2">
              <span className="block h-2.5 rounded-sm bg-gray-100">
                {r.players > 0 && <span className="block h-2.5 rounded-sm" style={{ width: `${(100 * r.players) / max}%`, background: LINE }} />}
              </span>
            </td>
            <td className="px-4 py-2">{n(r.new)}</td>
            <td className="px-4 py-2 text-gray-500">{n(r.accounts)}</td>
            <td className="px-4 py-2">{n(r.opens)}</td>
            <td className="px-4 py-2">{n(r.games)}</td>
            <td className="px-4 py-2">{n(r.minutes)}</td>
          </tr>
        ))} />
      <Note>Players = active in the window. Accounts = everyone who lives there. Place is where the player is now, from their last location update; No location = not shared yet.</Note>
    </section>
  );
}

// ── Who ───────────────────────────────────────────────────────────────────────

function WhoSection({ data, set }) {
  const cards = [
    ['age', 'Age', k => set({ age: k })],
    ['tenure', 'Playing for', null],
    ['mode', 'Plays mostly', null],
    ['skill', 'Skill (overall rating)', null],
    ['found', 'How they found KWIZ', null],
    ['signin', 'Signs in with', k => set({ signin: k })],
    ['plus', 'KWIZ+', null],
  ];
  return (
    <section className="mb-8">
      <SectionHeading>Who they are</SectionHeading>
      <Note>The {n(data.total)} players active in the window. Tap an age or sign-in to filter by it. Gender isn't collected.</Note>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {cards.map(([key, title, pick]) => (
          <div key={key} className="rounded-xl border border-[#E0E0E0] bg-white p-4">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">{title}</div>
            <BarList rows={data[key]} total={data.total} onPick={pick} />
          </div>
        ))}
      </div>
    </section>
  );
}

// ── Funnels ───────────────────────────────────────────────────────────────────

function FunnelsSection({ data }) {
  const [first] = data.newcomers;
  return (
    <section className="mb-8">
      <SectionHeading>How newcomers get on</SectionHeading>
      <Note>People who signed up in the window. A "back on day N" step counts only those whose day N has come.</Note>
      <div className="mb-5 rounded-xl border border-[#E0E0E0] bg-white p-4">
        {first.count === 0 ? <p className="text-sm text-gray-400">Nobody signed up in this window.</p> : (
          <ul className="flex flex-col gap-2">
            {data.newcomers.map(s => (
              <li key={s.key} className="grid grid-cols-[minmax(0,13rem)_1fr_7rem] items-center gap-3 text-xs">
                <span className="text-gray-600">{s.label}</span>
                <span className="h-4 rounded-sm bg-gray-100">
                  {s.count > 0 && <span className="block h-4 rounded-sm" style={{ width: `${s.of ? (100 * s.count) / s.of : 0}%`, background: LINE }} />}
                </span>
                <span className="text-right"><b className="text-[#1A1A2E]">{pct(s.count, s.of)}</b> <span className="text-gray-400">{n(s.count)} of {n(s.of)}</span></span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div>
          <div className="mb-2 text-sm font-bold text-[#1A1A2E]">Pushes: sent → opened → played</div>
          <Table cols={['Kind', 'Sent', 'Delivered', 'Opened', 'Played within 2 h']} empty="No pushes in this window."
            rows={data.pushes.map(p => (
              <tr key={p.kind} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-2 font-semibold">{p.kind}</td>
                <td className="px-4 py-2">{n(p.sent)}</td>
                <td className="px-4 py-2">{pct(p.delivered, p.sent)}</td>
                <td className="px-4 py-2">{pct(p.opened, p.sent)}</td>
                <td className="px-4 py-2">{pct(p.played, p.sent)}</td>
              </tr>
            ))} />
        </div>
        <div>
          <div className="mb-2 text-sm font-bold text-[#1A1A2E]">Next-step cards (journey)</div>
          <Table cols={['Card', 'Shown', 'Tapped', 'Did it', 'Dismissed']} empty="No cards shown in this window."
            rows={data.cards.map(c => (
              <tr key={c.card} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-2 font-semibold">{c.card}</td>
                <td className="px-4 py-2">{n(c.shown)}</td>
                <td className="px-4 py-2">{pct(c.tapped, c.shown)}</td>
                <td className="px-4 py-2">{pct(c.converted, c.shown)}</td>
                <td className="px-4 py-2">{pct(c.dismissed, c.shown)}</td>
              </tr>
            ))} />
        </div>
        <div>
          <div className="mb-2 text-sm font-bold text-[#1A1A2E]">Rewarded ads</div>
          <Table cols={['For', 'Watched', 'Players', 'Per player']} empty="No rewarded ads in this window."
            rows={data.ads.map(a => (
              <tr key={a.kind} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-2 font-semibold">{a.kind}</td>
                <td className="px-4 py-2">{n(a.watches)}</td>
                <td className="px-4 py-2">{n(a.players)}</td>
                <td className="px-4 py-2">{a.players ? (a.watches / a.players).toFixed(1) : '—'}</td>
              </tr>
            ))} />
        </div>
      </div>
    </section>
  );
}

// ── Content ───────────────────────────────────────────────────────────────────

function TopicList({ topics, start = 0 }) {
  if (!topics.length) return start ? null : <p className="text-xs text-gray-400">No games.</p>;
  return (
    <ol className="flex flex-col gap-1 text-xs">
      {topics.map((t, i) => (
        <li key={t.topic_id} className="flex items-baseline justify-between gap-2">
          <span className="truncate"><span className="mr-1.5 text-gray-400">{start + i + 1}</span>{t.name}</span>
          <span className="shrink-0 text-gray-500"><b className="text-[#1A1A2E]">{n(t.plays)}</b> · {n(t.players)} pl.</span>
        </li>
      ))}
    </ol>
  );
}

function ContentSection({ data }) {
  const s = data.searches;
  return (
    <section className="mb-8">
      <SectionHeading>What they play</SectionHeading>
      <Note>
        Games over the last {data.reach.games} days{data.reach.games < data.days ? ' (games are kept 90 days)' : ''}, by the player's own clock. Plays count each player in a game.
      </Note>
      <div className="mb-3 rounded-xl border border-[#E0E0E0] bg-white p-4">
        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Top topics</div>
        <div className="grid gap-x-8 md:grid-cols-3">
          {[0, 5, 10].map(i => <TopicList key={i} topics={data.top.slice(i, i + 5)} start={i} />)}
        </div>
      </div>
      <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {data.dayparts.map(d => (
          <div key={d.key} className="rounded-xl border border-[#E0E0E0] bg-white p-4">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">{d.label}</div>
            <TopicList topics={d.topics} />
          </div>
        ))}
      </div>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="text-sm font-bold text-[#1A1A2E]">Topic searches that found nothing</span>
        <span className="text-xs text-gray-500">
          {n(s.searches)} searches in the last {data.reach.searches} days · {pct(s.empty, s.searches)} found nothing · {pct(s.tapped, s.searches)} led to a tap
        </span>
      </div>
      <Table cols={['Searched for', 'Times', 'Players', 'Last']} empty="Every search found something."
        rows={s.nothingFound.map(q => (
          <tr key={q.q} className="border-b border-gray-100 last:border-0">
            <td className="px-4 py-2 font-semibold">{q.q}</td>
            <td className="px-4 py-2">{n(q.searches)}</td>
            <td className="px-4 py-2">{n(q.players)}</td>
            <td className="px-4 py-2 text-gray-500">{new Date(q.last_at).toLocaleDateString()}</td>
          </tr>
        ))} />
      <Note>Candidates for new topics (Library → create).</Note>
    </section>
  );
}

// ── Sessions ──────────────────────────────────────────────────────────────────

const ENTRY = { icon: 'App icon', resume: 'Back from the background', push: 'A push', deep_link: 'A link' };

function SessionsSection({ data }) {
  const s = data.summary;
  const entryRows = data.entries.map(e => ({ key: e.entry, label: ENTRY[e.entry] ?? e.entry, players: e.opens }));
  return (
    <section className="mb-8">
      <SectionHeading>Sessions</SectionHeading>
      <Note>App opens over the last {data.reach} days{data.reach < data.days ? ' (kept 180 days)' : ''}.</Note>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatCard label="Typical session" value={dur(s.median_s)} sub={`a quarter last over ${dur(s.p75_s)}`} />
        <StatCard label="Opens a day" value={s.player_days ? (s.opens / s.player_days).toFixed(1) : '—'} sub="per player, on days they open it" />
        <StatCard label="Screens a session" value={s.avg_screens ?? '—'} />
        <StatCard label="Players" value={n(s.players)} sub={`${n(s.opens)} opens`} />
        <StatCard label="After a crash" value={pct(s.after_crash, s.opens)} sub="opens where the last one crashed" />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="rounded-xl border border-[#E0E0E0] bg-white p-4">
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Opened from</div>
          <BarList rows={entryRows} total={s.opens} />
        </div>
        <Table cols={['App version', 'Players on it now', 'Opens', 'After a crash']} empty="No opens."
          rows={data.versions.map(v => (
            <tr key={v.version} className="border-b border-gray-100 last:border-0">
              <td className="px-4 py-2 font-semibold">{v.version}</td>
              <td className="px-4 py-2">{n(v.players_now)}</td>
              <td className="px-4 py-2">{n(v.opens)}</td>
              <td className={`px-4 py-2 ${v.opens && v.after_crash / v.opens > 0.05 ? 'font-bold text-red-600' : ''}`}>{pct(v.after_crash, v.opens)}</td>
            </tr>
          ))} />
      </div>
    </section>
  );
}

// ── Features ──────────────────────────────────────────────────────────────────

function FeaturesSection({ data }) {
  return (
    <section className="mb-8">
      <SectionHeading>What they use</SectionHeading>
      <Note>Of the {n(data.active)} players active in the window, how many used each part of the game.</Note>
      <Table cols={['Feature', 'Players', 'Of active', 'How much', 'Notes']} empty="Nothing yet."
        rows={data.rows.map(r => (
          <tr key={r.key} className="border-b border-gray-100 last:border-0">
            <td className="px-4 py-2 font-semibold">{r.label}</td>
            <td className="px-4 py-2 font-bold">{n(r.players)}</td>
            <td className="px-4 py-2">{pct(r.players, data.active)}</td>
            <td className="px-4 py-2 text-gray-600">{r.count != null ? `${n(r.count)} ${r.unit}` : ''}</td>
            <td className="px-4 py-2 text-xs text-gray-400">{r.note ?? ''}</td>
          </tr>
        ))} />
    </section>
  );
}

// ── The tab ───────────────────────────────────────────────────────────────────

const NO_FILTERS = { days: 30, cc: '', city: '', age: '', tenure: '', signin: '', version: '' };

export default function AudienceTab({ token }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [clock, setClock] = useState('local');
  const [opts, setOpts] = useState(null);
  const [data, setData] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const set = patch => setFilters(f => ({ ...f, ...patch }));

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v !== '' && v != null) p.set(k, v);
    return p.toString();
  }, [filters]);

  useEffect(() => {
    adminFetch(`/admin/analytics/audience/options${filters.cc ? `?cc=${filters.cc}` : ''}`, {}, token)
      .then(setOpts).catch(() => setOpts(o => o ?? { countries: [], cities: [], versions: [], ages: [] }));
  }, [filters.cc, token]);

  useEffect(() => {
    let gone = false;
    setLoading(true);
    Promise.allSettled(SECTIONS.map(s =>
      adminFetch(`/admin/analytics/audience/${s}?${qs}${s === 'when' ? `&clock=${clock}` : ''}`, {}, token)))
      .then(results => {
        if (gone) return;
        const d = {}, e = {};
        results.forEach((r, i) => { if (r.status === 'fulfilled') d[SECTIONS[i]] = r.value; else e[SECTIONS[i]] = true; });
        setData(d); setErrors(e); setLoading(false);
      });
    return () => { gone = true; };
  }, [qs, clock, tick, token]);

  const countryName = cc => opts?.countries.find(c => c.code === cc)?.name ?? cc;
  const filtered = Object.entries(filters).some(([k, v]) => v !== NO_FILTERS[k]);
  const first = loading && !Object.keys(data).length;

  return (
    <div>
      <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
        <div>
          <h2 className="text-lg font-bold text-[#1A1A2E]">Audience</h2>
          <p className="mt-0.5 text-xs text-gray-400">Real players only: bots, load-test accounts, Google's review logins and Play robots are left out (a player's drawer can change that).</p>
        </div>
        <Btn onClick={() => setTick(t => t + 1)} variant="primary" disabled={loading}>
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />{loading ? 'Loading…' : 'Refresh'}
        </Btn>
      </div>

      <div className="sticky top-0 z-20 -mx-1 mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-[#E0E0E0] bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur">
        <div className="flex flex-col gap-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-400">
          Window
          <Pills options={DAYS} value={filters.days} onChange={v => set({ days: v })} />
        </div>
        <Select label="Country" value={filters.cc} onChange={v => set({ cc: v, city: '' })}>
          <option value="">All countries</option>
          {opts?.countries.map(c => <option key={c.code} value={c.code}>{c.name} ({n(c.players)})</option>)}
        </Select>
        {filters.cc && (
          <Select label="City" value={filters.city} onChange={v => set({ city: v })}>
            <option value="">All cities</option>
            {opts?.cities.map(c => <option key={c.name} value={c.name}>{c.name} ({n(c.players)})</option>)}
          </Select>
        )}
        <Select label="Age" value={filters.age} onChange={v => set({ age: v })}>
          <option value="">All ages</option>
          {opts?.ages.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
        </Select>
        <Select label="Players" value={filters.tenure} onChange={v => set({ tenure: v })}>
          <option value="">New and returning</option>
          <option value="new">New in the window</option>
          <option value="returning">Joined before it</option>
        </Select>
        <Select label="Signs in with" value={filters.signin} onChange={v => set({ signin: v })}>
          <option value="">Any</option>
          <option value="google">Google</option>
          <option value="email">Email</option>
        </Select>
        <Select label="App version" value={filters.version} onChange={v => set({ version: v })}>
          <option value="">Any</option>
          {opts?.versions.map(v => <option key={v.version} value={v.version}>{v.version} ({n(v.players)})</option>)}
        </Select>
        {filtered && <Btn onClick={() => setFilters(NO_FILTERS)}>Clear</Btn>}
      </div>

      {first ? <Spinner /> : (
        <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          {errors.when ? <Failed what="when they play" /> : data.when && <WhenSection data={data.when} clock={clock} setClock={setClock} />}
          {errors.where ? <Failed what="places" /> : data.where && <WhereSection data={data.where} filters={filters} set={set} countryName={countryName} />}
          {errors.who ? <Failed what="who they are" /> : data.who && <WhoSection data={data.who} set={set} />}
          {errors.funnels ? <Failed what="the funnels" /> : data.funnels && <FunnelsSection data={data.funnels} />}
          {errors.content ? <Failed what="what they play" /> : data.content && <ContentSection data={data.content} />}
          {errors.sessions ? <Failed what="sessions" /> : data.sessions && <SessionsSection data={data.sessions} />}
          {errors.features ? <Failed what="feature use" /> : data.features && <FeaturesSection data={data.features} />}
        </div>
      )}
    </div>
  );
}
