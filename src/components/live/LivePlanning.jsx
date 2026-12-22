// KWIZ Live → Planning: when and where to hold Live. Every event is one worldwide event at
// one instant, so this shows, in a chosen time zone, how many of the filtered players are
// about at each hour (weekdays and weekends), who is awake then, how past events did against
// the players usually about at their hour, and Live's reach by place. Real players only.
// API: GET /admin/analytics/audience/live (Quizup services/audience.js → live).

import { useEffect, useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { adminFetch, Spinner } from '../../lib/adminUtils.jsx';
import { Pills, SectionHeading, StatCard, Table, n } from '../Panels.jsx';
import LiveTimeline from './LiveTimeline.jsx';

const WEEKDAY = '#257de0';
const WEEKEND = '#f47230';
const ZONES = ['Australia/Sydney', 'Australia/Perth', 'Pacific/Auckland', 'Europe/London', 'Europe/Dublin',
  'America/Toronto', 'America/New_York', 'America/Los_Angeles', 'Asia/Dubai', 'Asia/Karachi', 'UTC'];
const hourLabel = h => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '—');

function Select({ label, value, onChange, children }) {
  return (
    <label className="flex flex-col gap-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-400">
      {label}
      <select value={value} onChange={e => onChange(e.target.value)}
              className="min-w-[8rem] rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold normal-case tracking-normal text-[#1A1A2E]">
        {children}
      </select>
    </label>
  );
}

/**
 * The next start at `hour` o'clock in `zone` on a weekday (or weekend) at least 15 minutes away,
 * as a datetime-local value in this browser's own time (the event form's).
 */
export function nextAt(hour, weekend, zone, from = Date.now()) {
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  let t = Math.ceil((from + 15 * 60_000) / 3600_000) * 3600_000;
  for (let i = 0; i < 24 * 9; i++, t += 3600_000) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map(x => [x.type, x.value]));
    if (Number(p.hour) !== hour || p.minute !== '00') continue;
    if (['Sat', 'Sun'].includes(p.weekday) !== weekend) continue;
    const d = new Date(t);
    const pad = v => String(v).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return null;
}

function Slots({ title, colour, slots, now, dailyHour, onSchedule }) {
  return (
    <div className="rounded-xl border border-[#E0E0E0] bg-white p-4">
      <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-500">
        <span className="h-0.5 w-4 rounded" style={{ background: colour }} />{title}
      </div>
      <ol className="flex flex-col gap-1 text-sm">
        {slots.map((s, i) => (
          <li key={s.hour} className="flex justify-between">
            <span><span className="mr-2 text-gray-400">{i + 1}</span><b className="text-[#1A1A2E]">{hourLabel(s.hour)}</b></span>
            <span className="text-gray-600">
              {s.players} players
              {onSchedule && (
                <button type="button" onClick={() => onSchedule(s.hour)} className="ml-2 text-xs font-semibold text-cyan-700 hover:underline">Schedule here</button>
              )}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 border-t border-gray-100 pt-2 text-xs text-gray-500">
        Today's slot, {hourLabel(dailyHour)}: <b className="text-[#1A1A2E]">{now}</b> players
        {slots[0]?.players ? ` (${pct(now, slots[0].players)} of the best hour)` : ''}
      </p>
    </div>
  );
}

export default function LivePlanning({ token, onSchedule }) {
  const [f, setF] = useState({ days: 30, cc: '', city: '', tz: '' });
  const [opts, setOpts] = useState(null);
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [showEmpty, setShowEmpty] = useState(false);
  const set = patch => setF(x => ({ ...x, ...patch }));

  useEffect(() => {
    adminFetch(`/admin/analytics/audience/options${f.cc ? `?cc=${f.cc}` : ''}`, {}, token).then(setOpts).catch(() => {});
  }, [f.cc, token]);

  useEffect(() => {
    let gone = false;
    setLoading(true);
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v !== '') p.set(k, v);
    adminFetch(`/admin/analytics/audience/live?${p}`, {}, token)
      .then(x => { if (!gone) { setD(x); setError(''); } })
      .catch(err => { if (!gone) setError(err.message); })
      .finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [f, token]);

  const awakeBy = useMemo(() => {
    const m = new Map();
    for (const a of d?.awake ?? []) m.set(a.hour, [...(m.get(a.hour) ?? []), a]);
    return m;
  }, [d]);

  if (error) return <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>;
  if (!d) return <Spinner />;

  const dailyHour = Number(d.dailyTime.slice(0, 2));
  const curve = Array.from({ length: 24 }, (_, h) => ({ hour: h, weekday: d.weekday[h], weekend: d.weekend[h] }));
  const placeName = code => (d.level === 'city' ? (code || 'No city') : opts?.countries.find(c => c.code === code)?.name ?? (code || 'No location'));
  const totals = d.events.reduce((t, e) => ({ played: t.played + e.played, events: t.events + 1, reminded: t.reminded + e.reminded, rp: t.rp + e.reminded_played }), { played: 0, events: 0, reminded: 0, rp: 0 });
  const zones = [...new Set([d.zone, ...ZONES])];
  const shown = showEmpty ? d.events : d.events.filter(e => e.played > 0);
  const hidden = d.events.length - shown.length;

  return (
    <div className={`mt-4 ${loading ? 'opacity-60' : ''}`}>
      <p className="mb-3 text-xs text-gray-500">
        Pick the audience to plan for and a clock to read it in. Schedule here opens the event form for that audience at that hour.
        Real players only; averages are players about in that hour on a typical day.
      </p>
      <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-[#E0E0E0] bg-white px-3 py-2.5 shadow-sm">
        <div className="flex flex-col gap-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-400">
          Window
          <Pills options={[[14, '2 weeks'], [30, '30 days'], [90, '90 days']]} value={f.days} onChange={v => set({ days: v })} />
        </div>
        <Select label="Plan for" value={f.cc} onChange={v => set({ cc: v, city: '' })}>
          <option value="">Everyone</option>
          {opts?.countries.map(c => <option key={c.code} value={c.code}>{c.name} ({n(c.players)})</option>)}
        </Select>
        {f.cc && (
          <Select label="City" value={f.city} onChange={v => set({ city: v })}>
            <option value="">All cities</option>
            {opts?.cities.map(c => <option key={c.name} value={c.name}>{c.name} ({n(c.players)})</option>)}
          </Select>
        )}
        <Select label="Clock" value={f.tz || d.zone} onChange={v => set({ tz: v })}>
          {zones.map(z => <option key={z} value={z}>{z.replace('_', ' ')}{z === d.zone && !f.tz ? ' (Live setting)' : ''}</option>)}
        </Select>
      </div>

      <SectionHeading>The week ahead</SectionHeading>
      <LiveTimeline token={token} zone={f.tz || d.zone} />

      <SectionHeading>When: players about, hour by hour</SectionHeading>
      <div className="mb-4 grid gap-3 md:grid-cols-2">
        <Slots title="Best weekday hours" colour={WEEKDAY} slots={d.best.weekday} now={d.now.weekday} dailyHour={dailyHour}
               onSchedule={onSchedule && (hour => onSchedule({ startsAt: nextAt(hour, false, f.tz || d.zone), places: f.cc ? [{ cc: f.cc, region: '', city: f.city }] : [] }))} />
        <Slots title="Best weekend hours" colour={WEEKEND} slots={d.best.weekend} now={d.now.weekend} dailyHour={dailyHour}
               onSchedule={onSchedule && (hour => onSchedule({ startsAt: nextAt(hour, true, f.tz || d.zone), places: f.cc ? [{ cc: f.cc, region: '', city: f.city }] : [] }))} />
      </div>
      <div className="mb-8 rounded-xl border border-[#E0E0E0] bg-white p-4">
        <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-gray-600">
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: WEEKDAY }} />Weekdays</span>
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: WEEKEND }} />Weekends</span>
          <span className="flex items-center gap-1.5"><span className="h-3 border-l-2 border-dashed border-gray-400" />Today's daily slot ({d.dailyTime})</span>
          <span className="ml-auto text-gray-400">Hours in {d.zone}</span>
        </div>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={curve} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="#F0F0F0" vertical={false} />
            <XAxis dataKey="hour" tickFormatter={hourLabel} interval={2} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
            <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} />
            <ReferenceLine x={dailyHour} stroke="#9CA3AF" strokeDasharray="4 3" />
            <Tooltip content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const who = awakeBy.get(label) ?? [];
              return (
                <div className="rounded-lg border border-[#E0E0E0] bg-white p-2.5 text-xs shadow-sm">
                  <div className="mb-1 font-bold text-[#1A1A2E]">{hourLabel(label)}–{hourLabel((label + 1) % 24)}</div>
                  <div>Weekdays <b>{payload[0]?.payload.weekday}</b> · weekends <b>{payload[0]?.payload.weekend}</b></div>
                  {who.length > 0 && <div className="mt-1 text-gray-500">About then: {who.map(w => `${placeName(w.place)} ${w.players}`).join(', ')}</div>}
                </div>
              );
            }} />
            <Line type="monotone" dataKey="weekday" stroke={WEEKDAY} strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 5 }} />
            <Line type="monotone" dataKey="weekend" stroke={WEEKEND} strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
        <p className="mt-1 text-xs text-gray-400">Point at an hour to see which {d.level === 'city' ? 'cities' : 'countries'} are about then.</p>
      </div>

      <SectionHeading>Where: Live's reach by {d.level === 'city' ? 'city' : 'country'}</SectionHeading>
      <Table cols={['Place', 'Players about', 'Played Live', 'Share', 'Games of Live']} empty="Nobody in this window."
        rows={d.places.map(p => (
          <tr key={p.place || 'none'} className="border-b border-gray-100 last:border-0">
            <td className="px-4 py-2 font-semibold">{d.level === 'city' ? (p.place || 'No city') : (p.country ?? 'No location')}</td>
            <td className="px-4 py-2">{n(p.active)}</td>
            <td className="px-4 py-2">{n(p.entrants)}</td>
            <td className="px-4 py-2 font-bold">{pct(p.entrants, p.active)}</td>
            <td className="px-4 py-2">{n(p.entries)}</td>
          </tr>
        ))} />
      <p className="mb-8 mt-1 text-xs text-gray-400">Share = of the players about in the window, how many played at least one Live event.</p>

      <SectionHeading>How past events did</SectionHeading>
      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Events" value={n(totals.events)} sub={`finished in the last ${d.days} days`} />
        <StatCard label="Players a game" value={totals.events ? (totals.played / totals.events).toFixed(1) : '—'} sub="who answered at least a round" />
        <StatCard label="Reminders kept" value={pct(totals.rp, totals.reminded)} sub={`${n(totals.rp)} of ${n(totals.reminded)} who asked to be reminded played`} />
      </div>
      <Table cols={[`Start (${d.zone})`, 'Played', 'Usual at that hour', 'Turnout', 'Reminded → played', 'Survivors', 'Top countries']} empty="No events in this window."
        rows={shown.map(e => (
          <tr key={e.id} className="border-b border-gray-100 last:border-0">
            <td className="px-4 py-2">
              <span className="font-semibold">{e.local}</span>
              {e.name && <span className="ml-1.5 text-xs text-gray-500">{e.name}</span>}
              {e.testers_only && <span className="ml-1.5 text-[10px] font-bold uppercase text-purple-600">testers</span>}
              <span className="ml-1.5 text-[10px] font-bold uppercase text-cyan-700">{e.regional ? (e.audience_label ?? 'regional') : 'everyone'}</span>
            </td>
            <td className="px-4 py-2 font-bold">{n(e.played)}</td>
            <td className="px-4 py-2">{e.usual}</td>
            <td className="px-4 py-2">{e.usual ? pct(e.played, e.usual) : '—'}</td>
            <td className="px-4 py-2">{e.reminded ? `${e.reminded_played} of ${e.reminded}` : '—'}</td>
            <td className="px-4 py-2">{n(e.survivors)}</td>
            <td className="px-4 py-2 text-xs text-gray-500">{(e.top_places ?? '').replaceAll('?', 'no location')}</td>
          </tr>
        ))} />
      {(hidden > 0 || showEmpty) && (
        <button type="button" onClick={() => setShowEmpty(v => !v)} className="mt-1.5 text-xs font-semibold text-cyan-700 hover:underline">
          {showEmpty ? 'Hide events nobody played' : `Show ${n(hidden)} events nobody played`}
        </button>
      )}
      <p className="mt-1 text-xs text-gray-400">
        Usual at that hour = players about in the same hour of the week over the 4 weeks before. Turnout above 100% means Live drew people in who wouldn't otherwise have been playing.
      </p>
    </div>
  );
}
