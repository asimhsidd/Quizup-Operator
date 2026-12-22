// Admin → Live: the KWIZ Live switch, its daily schedule and prize, recent events,
// and manual events (schedule one with a name, mode and theme; start one now, cancel).
// See lib/live.js. Tap an event for its entrants, eliminations and lives (lib/gameOps.js).
// Bots are left out. Planning (when and where to hold Live), themes, Word Rush puzzles and round
// reports are views of their own.
import { Fragment, useEffect, useState } from 'react';
import { adminFetch, Badge, Btn, Spinner, timeAgo } from '../lib/adminUtils.jsx';
import { usePlayerStore } from '../store/playerStore';
import { Pills, StatCard, Table, n } from '../components/Panels.jsx';
import SettingsSection from '../components/SettingsSection.jsx';
import LiveThemes from '../components/live/LiveThemes.jsx';
import LivePuzzles from '../components/live/LivePuzzles.jsx';
import LiveReports from '../components/live/LiveReports.jsx';
import LivePlanning from '../components/live/LivePlanning.jsx';
import LiveSeries from '../components/live/LiveSeries.jsx';

import { RoundMix, EventMix, mixSummary, weightsOfEvent } from '../components/live/RoundMix.jsx';
import { AudiencePicker, TopicPicker, SettingsOverrides, usesTopics, eventSummary } from '../components/live/EventAudience.jsx';

const STATUS_COLOR = {
  scheduled: 'bg-cyan-100 text-cyan-700',
  running:   'bg-green-100 text-green-700',
  finished:  'bg-gray-100 text-gray-600',
  cancelled: 'bg-red-100 text-red-600',
};

function EventDetail({ id, token }) {
  const openPlayer = usePlayerStore(s => s.openPlayer);
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    adminFetch(`/admin/live/events/${id}`, {}, token).then(setD).catch(err => setError(err.message));
  }, [id]);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <Spinner />;
  const t = d.totals;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Entrants" value={n(t.entrants)} sub={`${n(t.reminded)} asked for a reminder`} />
        <StatCard label="Survivors" value={n(t.survivors)} sub={`${n(t.prize_xp)} prize XP paid`} />
        <StatCard label="Lives" value={`${n(t.bought_lives)} + ${n(t.ad_lives)}`} sub={`bought + from ads · ${n(t.lives_used)} used`} />
        <StatCard label="Coins on lives" value={n(t.coins_spent)} sub={t.coins_refunded ? `${n(t.coins_refunded)} refunded (unused)` : 'none refunded'} />
      </div>
      {d.eliminatedByRound.length > 0 && (
        <p className="text-xs text-gray-600">
          Out by round: {d.eliminatedByRound.map(r => `${r.round}: ${r.players}`).join(' · ')}
        </p>
      )}
      <Table
        cols={['Player', 'Joined', 'Result', 'Correct', 'Lives (bought / ad / used)', 'Prize']}
        empty="Nobody joined."
        rows={d.entrants.map(e => (
          <tr key={e.user_id} className="border-b border-gray-100">
            <td className="px-4 py-2"><button type="button" onClick={() => openPlayer(e.user_id)} className="font-semibold text-[#1A1A2E] hover:underline">{e.username}</button></td>
            <td className="px-4 py-2 text-xs text-gray-500">{timeAgo(e.joined_at)}{e.reminded ? ' · reminder' : ''}</td>
            <td className="px-4 py-2 text-xs">{e.eliminated_round ? `out in round ${e.eliminated_round}` : e.correct > 0 ? <span className="font-semibold text-green-700">survived</span> : 'did not play'}</td>
            <td className="px-4 py-2 tabular-nums">{e.correct}</td>
            <td className="px-4 py-2 tabular-nums">{e.bought_lives} / {e.ad_lives} / {e.lives_used}</td>
            <td className="px-4 py-2 tabular-nums">{e.prize_xp ? `${n(e.prize_xp)} XP` : ''}</td>
          </tr>
        ))}
      />
    </div>
  );
}

export default function LiveTab({ token }) {
  const [view, setView] = useState('events');
  const [prefill, setPrefill] = useState(null); // Planning's Schedule here: the event form filled in
  return (
    <div className="flex flex-col gap-5">
      <Pills options={[['events', 'Events'], ['series', 'Series'], ['planning', 'Planning'], ['themes', 'Themes'], ['puzzles', 'Word Rush puzzles'], ['reports', 'Reports']]} value={view} onChange={setView} />
      {view === 'events' && <LiveEvents token={token} prefill={prefill} />}
      {view === 'series' && <LiveSeries token={token} />}
      {view === 'planning' && <LivePlanning token={token} onSchedule={p => { setPrefill({ ...p, at: Date.now() }); setView('events'); }} />}
      {view === 'themes' && <LiveThemes token={token} />}
      {view === 'puzzles' && <LivePuzzles token={token} />}
      {view === 'reports' && <LiveReports token={token} />}
    </div>
  );
}

function LiveEvents({ token, prefill }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ startsAt: '', prizeXp: '', minPlayers: '', maxPlayers: '', questionCount: '', name: '', weights: { classic: 1 }, themeId: '',
    places: [], audienceLabel: '', topics: { ids: [], categoryId: '' }, settings: {} });
  const [openId, setOpenId] = useState(null);
  useEffect(() => {
    if (!prefill) return;
    setForm(f => ({ ...f, startsAt: prefill.startsAt ?? f.startsAt, places: prefill.places ?? f.places, audienceLabel: '' }));
    setTimeout(() => document.getElementById('live-starts')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  }, [prefill?.at]);

  async function load() {
    try { setData(await adminFetch('/admin/live', {}, token)); setError(''); }
    catch (err) { setError(err.message || 'Live settings did not load'); }
  }
  useEffect(() => { load(); }, []);

  async function act(fn) {
    setBusy(true);
    try { await fn(); await load(); setError(''); }
    catch (err) { setError(err.message || 'That did not work'); }
    setBusy(false);
  }

  if (!data) return error ? <p className="text-red-600 text-sm">{error}</p> : <Spinner />;
  const s = data.settings;

  return (
    <div className="flex flex-col gap-6">
      <section className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#1A1A2E]">KWIZ Live</h2>
            <p className="text-sm text-gray-600">
              {s.enabled
                ? `On. The daily event at ${s.dailyTime} (${s.timezone}) and any other series are in Series. The pool grows ${s.poolPerPlayer ?? 100} XP a player, from ${(s.poolMin ?? 2000).toLocaleString()} up to ${s.prizeXp.toLocaleString()} XP; survivors split it${s.minEach > 0 ? `, at least ${s.minEach} each` : ' evenly'}, and get the Champion plate for ${s.championDays ?? 7} days. Under ${s.minPlayers} players it runs as practice with no prize.`
                : 'Off. Players see nothing. Turn it on when there are enough real players to fill a room.'}
            </p>
          </div>
          <Btn
            variant={s.enabled ? 'danger' : 'success'}
            disabled={busy}
            onClick={() => act(() => adminFetch('/admin/live/enabled', { method: 'PUT', body: { enabled: !s.enabled } }, token))}
          >
            {s.enabled ? 'Turn off' : 'Turn on'}
          </Btn>
        </div>
        <p className="text-xs text-gray-500">
          Prize, minimum players, question count, round length and Live seats are in Settings at the bottom of this page; the daily time and zone, in Series.
        </p>
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col gap-3">
        <h3 className="font-bold text-[#1A1A2E]">Schedule an event</h3>
        <p className="text-xs text-gray-500">Manual events run whether Live is on or off, which is how to test it with a few accounts.</p>
        <form
          className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end"
          onSubmit={e => {
            e.preventDefault();
            act(() => adminFetch('/admin/live/events', {
              method: 'POST',
              body: {
                startsAt: new Date(form.startsAt).toISOString(),
                name: form.name || null, weights: form.weights, themeId: form.themeId || null,
                ...(form.prizeXp && { prizeXp: Number(form.prizeXp) }),
                ...(form.minPlayers && { minPlayers: Number(form.minPlayers) }),
                ...(form.maxPlayers && { maxPlayers: Number(form.maxPlayers) }),
                ...(form.questionCount && { questionCount: Number(form.questionCount) }),
                places: form.places, audienceLabel: form.audienceLabel.trim() || null,
                ...(usesTopics(form.weights) && { topicIds: form.topics.ids.map(t => t.id), categoryId: form.topics.categoryId || null }),
                settings: Object.fromEntries(Object.entries(form.settings).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, Number(v)])),
              },
            }, token));
          }}
        >
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-600 col-span-2 sm:col-span-2">
            Event name (optional)
            <input id="live-name" maxLength={60} value={form.name} placeholder="e.g. Halloween Champs"
                   onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                   className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-gray-900" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-600 col-span-2 sm:col-span-2">
            Theme
            <select id="live-theme" value={form.themeId} onChange={e => setForm(f => ({ ...f, themeId: e.target.value }))}
                    className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-gray-900">
              <option value="">Default ({data.themes?.find(t => t.is_default)?.name ?? 'KWIZ Arena'})</option>
              {(data.themes ?? []).filter(t => !t.is_default).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-600 col-span-2 sm:col-span-2">
            Starts at (your time)
            <input id="live-starts" type="datetime-local" required value={form.startsAt}
                   onChange={e => setForm(f => ({ ...f, startsAt: e.target.value }))}
                   className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-gray-900" />
          </label>
          {[['prizeXp', 'Max pool XP', s.prizeXp], ['minPlayers', 'Min players', s.minPlayers], ['maxPlayers', 'Player cap', 'none'], ['questionCount', 'Questions', s.questionCount]].map(([key, label, ph]) => (
            <label key={key} className="flex flex-col gap-1 text-xs font-semibold text-gray-600">
              {label}
              <input id={`live-${key}`} type="number" min="0" placeholder={String(ph)} value={form[key]}
                     onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                     className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-gray-900" />
            </label>
          ))}
          <div className="col-span-2 sm:col-span-5 flex flex-col gap-1">
            <span className="text-xs font-semibold text-gray-600">Round mix (weight per type)</span>
            <RoundMix weights={form.weights} onChange={weights => setForm(f => ({ ...f, weights }))}
                      rounds={Number(form.questionCount) || s.questionCount} />
          </div>
          <div className="col-span-2 sm:col-span-5 border-t border-gray-100 pt-3">
            <AudiencePicker token={token} places={form.places} onChange={places => setForm(f => ({ ...f, places }))}
                            label={form.audienceLabel} onLabel={audienceLabel => setForm(f => ({ ...f, audienceLabel }))} />
          </div>
          {usesTopics(form.weights) && (
            <div className="col-span-2 sm:col-span-5">
              <TopicPicker token={token} value={form.topics} onChange={topics => setForm(f => ({ ...f, topics }))} />
            </div>
          )}
          <div className="col-span-2 sm:col-span-5">
            <SettingsOverrides globals={s} value={form.settings} onChange={settings => setForm(f => ({ ...f, settings }))} />
          </div>
          <p className="col-span-2 sm:col-span-5 text-xs text-gray-500">
            {s.concurrent
              ? `Events may overlap, even in the same place; each player is in one lobby at a time. Live seats across overlapping events: ${s.maxSeats ? s.maxSeats.toLocaleString() : 'no limit'}. Player cap: empty for none.`
              : 'One event runs at a time: a time that overlaps another event (the daily one included) is refused. Turn on "Several events at once" in Settings to allow overlaps.'}
          </p>
          <div className="col-span-2 sm:col-span-5 flex items-center gap-3">
            <Btn type="submit" variant="primary" disabled={busy || !Object.values(form.weights).some(v => v > 0)}>Schedule</Btn>
            {(form.weights.word_rush ?? 0) > 0 && (
              <span className="text-xs text-gray-500">
                Word Rush puzzles playable now: {Object.values(data.wordRushStock ?? {}).reduce((a, b) => a + b, 0)} (by difficulty {[1, 2, 3, 4, 5].map(k => `${k}: ${data.wordRushStock?.[k] ?? 0}`).join(', ')}).
                The mode and theme are copied onto the event when it starts.
              </span>
            )}
            {(form.weights.who_am_i ?? 0) > 0 && (
              <span className="text-xs text-gray-500">
                Who am I puzzles: {Object.values(data.whoStock ?? {}).reduce((a, b) => a + b, 0)} (by difficulty {[1, 2, 3].map(k => `${k}: ${data.whoStock?.[k] ?? 0}`).join(', ')}).
              </span>
            )}
            {(form.weights.map_tap ?? 0) > 0 && (
              <span className="text-xs text-gray-500">
                Map tap places: {Object.values(data.mapStock ?? {}).reduce((a, b) => a + b, 0)} (by difficulty {[1, 2, 3].map(k => `${k}: ${data.mapStock?.[k] ?? 0}`).join(', ')}).
              </span>
            )}
            {(form.weights.odd_one_out ?? 0) > 0 && (
              <span className="text-xs text-gray-500">
                Odd One Out puzzles: {Object.values(data.oddStock ?? {}).reduce((a, b) => a + b, 0)} (by difficulty {[1, 2, 3].map(k => `${k}: ${data.oddStock?.[k] ?? 0}`).join(', ')}).
              </span>
            )}
          </div>
        </form>
      </section>

      {(data.runningIds?.length > 0 || data.seatWarnings?.length > 0) && (
        <section className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-1 text-sm">
          {data.runningIds?.length > 0 && (
            <p className="text-green-700 font-semibold">
              Running now: {data.runningIds.map(id => data.events.find(e => e.id === id)?.name ?? 'KWIZ Live').join(', ')}
            </p>
          )}
          {data.seatWarnings?.map(w => (
            <p key={w.eventId} className="text-amber-700">
              {data.events.find(e => e.id === w.eventId)?.name ?? 'An event'}: its cap and the caps of {w.with.length} overlapping event(s) add up to {w.total.toLocaleString()},
              past Live's {w.maxSeats.toLocaleString()} seats{w.uncapped ? ` (and ${w.uncapped} overlapping event(s) have no cap)` : ''}. Joins past the seats are refused.
            </p>
          ))}
        </section>
      )}

      <section className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>{['Starts', 'Event', 'Status', 'Joined', 'Winners', 'Prize each', 'Lives', ''].map(h => <th key={h} className="text-left px-4 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {data.events.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-6 text-center text-gray-500">No events yet.</td></tr>
            )}
            {data.events.map(e => (
              <Fragment key={e.id}>
              <tr className={`border-t border-gray-100 cursor-pointer hover:bg-gray-50 ${openId === e.id ? 'bg-gray-50' : ''}`}
                  onClick={() => setOpenId(id => (id === e.id ? null : e.id))}>
                <td className="px-4 py-2 tabular-nums">{openId === e.id ? '▾ ' : '▸ '}{new Date(e.starts_at).toLocaleString()}</td>
                <td className="px-4 py-2 text-xs" onClick={ev => e.status === 'scheduled' && ev.stopPropagation()}>
                  <div className="font-semibold text-gray-800">{e.name ?? 'KWIZ Live'}</div>
                  {eventSummary(e) && <div className="mt-0.5 max-w-md text-cyan-800">{eventSummary(e)}</div>}
                  {e.status === 'scheduled' ? (
                    <div className="flex gap-1 mt-1">
                      <select value={e.theme_id ?? ''} disabled={busy} aria-label="Theme"
                              onChange={ev => act(() => adminFetch(`/admin/live/events/${e.id}`, { method: 'PUT', body: { themeId: ev.target.value || null } }, token))}
                              className="border border-gray-300 rounded px-1 py-0.5">
                        <option value="">Default theme</option>
                        {(data.themes ?? []).filter(t => !t.is_default).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    </div>
                  ) : null}
                  {e.status === 'scheduled' ? (
                    <EventMix event={e} rounds={e.question_count} disabled={busy}
                              onSave={weights => act(() => adminFetch(`/admin/live/events/${e.id}`, { method: 'PUT', body: { weights } }, token))} />
                  ) : (
                    <div className="text-gray-500">{mixSummary(weightsOfEvent(e), e.question_count)} · {e.theme?.name ?? e.theme_name ?? 'default theme'}
                      {e.open_reports > 0 && <span className="ml-1 text-amber-700 font-semibold">· {e.open_reports} reports</span>}</div>
                  )}
                </td>
                <td className="px-4 py-2">
                  <Badge color={STATUS_COLOR[e.status]}>{e.status}</Badge>
                  {e.practice && <span className="ml-1 text-xs text-gray-500">practice</span>}
                </td>
                <td className="px-4 py-2 tabular-nums">
                  {e.joined}{e.max_players ? ` / ${e.max_players}` : ''}
                  {e.reminded > 0 && <div className="text-xs text-gray-500">{e.reminded} reminded</div>}
                </td>
                <td className="px-4 py-2 tabular-nums">{e.status === 'finished' ? e.winners : '–'}</td>
                <td className="px-4 py-2 tabular-nums">{e.status === 'finished' ? `${e.prize_each} XP` : `up to ${e.prize_xp} XP`}</td>
                <td className="px-4 py-2 tabular-nums text-xs text-gray-600">{e.bought_lives || e.ad_lives ? `${e.bought_lives} bought · ${e.ad_lives} ad` : '–'}</td>
                <td className="px-4 py-2" onClick={ev => ev.stopPropagation()}>
                  {e.status === 'scheduled' && (
                    <div className="flex gap-2">
                      <Btn variant="success" disabled={busy || (s.concurrent ? data.runningIds?.includes(e.id) : data.running)}
                           onClick={() => act(() => adminFetch(`/admin/live/events/${e.id}/start`, { method: 'POST' }, token))}>Start now</Btn>
                      <Btn variant="danger" disabled={busy}
                           onClick={() => act(() => adminFetch(`/admin/live/events/${e.id}/cancel`, { method: 'POST' }, token))}>Cancel</Btn>
                    </div>
                  )}
                </td>
              </tr>
              {openId === e.id && (
                <tr className="border-t border-gray-100 bg-gray-50/60">
                  <td colSpan={8} className="px-4 py-4"><EventDetail id={e.id} token={token} /></td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </section>
      <SettingsSection token={token} tab="live" />
    </div>
  );
}
