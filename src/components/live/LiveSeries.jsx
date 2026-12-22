// KWIZ Live → Series: recurring schedules (Quizup docs/live-regions-plan.md §6, L1). A series
// makes its own events for the next 48 hours, in its own zone (local time kept across DST), on its
// days, with its template and audience. The daily event is the first series: paused or edited
// here, never deleted, always for everyone. API: /admin/live/series (Quizup routes/admin.js).

import { useEffect, useState } from 'react';
import { adminFetch, Badge, Btn, Spinner } from '../../lib/adminUtils.jsx';
import { RoundMix, mixSummary } from './RoundMix.jsx';
import { AudiencePicker, TopicPicker, SettingsOverrides, usesTopics } from './EventAudience.jsx';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ZONES = ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Perth',
  'Pacific/Auckland', 'Europe/London', 'Europe/Dublin', 'America/Toronto', 'America/Vancouver', 'America/New_York',
  'America/Chicago', 'America/Los_Angeles', 'UTC'];
const daysText = m => (m === 127 ? 'Every day' : m === 31 ? 'Weekdays' : m === 96 ? 'Weekends' : DAYS.filter((_, i) => m & (1 << i)).join(', '));

const EMPTY = {
  name: '', timezone: 'Australia/Sydney', localTime: '20:00', days: 127, enabled: true, places: [], audienceLabel: '',
  t: { name: '', weights: { classic: 1 }, questionCount: '', prizeXp: '', minPlayers: '', maxPlayers: '', themeId: '', topics: { ids: [], categoryId: '' }, settings: {} },
};

/** A series row → the form. */
function toForm(sr) {
  const t = sr.template ?? {};
  return {
    name: sr.name, timezone: sr.timezone, localTime: sr.local_time, days: sr.days, enabled: sr.enabled,
    places: sr.places ?? [], audienceLabel: sr.audience_label ?? '',
    t: {
      name: t.name ?? '', weights: t.mode_weights ?? { [t.mode ?? 'classic']: 1 },
      questionCount: t.question_count ?? '', prizeXp: t.prize_xp ?? '', minPlayers: t.min_players ?? '', maxPlayers: t.max_players ?? '',
      themeId: t.theme_id ?? '', topics: { ids: (t.topic_ids ?? []).map(id => ({ id, name: sr.topic_names?.[id] ?? id.slice(0, 8) })), categoryId: t.category_id ?? '' },
      settings: t.settings ?? {},
    },
  };
}

/** The form → the API body. */
function toBody(f, isDaily) {
  const t = f.t;
  const num = v => (v === '' || v == null ? undefined : Number(v));
  return {
    name: f.name, timezone: f.timezone, localTime: f.localTime, days: f.days, enabled: f.enabled,
    ...(!isDaily && { places: f.places, audienceLabel: f.audienceLabel.trim() || null }),
    template: {
      name: t.name || undefined, weights: t.weights, questionCount: num(t.questionCount), prizeXp: num(t.prizeXp),
      minPlayers: num(t.minPlayers), maxPlayers: num(t.maxPlayers) ?? null, themeId: t.themeId || undefined,
      ...(usesTopics(t.weights) && { topicIds: t.topics.ids.map(x => x.id), categoryId: t.topics.categoryId || null }),
      settings: Object.fromEntries(Object.entries(t.settings).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, Number(v)])),
    },
  };
}

function SeriesForm({ token, live, initial, isDaily, onSave, onCancel, busy }) {
  const [f, setF] = useState(initial);
  const s = live.settings;
  const setT = patch => setF(x => ({ ...x, t: { ...x.t, ...patch } }));
  const input = 'border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-gray-900';
  const label = 'flex flex-col gap-1 text-xs font-semibold text-gray-600';
  return (
    <form className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end" onSubmit={e => { e.preventDefault(); onSave(toBody(f, isDaily)); }}>
      <label className={`${label} col-span-2`}>Series name
        <input required maxLength={60} value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))} className={input} placeholder="e.g. Sydney Friday nights" />
      </label>
      <label className={`${label} col-span-2`}>Time zone
        <select value={f.timezone} onChange={e => setF(x => ({ ...x, timezone: e.target.value }))} className={input}>
          {[...new Set([f.timezone, ...ZONES])].map(z => <option key={z} value={z}>{z.replace('_', ' ')}</option>)}
        </select>
      </label>
      <label className={label}>Local time
        <input type="time" required value={f.localTime} onChange={e => setF(x => ({ ...x, localTime: e.target.value }))} className={input} />
      </label>
      <label className="flex items-center gap-2 text-xs font-semibold text-gray-600">
        <input type="checkbox" checked={f.enabled} onChange={e => setF(x => ({ ...x, enabled: e.target.checked }))} /> On
      </label>
      <div className="col-span-2 sm:col-span-6 flex flex-wrap gap-2 text-xs">
        {DAYS.map((d, i) => (
          <label key={d} className={`px-2 py-1 rounded-lg border cursor-pointer ${f.days & (1 << i) ? 'bg-cyan-50 border-cyan-400 text-cyan-800 font-semibold' : 'border-gray-300 text-gray-500'}`}>
            <input type="checkbox" className="sr-only" checked={!!(f.days & (1 << i))}
                   onChange={() => setF(x => ({ ...x, days: x.days ^ (1 << i) || x.days }))} />{d}
          </label>
        ))}
      </div>
      <label className={`${label} col-span-2`}>Event name (optional)
        <input maxLength={60} value={f.t.name} onChange={e => setT({ name: e.target.value })} className={input} />
      </label>
      <label className={`${label} col-span-2`}>Theme
        <select value={f.t.themeId} onChange={e => setT({ themeId: e.target.value })} className={input}>
          <option value="">Default</option>
          {(live.themes ?? []).filter(t => !t.is_default).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      {[['prizeXp', 'Max pool XP', s.prizeXp], ['minPlayers', 'Min players', s.minPlayers], ['maxPlayers', 'Player cap', 'none'], ['questionCount', 'Questions', s.questionCount]].map(([k, l, ph]) => (
        <label key={k} className={label}>{l}
          <input type="number" min="0" placeholder={String(ph)} value={f.t[k]} onChange={e => setT({ [k]: e.target.value })} className={input} />
        </label>
      ))}
      <div className="col-span-2 sm:col-span-6 flex flex-col gap-1">
        <span className="text-xs font-semibold text-gray-600">Round mix</span>
        <RoundMix weights={f.t.weights} onChange={weights => setT({ weights })} rounds={Number(f.t.questionCount) || s.questionCount} />
      </div>
      {!isDaily && (
        <div className="col-span-2 sm:col-span-6 border-t border-gray-100 pt-3">
          <AudiencePicker token={token} places={f.places} onChange={places => setF(x => ({ ...x, places }))}
                          label={f.audienceLabel} onLabel={audienceLabel => setF(x => ({ ...x, audienceLabel }))} />
        </div>
      )}
      {usesTopics(f.t.weights) && (
        <div className="col-span-2 sm:col-span-6"><TopicPicker token={token} value={f.t.topics} onChange={topics => setT({ topics })} /></div>
      )}
      <div className="col-span-2 sm:col-span-6"><SettingsOverrides globals={s} value={f.t.settings} onChange={settings => setT({ settings })} /></div>
      <div className="col-span-2 sm:col-span-6 flex gap-2">
        <Btn type="submit" variant="primary" disabled={busy}>Save</Btn>
        <Btn type="button" variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Btn>
        <span className="text-xs text-gray-500 self-center">Saving remakes upcoming events nobody has joined; ones with players stay as they are.</span>
      </div>
    </form>
  );
}

export default function LiveSeries({ token }) {
  const [list, setList] = useState(null);
  const [live, setLive] = useState(null);
  const [editing, setEditing] = useState(null); // 'new' | a series id
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [a, b] = await Promise.all([adminFetch('/admin/live/series', {}, token), adminFetch('/admin/live?limit=1', {}, token)]);
      setList(a.series); setLive(b); setError('');
    } catch (err) { setError(err.message || 'Series did not load'); }
  }
  useEffect(() => { load(); }, []);

  async function act(fn) {
    setBusy(true);
    try { await fn(); await load(); setEditing(null); setError(''); }
    catch (err) { setError(err.message || 'That did not work'); }
    setBusy(false);
  }

  if (!list || !live) return error ? <p className="text-red-600 text-sm">{error}</p> : <Spinner />;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-gray-500">
        A series makes its events 48 hours ahead, at its local time in its own zone (kept across daylight saving), on its days.
        {live.settings.enabled ? '' : ' KWIZ Live is off, so no series makes events until it is turned on.'}
      </p>
      {error && <p className="text-red-600 text-sm">{error}</p>}
      {editing === 'new' ? (
        <section className="bg-white rounded-xl border border-gray-200 p-5">
          <SeriesForm token={token} live={live} initial={EMPTY} busy={busy} onCancel={() => setEditing(null)}
                      onSave={body => act(() => adminFetch('/admin/live/series', { method: 'POST', body }, token))} />
        </section>
      ) : (
        <div><Btn variant="primary" onClick={() => setEditing('new')}>New series</Btn></div>
      )}
      {list.map(sr => (
        <section key={sr.id} className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col gap-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="font-bold text-[#1A1A2E]">
                {sr.name} {sr.is_daily && <Badge color="bg-cyan-100 text-cyan-700">daily</Badge>}{' '}
                <Badge color={sr.enabled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}>{sr.enabled ? 'on' : 'paused'}</Badge>
              </div>
              <div className="text-sm text-gray-600">
                {daysText(sr.days)} at {sr.local_time} ({sr.timezone}) · for {sr.audience_label ?? 'everyone'}
                {' · '}{mixSummary(sr.template?.mode_weights ?? { [sr.template?.mode ?? 'classic']: 1 }, sr.template?.question_count ?? live.settings.questionCount)}
                {sr.template?.max_players ? ` · cap ${sr.template.max_players}` : ''}
              </div>
              <div className="text-xs text-gray-500 mt-1">
                Next: {sr.next.length ? sr.next.map(x => `${x.local}${sr.timezone !== 'Australia/Sydney' ? ` (Sydney ${x.sydney.slice(-5)})` : ''}`).join(' · ') : 'none in two weeks'}
                {' · '}{sr.upcoming} made
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <Btn variant={sr.enabled ? 'ghost' : 'success'} disabled={busy}
                   onClick={() => act(() => adminFetch(`/admin/live/series/${sr.id}`, { method: 'PUT', body: { enabled: !sr.enabled } }, token))}>
                {sr.enabled ? 'Pause' : 'Resume'}
              </Btn>
              <Btn variant="ghost" disabled={busy} onClick={() => setEditing(sr.id)}>Edit</Btn>
              {!sr.is_daily && (
                <Btn variant="danger" disabled={busy}
                     onClick={() => window.confirm(`Delete ${sr.name}? Its upcoming events are cancelled and bought lives refunded.`)
                       && act(() => adminFetch(`/admin/live/series/${sr.id}`, { method: 'DELETE' }, token))}>Delete</Btn>
              )}
            </div>
          </div>
          {editing === sr.id && (
            <div className="border-t border-gray-100 pt-3">
              <SeriesForm token={token} live={live} initial={toForm(sr)} isDaily={sr.is_daily} busy={busy} onCancel={() => setEditing(null)}
                          onSave={body => act(() => adminFetch(`/admin/live/series/${sr.id}`, { method: 'PUT', body }, token))} />
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
