// KWIZ Live → an event's audience, topics and own settings (Quizup docs/live-regions-plan.md).
// An event is for everyone, or for a list of places (a country, a state in it, a city in it).
// Its questions can come from chosen topics or one category instead of the usual mix, and it
// can set its own round seconds, pool, win coins and Champion plate; blanks use the globals.

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { adminFetch } from '../../lib/adminUtils.jsx';

const field = 'border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-gray-900';
const TOPICLESS = ['word_rush', 'odd_one_out', 'who_am_i', 'map_tap'];

/** Does a round mix use questions (so topics apply)? */
export const usesTopics = weights => Object.entries(weights ?? {}).some(([k, w]) => w > 0 && !TOPICLESS.includes(k));

export const placeName = p => [p.city, p.region, p.cc].filter(Boolean).join(', ');

/** places: [{ cc, region, city }]; [] = everyone. */
export function AudiencePicker({ token, places, onChange, label, onLabel }) {
  const [opts, setOpts] = useState(null);
  const [cc, setCc] = useState('');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [sub, setSub] = useState(null);
  useEffect(() => { adminFetch('/admin/analytics/audience/options', {}, token).then(setOpts).catch(() => {}); }, [token]);
  useEffect(() => {
    setSub(null); setRegion(''); setCity('');
    if (cc) adminFetch(`/admin/analytics/audience/options?cc=${cc}`, {}, token).then(setSub).catch(() => {});
  }, [cc, token]);
  const everyone = places.length === 0;
  const add = () => {
    if (!cc) return;
    const p = { cc, region: city ? '' : region, city };
    if (!places.some(x => x.cc === p.cc && x.region === p.region && x.city === p.city)) onChange([...places, p]);
    setCity(''); setRegion('');
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-gray-600">Who it's for:</span>
        {everyone
          ? <span className="rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-700">Everyone, worldwide</span>
          : places.map((p, i) => (
            <span key={`${p.cc}|${p.region}|${p.city}`} className="flex items-center gap-1 rounded-full bg-cyan-50 px-2.5 py-1 font-semibold text-cyan-800">
              {placeName(p)}
              <button type="button" aria-label={`Remove ${placeName(p)}`} onClick={() => onChange(places.filter((_, k) => k !== i))}><X size={12} /></button>
            </span>
          ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <select aria-label="Country" value={cc} onChange={e => setCc(e.target.value)} className={field}>
          <option value="">Country…</option>
          {opts?.countries.map(c => <option key={c.code} value={c.code}>{c.name} ({c.players})</option>)}
        </select>
        {cc && (
          <select aria-label="State" value={region} onChange={e => { setRegion(e.target.value); setCity(''); }} className={field}>
            <option value="">The whole country</option>
            {sub?.regions.map(r => <option key={r.name} value={r.name}>{r.name} ({r.players})</option>)}
          </select>
        )}
        {cc && (
          <select aria-label="City" value={city} onChange={e => setCity(e.target.value)} className={field}>
            <option value="">{region ? 'The whole state' : 'Any city'}</option>
            {sub?.cities.map(c => <option key={c.name} value={c.name}>{c.name} ({c.players})</option>)}
          </select>
        )}
        <button type="button" disabled={!cc} onClick={add}
                className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-700 disabled:opacity-40">Add place</button>
        {!everyone && (
          <input aria-label="Audience name" maxLength={40} value={label ?? ''} onChange={e => onLabel(e.target.value)}
                 placeholder="Name for players (optional)" className={`${field} w-64`} />
        )}
      </div>
      <p className="text-xs text-gray-400">
        {everyone ? 'Add places to make it a regional event: only players there now see it and can join.'
          : 'Only players whose location is in one of these places see it and can join. Players with no location see only events for everyone.'}
      </p>
    </div>
  );
}

/** topics: { ids: [{ id, name }], categoryId }. Neither = the usual mix. */
export function TopicPicker({ token, value, onChange }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [cats, setCats] = useState([]);
  useEffect(() => {
    adminFetch('/admin/library/tree', {}, token).then(t => setCats(t.categories ?? [])).catch(() => {});
  }, [token]);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(() => {
      adminFetch(`/admin/library/topics?q=${encodeURIComponent(q.trim())}&active=on&limit=12`, {}, token)
        .then(r => setFound((r.topics ?? []).filter(x => !x.is_assorted))).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [q, token]);
  const byParent = cats.filter(c => !c.parent_id);
  const pick = t => { if (!value.ids.some(x => x.id === t.id)) onChange({ ids: [...value.ids, { id: t.id, name: t.name }], categoryId: '' }); setQ(''); };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-gray-600">Questions from:</span>
        {!value.ids.length && !value.categoryId && <span className="rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-700">The usual mix</span>}
        {value.ids.map(t => (
          <span key={t.id} className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
            {t.name}
            <button type="button" aria-label={`Remove ${t.name}`} onClick={() => onChange({ ...value, ids: value.ids.filter(x => x.id !== t.id) })}><X size={12} /></button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <div className="relative">
          <input aria-label="Find a topic" value={q} onChange={e => setQ(e.target.value)} placeholder="Find a topic…" className={`${field} w-64`} />
          {found.length > 0 && (
            <ul className="absolute z-30 mt-1 max-h-60 w-72 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
              {found.map(t => (
                <li key={t.id}>
                  <button type="button" onClick={() => pick(t)} className="flex w-full justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-gray-50">
                    <span className="truncate">{t.name}</span><span className="shrink-0 text-xs text-gray-400">{t.question_count ?? ''} q</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <span className="py-1.5 text-xs text-gray-400">or a whole category</span>
        <select aria-label="Category" value={value.categoryId} onChange={e => onChange({ ids: [], categoryId: e.target.value })} className={field}>
          <option value="">None</option>
          {byParent.map(c => (
            <optgroup key={c.id} label={c.name}>
              <option value={c.id}>{c.name} (all of it)</option>
              {cats.filter(x => x.parent_id === c.id).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
      <p className="text-xs text-gray-400">Topics with too few questions for the rounds are refused when you schedule. Word Rush, Odd One Out, Who am I and Map Tap don't use topics.</p>
    </div>
  );
}

// The settings an event may set for itself (Quizup lib/liveEvent.js EVENT_SETTINGS) and the global they default to
export const OVERRIDES = [
  ['roundSeconds', 'Seconds a question', 'roundSeconds'],
  ['tfSeconds', 'Seconds, True or False', 'tfSeconds'],
  ['oddSeconds', 'Seconds, Odd One Out', 'oddSeconds'],
  ['sliderSeconds', 'Seconds, Higher/Lower', 'sliderSeconds'],
  ['mapSeconds', 'Seconds, Map Tap', 'mapSeconds'],
  ['whoClueSeconds', 'Seconds a Who am I clue', 'whoClueSeconds'],
  ['poolPerPlayer', 'Pool XP a player', 'poolPerPlayer'],
  ['poolMin', 'Pool starts at (XP)', 'poolMin'],
  ['minEach', 'Least XP each winner', 'minEach'],
  ['winCoins', 'Coins each winner', 'winCoins'],
  ['championDays', 'Champion plate (days)', 'championDays'],
];

export function SettingsOverrides({ globals, value, onChange }) {
  const [open, setOpen] = useState(Object.keys(value).length > 0);
  const set = (k, v) => onChange({ ...value, [k]: v });
  const count = Object.values(value).filter(v => v !== '' && v != null).length;
  return (
    <div className="rounded-lg border border-gray-200">
      <button type="button" onClick={() => setOpen(o => !o)} className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold text-gray-600">
        <span>{open ? '▾' : '▸'} This event's own settings {count ? `(${count} set)` : '(none: it uses the Live settings)'}</span>
      </button>
      {open && (
        <div className="grid grid-cols-2 items-end gap-3 border-t border-gray-100 p-3 sm:grid-cols-4">
          {OVERRIDES.map(([k, label, g]) => (
            <label key={k} className="flex flex-col gap-1 text-xs font-semibold text-gray-600">
              {label}
              <input type="number" min="0" value={value[k] ?? ''} placeholder={String(globals?.[g] ?? '')}
                     onChange={e => set(k, e.target.value)} className={field} />
            </label>
          ))}
          <p className="col-span-2 text-xs text-gray-400 sm:col-span-4">Blank = the Live setting (shown greyed). Max pool, minimum players and rounds are above.</p>
        </div>
      )}
    </div>
  );
}

/** One line for an event row: its audience, topics and own settings. */
export function eventSummary(e) {
  const bits = [];
  if (e.regional) bits.push(`For ${e.audience_label ?? (e.places ?? []).map(placeName).join(', ')}`);
  if (e.topic_names?.length) bits.push(`Topics: ${e.topic_names.slice(0, 3).join(', ')}${e.topic_names.length > 3 ? ` +${e.topic_names.length - 3}` : ''}`);
  else if (e.category_name) bits.push(`Category: ${e.category_name}`);
  if (e.settings && Object.keys(e.settings).length) bits.push(`Own: ${Object.entries(e.settings).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  return bits.join(' · ');
}
