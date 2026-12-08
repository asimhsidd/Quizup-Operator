// Game world: clans (standings and a map preview per country), missions, crowns, rivals and
// who Discover can find (Quizup lib/gameOps.js). Read-only. Clan boards count bot XP while
// clan_bots is on, exactly as the game does; everything else leaves bots out.
import { useEffect, useState } from 'react';
import { adminFetch, Badge, Btn, Spinner, timeAgo } from '../lib/adminUtils.jsx';
import { usePlayerStore } from '../store/playerStore';
import { StatCard, SectionHeading, Table, Pills, n } from '../components/Panels.jsx';
import SettingsSection from '../components/SettingsSection.jsx';
import { useFocusView } from '../store/navStore';

const pct = v => (v == null ? '—' : `${Math.round(v * 100)}%`);
const month = p => (p ? new Date(`${p}T00:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '—');

// GET a path, again whenever it changes
function useAdmin(path, token) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setError('');
    adminFetch(path, {}, token).then(d => { if (live) setData(d); }).catch(err => { if (live) setError(err.message); });
    return () => { live = false; };
  }, [path]);
  return { data, error };
}

// ── Clans ────────────────────────────────────────────────────────────────────

// Where the country's activity is: places as dots sized by players, on the country's
// bounds (no basemap; the game's map is in the app).
function MapPreview({ map }) {
  if (!map?.bounds) return <p className="text-sm text-gray-400">No map for this country.</p>;
  const [w, s, e, nth] = map.bounds;
  // Inner drawing area with room round it for dots and labels
  const IW = 440, IH = Math.round(IW * ((nth - s) / (e - w)) * 1.15), PAD = 20, RIGHT = 90;
  const W = IW + PAD + RIGHT, H = IH + 2 * PAD;
  const x = lng => PAD + ((lng - w) / (e - w)) * IW;
  const y = lat => PAD + ((nth - lat) / (nth - s)) * IH;
  const landmarks = new Map();
  for (const l of map.landmarks) landmarks.set(l.placeKey, [...(landmarks.get(l.placeKey) ?? []), l]);
  const max = Math.max(1, ...map.places.map(p => p.players));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-h-[460px] rounded-xl border border-[#E0E0E0] bg-sky-50/40">
      {map.places.map(p => {
        const r = p.players ? 4 + 14 * Math.sqrt(p.players / max) : 2.5;
        const lm = landmarks.get(p.key) ?? [];
        return (
          <g key={p.key}>
            <title>{`${p.name}: ${p.players} players${lm.length ? `\nLandmarks: ${lm.map(l => `${l.name} (${l.leader?.username ?? 'no leader'})`).join(', ')}` : ''}`}</title>
            <circle cx={x(p.lng)} cy={y(p.lat)} r={r}
                    fill={p.players ? (p.kind === 'city' ? '#E8453C' : '#F59E0B') : '#CBD5E1'} fillOpacity={p.players ? 0.75 : 0.6}
                    stroke="#1A1A2E" strokeWidth={lm.length ? 1.5 : 0} />
            {p.players > 0 && <text x={x(p.lng) + r + 3} y={y(p.lat) + 4} fontSize="11" fill="#1A1A2E">{p.short ?? p.name}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function Clans({ token }) {
  const openPlayer = usePlayerStore(s => s.openPlayer);
  const [cc, setCc] = useState('');
  const { data: d, error } = useAdmin(`/admin/clans${cc ? `?cc=${cc}` : ''}`, token);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <Spinner />;
  const c = d.country;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-xs text-gray-500">
        {month(d.period)} (players' local months). A city is a clan from {d.rules.minPlayers} players; below that its players
        play for their state. Bot XP {d.rules.bots ? 'counts' : 'is left out'} (clan_bots).
      </p>
      <Pills options={d.countries.map(x => [x.code, `${x.code} · ${n(x.players)}`])} value={c?.code} onChange={setCc} />
      {c && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(() => { const t = d.countries.find(x => x.code === c.code); return (<>
              <StatCard label="Players this month" value={n(t.players)} />
              <StatCard label="Clan XP" value={n(t.xp)} />
              <StatCard label="Cities with players" value={n(t.cities)} />
              <StatCard label="Teams" value={n(c.teams.length)} sub={`${c.teams.filter(x => x.kind === 'city').length} city clans`} />
            </>); })()}
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <div>
              <SectionHeading>Map preview</SectionHeading>
              <MapPreview map={c.map} />
              <p className="mt-1 text-xs text-gray-500">Red: cities, amber: states. Outlined places have topic landmarks; hover for them and their leaders.</p>
            </div>
            <div className="flex flex-col gap-6">
              <div>
                <SectionHeading>Standings</SectionHeading>
                <Table
                  cols={['#', 'Team', 'Kind', 'XP', 'Players']}
                  empty="No clan XP yet this month."
                  rows={c.teams.slice(0, 30).map((t, i) => (
                    <tr key={t.key} className="border-b border-gray-100">
                      <td className="px-4 py-2 tabular-nums text-gray-400">{i + 1}</td>
                      <td className="px-4 py-2 font-semibold text-[#1A1A2E]">{t.name}{t.kind === 'city' && t.region ? <span className="ml-1 text-xs font-normal text-gray-400">{t.region}</span> : null}</td>
                      <td className="px-4 py-2 text-xs">{t.kind === 'city' ? 'city' : `rest of state (${t.cities})`}</td>
                      <td className="px-4 py-2 tabular-nums">{n(t.xp)}</td>
                      <td className="px-4 py-2 tabular-nums">{n(t.players)}</td>
                    </tr>
                  ))}
                />
              </div>
              <div>
                <SectionHeading>States</SectionHeading>
                <Table
                  cols={['State', 'XP', 'Players', 'Cities']}
                  empty="—"
                  rows={c.states.map(s => (
                    <tr key={s.name} className="border-b border-gray-100">
                      <td className="px-4 py-2">{s.name}</td>
                      <td className="px-4 py-2 tabular-nums">{n(s.xp)}</td>
                      <td className="px-4 py-2 tabular-nums">{n(s.players)}</td>
                      <td className="px-4 py-2 tabular-nums">{n(s.cities)}</td>
                    </tr>
                  ))}
                />
              </div>
            </div>
          </div>
          {c.map.landmarks.length > 0 && (
            <div>
              <SectionHeading>Landmarks</SectionHeading>
              <Table
                cols={['Topic', 'Place', 'Players', 'Leader']}
                empty="—"
                rows={c.map.landmarks.map(l => (
                  <tr key={`${l.placeKey}${l.topicId}`} className="border-b border-gray-100">
                    <td className="px-4 py-2">{l.name}</td>
                    <td className="px-4 py-2">{l.place}</td>
                    <td className="px-4 py-2 tabular-nums">{n(l.players)}</td>
                    <td className="px-4 py-2">{l.leader ? <button type="button" onClick={() => openPlayer(l.leader.id)} className="hover:underline">{l.leader.username} · {n(l.leader.xp)} XP</button> : '—'}</td>
                  </tr>
                ))}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Missions ─────────────────────────────────────────────────────────────────

function Missions({ token }) {
  const [days, setDays] = useState(30);
  const { data: d, error } = useAdmin(`/admin/missions?days=${days}`, token);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-500 max-w-2xl">
          Each player gets {d?.counts.daily ?? '…'} daily and {d?.counts.weekly ?? '…'} weekly missions, picked from the pools by a hash.
          The picks aren't stored, so "offered" is an estimate: active player-days (or weeks) × the share of the pool each player gets.
        </p>
        <Pills options={[[7, '7 days'], [30, '30 days'], [90, '90 days']]} value={days} onChange={setDays} />
      </div>
      {!d ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Active players" value={n(d.active.players)} sub={`${n(d.active.player_days)} player-days`} />
            <StatCard label="Missions claimed" value={n(d.missions.reduce((a, m) => a + m.claims, 0))} />
            <StatCard label="Ad swaps" value={n(d.missions.reduce((a, m) => a + m.swappedOut, 0))} />
            <StatCard label="Reward track claims" value={n(d.track.reduce((a, t) => a + t.claims, 0))} />
          </div>
          {['daily', 'weekly'].map(cad => (
            <div key={cad}>
              <SectionHeading>{cad === 'daily' ? 'Daily missions' : 'Weekly missions'}</SectionHeading>
              <Table
                cols={['Mission', 'Reward', 'Offered ≈', 'Claimed', 'Rate', 'Swapped out / in']}
                empty="—"
                rows={d.missions.filter(m => m.cadence === cad).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1)).map(m => (
                  <tr key={m.key} className="border-b border-gray-100">
                    <td className="px-4 py-2"><span className="font-semibold text-[#1A1A2E]">{m.label}</span> <span className="font-mono text-[10px] text-gray-400">{m.key}</span></td>
                    <td className="px-4 py-2 tabular-nums">{m.rewardXp} XP</td>
                    <td className="px-4 py-2 tabular-nums text-gray-500">{n(m.offered)}</td>
                    <td className="px-4 py-2 tabular-nums">{n(m.claims)}</td>
                    <td className={`px-4 py-2 tabular-nums font-semibold ${m.rate != null && m.rate < 0.1 ? 'text-red-600' : ''}`}>{pct(m.rate)}</td>
                    <td className="px-4 py-2 tabular-nums text-gray-500">{cad === 'daily' ? `${m.swappedOut} / ${m.swappedIn}` : '—'}</td>
                  </tr>
                ))}
              />
            </div>
          ))}
          <div>
            <SectionHeading>Daily reward track</SectionHeading>
            <Table
              cols={['Day', 'Claims', 'XP paid']}
              empty="No claims in this window."
              rows={d.track.map(t => (
                <tr key={t.track_day} className="border-b border-gray-100">
                  <td className="px-4 py-2">Day {t.track_day}</td>
                  <td className="px-4 py-2 tabular-nums">{n(t.claims)}</td>
                  <td className="px-4 py-2 tabular-nums">{n(t.xp)}</td>
                </tr>
              ))}
            />
          </div>
        </>
      )}
    </div>
  );
}

// ── Crowns, rivals, Discover ─────────────────────────────────────────────────

function Crowns({ token }) {
  const openPlayer = usePlayerStore(s => s.openPlayer);
  const [period, setPeriod] = useState('');
  const { data: d, error } = useAdmin(`/admin/crowns${period ? `?period=${period}` : ''}`, token);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <Spinner />;
  if (!d.period) return <p className="text-sm text-gray-400">No crowns awarded yet. The crown job writes a month's winners once every time zone has finished it.</p>;
  return (
    <div className="flex flex-col gap-5">
      <Pills options={d.periods.map(p => [p.period, `${month(p.period)} · ${p.crowns}`])} value={d.period} onChange={setPeriod} />
      <div className="grid gap-6 xl:grid-cols-[1fr_2fr]">
        <div>
          <SectionHeading>Most crowns</SectionHeading>
          <Table
            cols={['Player', 'Crowns']}
            empty="—"
            rows={d.holders.map(h => (
              <tr key={h.user_id} className="border-b border-gray-100">
                <td className="px-4 py-2"><button type="button" onClick={() => openPlayer(h.user_id)} className="hover:underline">{h.username}</button>{h.is_bot && <span className="ml-1"><Badge color="bg-gray-100 text-gray-500">bot</Badge></span>}</td>
                <td className="px-4 py-2 tabular-nums">{h.crowns}</td>
              </tr>
            ))}
          />
        </div>
        <div>
          <SectionHeading>Crowns</SectionHeading>
          <Table
            cols={['Topic', 'Scope', 'Place', 'Holder', 'XP']}
            empty="—"
            rows={d.crowns.map(c => (
              <tr key={`${c.topic}${c.scope}${c.scope_key}`} className="border-b border-gray-100">
                <td className="px-4 py-2">{c.topic}</td>
                <td className="px-4 py-2 text-xs">{c.scope}</td>
                <td className="px-4 py-2">{c.place}</td>
                <td className="px-4 py-2"><button type="button" onClick={() => openPlayer(c.user_id)} className="hover:underline">{c.username}</button>{c.is_bot && <span className="ml-1 text-xs text-gray-400">bot</span>}</td>
                <td className="px-4 py-2 tabular-nums">{n(c.xp)}</td>
              </tr>
            ))}
          />
        </div>
      </div>
    </div>
  );
}

function Rivals({ token }) {
  const openPlayer = usePlayerStore(s => s.openPlayer);
  const { data: d, error } = useAdmin('/admin/rivals', token);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <Spinner />;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {d.levels.map(l => <StatCard key={l.level} label={l.name} value={n(l.pairs)} sub={`pairs with ${l.min}+ games`} />)}
      </div>
      <div>
        <SectionHeading>Busiest rivalries (real players)</SectionHeading>
        <Table
          cols={['Pair', 'Games', 'Record', 'Level', 'Last played']}
          empty="No games between real players yet."
          rows={d.top.map(r => (
            <tr key={`${r.user_lo}${r.user_hi}`} className="border-b border-gray-100">
              <td className="px-4 py-2">
                <button type="button" onClick={() => openPlayer(r.user_lo)} className="font-semibold hover:underline">{r.lo_name}</button>
                <span className="text-gray-400"> v </span>
                <button type="button" onClick={() => openPlayer(r.user_hi)} className="font-semibold hover:underline">{r.hi_name}</button>
              </td>
              <td className="px-4 py-2 tabular-nums">{r.games}</td>
              <td className="px-4 py-2 tabular-nums">{r.lo_wins}–{r.hi_wins}{r.draws ? ` (${r.draws} drawn)` : ''}</td>
              <td className="px-4 py-2 text-xs">{r.level?.name ?? '—'}</td>
              <td className="px-4 py-2 text-xs text-gray-500">{timeAgo(r.last_played_at)}</td>
            </tr>
          ))}
        />
      </div>
    </div>
  );
}

function Discover({ token }) {
  const { data: d, error } = useAdmin('/admin/discover', token);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <Spinner />;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-xs text-gray-500">Real players over 16. Findable: Discover on, location shared and known.</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Findable" value={n(d.findable)} sub={`of ${n(d.players)} players`} />
        <StatCard label="Discover off" value={n(d.opted_out)} />
        <StatCard label="Location hidden" value={n(d.location_hidden)} />
        <StatCard label="No location" value={n(d.no_location)} />
        <StatCard label="Age not asked yet" value={n(d.age_not_asked)} />
      </div>
      <div>
        <SectionHeading>Findable players by country</SectionHeading>
        <Table
          cols={['Country', 'Players', 'Cities']}
          empty="Nobody is findable yet."
          rows={d.countries.map(c => (
            <tr key={c.code} className="border-b border-gray-100">
              <td className="px-4 py-2">{c.name ?? c.code} <span className="text-xs text-gray-400">{c.code}</span></td>
              <td className="px-4 py-2 tabular-nums">{n(c.findable)}</td>
              <td className="px-4 py-2 tabular-nums">{n(c.cities)}</td>
            </tr>
          ))}
        />
      </div>
    </div>
  );
}

// The first run (Quizup docs/first-run-plan.md §8): per sign-up week, how many reached each step
// of the first session and the first week, as a share of sign-ups, and the median time from
// sign-up to it. Time to the first question is the number to watch (target under 30 s).
const dur = s => (s == null ? '' : s < 120 ? `${s}s` : s < 7200 ? `${Math.round(s / 60)}m` : s < 172800 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`);
function FirstRun({ ftue }) {
  const steps = ftue.steps.filter(st => st.key !== 'signed_up');
  return (
    <div>
      <SectionHeading>First run (new players' first session and week)</SectionHeading>
      <p className="text-xs text-gray-500 mb-2 max-w-2xl">
        Share of the week's sign-ups (people, not bots) who reached each step, and the median time from sign-up
        to it. Steps the app reports (Reached Home, first match search and question, Made it theirs) count only
        with the new first run on (Settings → Journey → New first run).
      </p>
      <Table
        cols={['Week of', 'Signed up', ...steps.map(st => st.label)]}
        empty="No sign-ups in the last 8 weeks"
        rows={ftue.cohorts.map(c => {
          const base = c.steps.signed_up?.players ?? 0;
          return (
            <tr key={c.week} className="border-b border-gray-100">
              <td className="px-4 py-2 font-semibold text-[#1A1A2E] whitespace-nowrap">{c.week}</td>
              <td className="px-4 py-2 tabular-nums">{n(base)}</td>
              {steps.map(st => {
                const v = c.steps[st.key];
                return (
                  <td key={st.key} className="px-4 py-2 tabular-nums whitespace-nowrap">
                    {share(v?.players ?? 0, base)} <span className="text-gray-400">{dur(v?.medianS)}</span>
                  </td>
                );
              })}
            </tr>
          );
        })}
      />
    </div>
  );
}

// The starter topics a new player's first match offers (Quizup docs/first-run-plan.md §4.6): three
// big buttons on YOUR FIRST MATCH. A country's own come first, then the everywhere ones (no
// country), by rank; one that isn't playable (off, not ready, or under 50 questions) is skipped,
// and flagship topics fill any gap.
function StarterTopics({ token }) {
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [msg, setMsg] = useState('');
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    adminFetch('/admin/starters', {}, token).then(d => setList(d.starters)).catch(e => setMsg(e.message));
  }, [token]);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return undefined; }
    const t = setTimeout(() => {
      adminFetch(`/admin/topics?search=${encodeURIComponent(q.trim())}&limit=8`, {}, token)
        .then(d => setFound(d.topics ?? [])).catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, token]);
  if (!list) return msg ? <p className="text-sm text-red-600">{msg}</p> : <Spinner />;

  const edit = (id, patch) => { setList(l => l.map(t => (t.id === id ? { ...t, ...patch } : t))); setDirty(true); };
  const remove = id => { setList(l => l.filter(t => t.id !== id)); setDirty(true); };
  const add = t => {
    if (!list.some(x => x.id === t.id)) {
      setList(l => [...l, { id: t.id, name: t.name, rank: l.length + 1, countries: null, question_count: t.question_count, playable: null }]);
      setDirty(true);
    }
    setQ(''); setFound([]);
  };
  const save = async () => {
    setMsg('');
    try {
      const d = await adminFetch('/admin/starters', { method: 'PUT', body: { starters: list.map(t => ({ id: t.id, rank: Number(t.rank), countries: t.countries?.length ? t.countries : null })) } }, token);
      setList(d.starters); setDirty(false); setMsg('Saved');
    } catch (e) { setMsg(e.message); }
  };

  return (
    <div>
      <SectionHeading>Starter topics (a new player's first match)</SectionHeading>
      <p className="text-xs text-gray-500 mb-2 max-w-2xl">
        Three show. A country's own come first, then the ones with no country, lowest rank first. Not playable
        (off, not ready, or under 50 questions) is skipped, and the most played flagship topics fill the gap.
      </p>
      <Table
        cols={['Topic', 'Rank', 'Countries (blank: everywhere)', 'Questions', '']}
        empty="No starters: flagship topics are offered"
        rows={list.map(t => (
          <tr key={t.id} className={`border-b border-gray-100 ${t.playable === false ? 'bg-red-50' : ''}`}>
            <td className="px-4 py-2 font-semibold text-[#1A1A2E]">{t.name}{t.playable === false && <span className="ml-2 text-xs font-semibold text-red-600">not playable</span>}</td>
            <td className="px-4 py-2"><input type="number" min={1} max={99} value={t.rank} onChange={e => edit(t.id, { rank: e.target.value })} className="w-16 px-2 py-1 border border-gray-200 rounded" /></td>
            <td className="px-4 py-2"><input value={(t.countries ?? []).join(', ')} placeholder="everywhere"
              onChange={e => edit(t.id, { countries: e.target.value.toUpperCase().split(/[\s,]+/).filter(Boolean) })}
              className="w-32 px-2 py-1 border border-gray-200 rounded" /></td>
            <td className="px-4 py-2 tabular-nums">{n(t.question_count ?? 0)}</td>
            <td className="px-4 py-2"><Btn variant="danger" onClick={() => remove(t.id)}>Remove</Btn></td>
          </tr>
        ))}
      />
      <div className="mt-2 flex flex-wrap items-start gap-3">
        <div className="relative">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Add a topic…" className="w-64 px-3 py-1.5 border border-gray-200 rounded-lg text-sm" />
          {found.length > 0 && (
            <div className="absolute z-10 mt-1 w-64 bg-white border border-gray-200 rounded-lg shadow">
              {found.map(t => (
                <button key={t.id} type="button" onClick={() => add(t)} className="block w-full text-left px-3 py-1.5 text-sm hover:bg-gray-50">
                  {t.name} <span className="text-gray-400">{n(t.question_count ?? 0)} q</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <Btn variant="primary" disabled={!dirty} onClick={save}>Save starters</Btn>
        {msg && <span className="text-xs text-gray-500 self-center">{msg}</span>}
      </div>
    </div>
  );
}

// The player journey (Quizup docs/journey-plan.md §7): the rungs players stand on now, the ladder
// by sign-up week, and every next-step card per placement.
const share = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
function Journey({ token }) {
  const [days, setDays] = useState(30);
  const [by, setBy] = useState(7);
  const { data: d, error } = useAdmin(`/admin/journey?weeks=8&days=${days}`, token);
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!d) return <Spinner />;
  const total = d.now.reduce((a, r) => a + r.players, 0);
  return (
    <div className="flex flex-col gap-5">
      <p className="text-xs text-gray-500 max-w-2xl">
        Rungs: {d.rungs.map((r, i) => `${i} ${r}`).join(' · ')}. A rung is recorded the first time the app
        asks after it's reached, and never goes down. The two steps to watch: 2 → 3 (does anyone bring a
        person in?) and 4 → 5 (do guests become hosts?).
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-7">
        {d.rungs.map((r, i) => {
          const c = d.now.find(x => x.rung === i)?.players ?? 0;
          return <StatCard key={r} label={`${i} ${r}`} value={n(c)} sub={share(c, total)} />;
        })}
      </div>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionHeading>The ladder by sign-up week</SectionHeading>
          <Pills options={[[1, 'By day 1'], [7, 'By day 7'], [30, 'By day 30']]} value={by} onChange={setBy} />
        </div>
        <Table
          cols={['Week of', 'Players', ...d.rungs.slice(1).map((r, i) => `${i + 1} ${r}`)]}
          empty="No sign-ups in the last 8 weeks"
          rows={d.cohorts.map(c => (
            <tr key={c.week} className="border-b border-gray-100">
              <td className="px-4 py-2 font-semibold text-[#1A1A2E]">{c.week}</td>
              <td className="px-4 py-2 tabular-nums">{n(c.players)}</td>
              {[1, 2, 3, 4, 5, 6].map(r => (
                <td key={r} className="px-4 py-2 tabular-nums">{share(c.reached[r]?.[by] ?? 0, c.players)}</td>
              ))}
            </tr>
          ))}
        />
      </div>
      {d.ftue && <FirstRun ftue={d.ftue} />}
      <StarterTopics token={token} />
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionHeading>Next-step cards</SectionHeading>
          <Pills options={[[7, '7 days'], [30, '30 days'], [90, '90 days']]} value={days} onChange={setDays} />
        </div>
        <p className="text-xs text-gray-500 mb-2">
          Converted: the card's step was reached within 7 days. Flagged for a rewrite: {n(d.flag.minShows)}+ shows under {Math.round(d.flag.tapRate * 100)}% taps.
        </p>
        <Table
          cols={['Card', 'Where', 'Shown', 'Tapped', 'Dismissed', 'Converted']}
          empty="No cards shown yet"
          rows={d.cards.map(c => (
            <tr key={`${c.card}|${c.moment}`} className={`border-b border-gray-100 ${c.flagged ? 'bg-red-50' : ''}`}>
              <td className="px-4 py-2 font-mono text-xs text-[#1A1A2E]">{c.card}{c.flagged && <span className="ml-2 font-sans font-semibold text-red-600">rewrite</span>}</td>
              <td className="px-4 py-2 text-gray-500">{c.moment || '—'}</td>
              <td className="px-4 py-2 tabular-nums">{n(c.shown)}</td>
              <td className="px-4 py-2 tabular-nums">{n(c.tapped)} <span className="text-gray-400">{share(c.tapped, c.shown)}</span></td>
              <td className="px-4 py-2 tabular-nums">{n(c.dismissed)}</td>
              <td className="px-4 py-2 tabular-nums">{n(c.converted)} <span className="text-gray-400">{share(c.converted, c.shown)}</span></td>
            </tr>
          ))}
        />
      </div>
    </div>
  );
}

const VIEWS = [['clans', 'Clans'], ['missions', 'Missions'], ['crowns', 'Crowns'], ['rivals', 'Rivals'], ['discover', 'Discover'], ['journey', 'Journey']];

export default function GameWorldTab({ token }) {
  const [view, setView] = useState('clans');
  const [key, setKey] = useState(0);
  useFocusView('world', setView);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pills options={VIEWS} value={view} onChange={setView} />
        <Btn variant="ghost" onClick={() => setKey(k => k + 1)}>Refresh</Btn>
      </div>
      <div key={`${view}${key}`}>
        {view === 'clans' && <Clans token={token} />}
        {view === 'missions' && <Missions token={token} />}
        {view === 'crowns' && <Crowns token={token} />}
        {view === 'rivals' && <Rivals token={token} />}
        {view === 'discover' && <Discover token={token} />}
        {view === 'journey' && <Journey token={token} />}
      </div>
      <SettingsSection key={view} token={token} tab="world" view={view} />
    </div>
  );
}
