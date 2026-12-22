// KWIZ Live → Planning: the week ahead, every upcoming event across zones on one clock
// (Quizup docs/live-regions-plan.md §6). Events already made are solid; a series' later
// occurrences, not made yet (series make 48 hours ahead), are dashed. Overlaps are outlined.

import { useEffect, useState } from 'react';
import { adminFetch } from '../../lib/adminUtils.jsx';

const DAY_MS = 86400_000;

/** The date (YYYY-MM-DD) and minutes past midnight of an instant, in a zone. */
function inZone(ms, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

export default function LiveTimeline({ token, zone }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    Promise.all([adminFetch('/admin/live?limit=100', {}, token), adminFetch('/admin/live/series', {}, token)]).then(([live, ser]) => {
      const now = Date.now();
      const made = live.events.filter(e => ['scheduled', 'running'].includes(e.status) && Date.parse(e.starts_at) < now + 7 * DAY_MS);
      const slots = new Set(made.filter(e => e.series_id).map(e => `${e.series_id}|${Date.parse(e.series_slot)}`));
      const planned = ser.series.filter(s => s.enabled).flatMap(s => s.next
        .filter(x => !slots.has(`${s.id}|${Date.parse(x.slot)}`) && Date.parse(x.slot) < now + 7 * DAY_MS)
        .map(x => ({ id: `${s.id}${x.slot}`, start: Date.parse(x.slot), secs: 15 * 60, name: s.template?.name ?? s.name, who: s.audience_label ?? 'everyone', planned: true })));
      setItems([
        ...made.map(e => ({ id: e.id, start: Date.parse(e.starts_at), secs: e.estimated_seconds ?? 900, name: e.name ?? 'KWIZ Live', who: e.audience_label ?? 'everyone', running: e.status === 'running', cap: e.max_players })),
        ...planned,
      ].sort((a, b) => a.start - b.start));
    }).catch(() => setItems([]));
  }, [token]);
  if (!items) return null;

  const days = Array.from({ length: 7 }, (_, i) => inZone(Date.now() + i * DAY_MS, zone).date);
  const overlap = it => items.some(o => o !== it && o.start < it.start + it.secs * 1000 && it.start < o.start + o.secs * 1000);
  return (
    <div className="mb-8 rounded-xl border border-[#E0E0E0] bg-white p-4">
      <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-gray-600">
        <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded bg-cyan-500" />Scheduled</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded border-2 border-dashed border-cyan-500" />A series, not made yet</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded bg-cyan-500 ring-2 ring-amber-400" />Overlaps another</span>
        <span className="ml-auto text-gray-400">Hours in {zone}</span>
      </div>
      <div className="ml-24 flex text-[10px] text-gray-400">
        {[0, 3, 6, 9, 12, 15, 18, 21].map(h => <span key={h} className="flex-1">{h % 12 || 12}{h < 12 ? 'am' : 'pm'}</span>)}
      </div>
      {days.map(day => {
        const mine = items.filter(it => inZone(it.start, zone).date === day);
        const lanes = [];
        const placed = mine.map(it => {
          let lane = lanes.findIndex(end => end <= it.start);
          if (lane < 0) { lane = lanes.length; lanes.push(0); }
          lanes[lane] = it.start + it.secs * 1000;
          return { ...it, lane };
        });
        return (
          <div key={day} className="flex items-stretch border-t border-gray-100">
            <div className="w-24 shrink-0 py-1 text-xs font-semibold text-gray-600">
              {new Date(`${day}T12:00:00Z`).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}
            </div>
            <div className="relative flex-1" style={{ height: Math.max(1, lanes.length) * 22 + 6 }}>
              {placed.map(it => {
                const m = inZone(it.start, zone).min;
                return (
                  <div key={it.id} title={`${it.name} · ${it.who}${it.cap ? ` · cap ${it.cap}` : ''}`}
                       className={`absolute truncate rounded px-1 text-[10px] leading-[18px] ${it.planned ? 'border-2 border-dashed border-cyan-500 text-cyan-800' : it.running ? 'bg-green-500 text-white' : 'bg-cyan-500 text-white'} ${overlap(it) ? 'ring-2 ring-amber-400' : ''}`}
                       style={{ left: `${(m / 1440) * 100}%`, width: `max(${(it.secs / 86400) * 100}%, 64px)`, top: 3 + it.lane * 22 }}>
                    {it.name} · {it.who}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {items.length === 0 && <p className="text-xs text-gray-400 mt-2">Nothing scheduled this week.</p>}
    </div>
  );
}
