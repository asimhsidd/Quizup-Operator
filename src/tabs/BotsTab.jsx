import { useEffect, useRef, useState } from 'react';
import { Fragment } from 'react';
import { useToastStore } from '../lib/toastStore';
import { adminFetch, Btn, Spinner, SortableTableHeader, makeSortHandler, multiSort, API } from '../lib/adminUtils.jsx';
import { fmtXp } from '../lib/fmt';
import SettingsSection from '../components/SettingsSection.jsx';

function fmtTimeAgo(dateStr) {
  if (!dateStr) return 'Never';
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (diff < 60)   return `${Math.round(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

const TIER_COLOR = {
  easy:   'bg-green-100 text-green-700',
  medium: 'bg-amber-100 text-amber-700',
  hard:   'bg-red-100 text-red-700',
};

const REGION_FLAG = { AU: '🇦🇺', GB: '🇬🇧', CA: '🇨🇦', NZ: '🇳🇿', IE: '🇮🇪', US: '🇺🇸', EU: '🇪🇺' };

// Where a new bot lives (the backend's HOME_COUNTRIES in lib/botHomes.js). Spread takes the next
// free suburb on the list, which keeps the AU 40% · UK 24% · Canada 16% · NZ 10% · Ireland 10% split.
const HOME_OPTIONS = [
  { code: '',   label: 'Spread (next free home: AU 40% · UK 24% · CA 16% · NZ 10% · IE 10%)' },
  { code: 'AU', label: '🇦🇺 Australia' },
  { code: 'GB', label: '🇬🇧 United Kingdom' },
  { code: 'CA', label: '🇨🇦 Canada' },
  { code: 'NZ', label: '🇳🇿 New Zealand' },
  { code: 'IE', label: '🇮🇪 Ireland' },
];

function MatchHistoryRow({ bot, token, onClose }) {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToast } = useToastStore();

  useEffect(() => {
    adminFetch(`/admin/bots/${bot.id}/matches?limit=50`, {}, token)
      .then(d => setMatches(d.matches ?? []))
      .catch(err => addToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [bot.id]);

  return (
    <tr>
      <td colSpan={7} className="px-0 py-0 border-b border-[#E0E0E0]">
        <div className="bg-gray-50 border-t border-[#E0E0E0]">
          <div className="flex items-center justify-between px-4 py-2 border-b border-[#E0E0E0]">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">
              Match History vs Real Users
            </span>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-sm leading-none">✕</button>
          </div>
          {loading ? (
            <div className="py-6 flex justify-center"><Spinner /></div>
          ) : matches.length === 0 ? (
            <p className="text-center text-gray-400 py-6 text-sm">No matches yet.</p>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-gray-50 border-b border-[#E0E0E0]">
                  <tr className="text-left text-xs text-gray-500 uppercase">
                    <th className="px-4 py-2 font-semibold">Opponent</th>
                    <th className="px-4 py-2 font-semibold">Topic</th>
                    <th className="px-4 py-2 font-semibold">Score</th>
                    <th className="px-4 py-2 font-semibold">Date</th>
                    <th className="px-4 py-2 font-semibold">Who Won</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.map(m => {
                    const botWon  = m.result === 'win';
                    const isDraw  = m.result === 'draw';
                    return (
                      <tr key={m.id} className="border-b border-gray-100 hover:bg-white">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            {m.real_user_avatar
                              ? <img src={m.real_user_avatar} className="w-6 h-6 rounded-full object-cover" alt="" />
                              : <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-[10px] font-bold">{m.real_user_name?.[0]}</div>
                            }
                            <span className="text-[#1A1A2E] font-medium text-xs">{m.real_user_name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-gray-600 text-xs">
                          {m.topic_icon} {m.topic_name ?? '—'}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-mono text-gray-500">
                          {m.bot_score}–{m.real_score}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-gray-400">{fmtTimeAgo(m.created_at)}</td>
                        <td className="px-4 py-2.5">
                          {isDraw ? (
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Draw</span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              {botWon ? (
                                <>
                                  {bot.avatar_url
                                    ? <img src={bot.avatar_url} className="w-4 h-4 rounded-full object-cover" alt="" />
                                    : <div className="w-4 h-4 rounded-full bg-gray-200 flex items-center justify-center text-[8px] font-bold">{bot.username[0]}</div>
                                  }
                                  <span className="text-xs font-semibold text-green-700">{bot.username}</span>
                                </>
                              ) : (
                                <>
                                  {m.real_user_avatar
                                    ? <img src={m.real_user_avatar} className="w-4 h-4 rounded-full object-cover" alt="" />
                                    : <div className="w-4 h-4 rounded-full bg-gray-200 flex items-center justify-center text-[8px] font-bold">{m.real_user_name?.[0]}</div>
                                  }
                                  <span className="text-xs font-semibold text-blue-700">{m.real_user_name}</span>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}

function CreateBotPanel({ token, onClose, onCreated }) {
  const [form, setForm] = useState({
    firstName: '', gender: 'male', tier: 'medium',
    homeCountry: '', active: true,
  });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const { addToast } = useToastStore();

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  function handleFile(f) {
    if (!f) return;
    setFile(f);
    const url = URL.createObjectURL(f);
    setPreview(url);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!file) { setError('Avatar image is required'); return; }
    if (form.firstName.trim().length < 2) { setError('First name must be at least 2 characters'); return; }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('avatar',          file);
      fd.append('firstName',       form.firstName.trim());
      fd.append('gender',          form.gender);
      fd.append('tier',            form.tier);
      fd.append('homeCountry',     form.homeCountry);
      fd.append('active',          String(form.active));

      const res = await fetch(`${API}/admin/bots`, {
        method: 'POST',
        headers: { 'x-admin-token': token },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      addToast(`Bot ${form.firstName} created!`, 'success');
      onCreated(data.bot);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/40" onClick={onClose} />
      <div className="w-full max-w-md bg-white shadow-2xl flex flex-col h-full overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E0E0E0]">
          <h3 className="font-extrabold text-[#1A1A2E] text-base">Create Bot</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-xl leading-none">✕</button>
        </div>
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          {/* Avatar upload */}
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-2">Profile Picture *</label>
            <div
              className="flex items-center gap-4 cursor-pointer"
              onClick={() => fileRef.current?.click()}
            >
              {preview
                ? <img src={preview} className="w-16 h-16 rounded-full object-cover border-2 border-[#E8453C]/30" alt="" />
                : <div className="w-16 h-16 rounded-full bg-gray-100 border-2 border-dashed border-gray-300 flex items-center justify-center text-gray-400 text-2xl">+</div>
              }
              <div>
                <div className="text-sm font-semibold text-[#E8453C]">Upload photo</div>
                <div className="text-xs text-gray-400">JPG, PNG — max 10MB</div>
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden"
              onChange={e => { handleFile(e.target.files[0]); e.target.value = ''; }} />
          </div>

          {/* First name */}
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">First Name *</label>
            <input
              value={form.firstName}
              onChange={e => set('firstName', e.target.value)}
              placeholder="e.g. Alex"
              className="w-full border border-[#E0E0E0] rounded-lg px-3 py-2 text-sm text-[#1A1A2E] focus:outline-none focus:border-[#E8453C]"
              required
            />
          </div>

          {/* Gender + Tier */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">Gender</label>
              <select value={form.gender} onChange={e => set('gender', e.target.value)}
                className="w-full border border-[#E0E0E0] rounded-lg px-3 py-2 text-sm text-[#1A1A2E] focus:outline-none focus:border-[#E8453C] bg-white">
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">Skill Tier</label>
              <select value={form.tier} onChange={e => set('tier', e.target.value)}
                className="w-full border border-[#E0E0E0] rounded-lg px-3 py-2 text-sm text-[#1A1A2E] focus:outline-none focus:border-[#E8453C] bg-white">
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </div>

          {/* Location */}
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Country</label>
            <select value={form.homeCountry} onChange={e => set('homeCountry', e.target.value)}
              className="w-full border border-[#E0E0E0] rounded-lg px-3 py-2 text-sm text-[#1A1A2E] focus:outline-none focus:border-[#E8453C] bg-white">
              {HOME_OPTIONS.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
            </select>
            <p className="text-[11px] text-gray-400 mt-1">The bot gets a real suburb as soon as it's created, so it counts for clans, the map and Near you straight away.</p>
          </div>

          {/* Active toggle */}
          <label className="flex items-center gap-3 cursor-pointer">
            <div className={`w-10 h-6 rounded-full transition-colors relative ${form.active ? 'bg-green-500' : 'bg-gray-300'}`}
              onClick={() => set('active', !form.active)}>
              <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${form.active ? 'left-5' : 'left-1'}`} />
            </div>
            <span className="text-sm text-gray-700 font-medium">Active (available for matchmaking)</span>
          </label>

          {error && <p className="text-red-500 text-xs">{error}</p>}
        </form>
        <div className="px-5 py-4 border-t border-[#E0E0E0] flex gap-2 justify-end">
          <Btn onClick={onClose} variant="ghost">Cancel</Btn>
          <Btn onClick={handleSubmit} variant="primary" disabled={saving || !file || !form.firstName.trim()}>
            {saving ? 'Creating…' : 'Create Bot'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

// Random matches per topic (GET /admin/queue-health): how many of players' matches were
// against a person, and how long they waited. A topic where most matches are already
// against people is the evidence for switching bots off.
const READY_SHARE = 0.7;
const READY_MIN_MATCHES = 30;

function pct(n, total) { return total ? `${Math.round((n / total) * 100)}%` : '—'; }
function secs(ms) { return ms == null ? '—' : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)}s`; }

// Bot-hosted open rooms (docs/public-rooms-plan.md §5 in the app repo), per country: rooms bots
// opened, how many a person joined and played, the people who came, and those of them who later
// hosted a room of their own. The evidence for fewer bot rooms.
function BotRooms({ rows }) {
  return (
    <div className="mt-5">
      <h4 className="font-extrabold text-[#1A1A2E] text-sm mb-1">Bot rooms</h4>
      <div className="text-xs text-gray-400 mb-2">
        Open rooms hosted by bots (Config → Rooms → Bot hosts). Joined: a person came in. Played: at least one game finished.
        Later hosted: people who came and afterwards made a room of their own.
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-400 border-b border-gray-100">
              <th className="px-3 py-2">Country</th>
              <th className="px-3 py-2">Opened</th>
              <th className="px-3 py-2">Joined</th>
              <th className="px-3 py-2">Played</th>
              <th className="px-3 py-2">Games</th>
              <th className="px-3 py-2">People</th>
              <th className="px-3 py-2">Later hosted</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.country ?? '—'} className="border-b border-gray-50">
                <td className="px-3 py-2 font-semibold text-[#1A1A2E]">{r.country ?? '—'}</td>
                <td className="px-3 py-2">{r.opened}</td>
                <td className="px-3 py-2">{r.joined} <span className="text-gray-400">{pct(r.joined, r.opened)}</span></td>
                <td className="px-3 py-2">{r.played} <span className="text-gray-400">{pct(r.played, r.opened)}</span></td>
                <td className="px-3 py-2">{r.games}</td>
                <td className="px-3 py-2">{r.people}</td>
                <td className="px-3 py-2 font-bold">{r.later_hosted} <span className="text-gray-400 font-normal">{pct(r.later_hosted, r.people)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// People's open rooms, with and without a bot that joined (docs/public-rooms-plan.md §6 in the app
// repo), per country. If the "with bots" row starts more rooms without people leaving or hosting
// less, bot joins help; if not, switch them off (Config → Rooms → Bots join people's rooms).
function BotJoins({ rows }) {
  return (
    <div className="mt-5">
      <h4 className="font-extrabold text-[#1A1A2E] text-sm mb-1">Bots in people's rooms</h4>
      <div className="text-xs text-gray-400 mb-2">
        People's open rooms, with a bot that joined against none. Started: at least one game finished.
        Hosted again: the host opened another room within 7 days.
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-400 border-b border-gray-100">
              <th className="px-3 py-2">Country</th>
              <th className="px-3 py-2">Bots</th>
              <th className="px-3 py-2">Rooms</th>
              <th className="px-3 py-2">Started</th>
              <th className="px-3 py-2">Games</th>
              <th className="px-3 py-2">Hosted again</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={`${r.country ?? '—'}-${r.with_bots}`} className="border-b border-gray-50">
                <td className="px-3 py-2 font-semibold text-[#1A1A2E]">{r.country ?? '—'}</td>
                <td className="px-3 py-2">{r.with_bots ? 'Joined' : 'None'}</td>
                <td className="px-3 py-2">{r.rooms}</td>
                <td className="px-3 py-2">{r.started} <span className="text-gray-400">{pct(r.started, r.rooms)}</span></td>
                <td className="px-3 py-2">{r.games}</td>
                <td className="px-3 py-2 font-bold">{r.hosted_again} <span className="text-gray-400 font-normal">{pct(r.hosted_again, r.rooms)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function QueueHealth({ token }) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const { addToast } = useToastStore();

  useEffect(() => {
    let live = true;
    setData(null);
    adminFetch(`/admin/queue-health?days=${days}`, {}, token)
      .then(d => { if (live) setData(d); })
      .catch(err => addToast(err.message, 'error'));
    return () => { live = false; };
  }, [days]);

  const t = data?.total;
  return (
    <div className="bg-white border border-[#E0E0E0] shadow-sm rounded-xl p-5">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <h3 className="font-extrabold text-[#1A1A2E] text-base">Queue health</h3>
        <select
          value={days}
          onChange={e => setDays(parseInt(e.target.value))}
          className="border border-[#E0E0E0] rounded-lg px-3 py-1.5 text-sm text-[#1A1A2E] bg-white"
        >
          {[1, 7, 30, 90].map(n => <option key={n} value={n}>Last {n === 1 ? '24 hours' : `${n} days`}</option>)}
        </select>
      </div>
      <div className="text-xs text-gray-400 mb-4">
        Who players met in random matches. &ldquo;Ready for fewer bots&rdquo; marks a topic where at least {Math.round(READY_SHARE * 100)}% of
        {' '}{READY_MIN_MATCHES}+ matches were against a person. Search times leave out lifelines-first
        matches (Lucky Spin, the live board, a first match), where the wait is the player choosing lifelines:
        that&rsquo;s the &ldquo;Picking lifelines first&rdquo; figure. Time to first question runs from joining to round 1.
        Abandoned counts searches left, lifeline screens never tapped and loadouts the player left or let run out, out of those plus
        matches played. Being left behind by the opponent or a server failure doesn&rsquo;t count.
      </div>
      {!data ? <Spinner /> : !t?.matches ? (
        <div className="text-sm text-gray-400 py-4">No random matches in this period.</div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            {[
              ['Matches', t.matches],
              ['Against a person', pct(t.vs_human, t.matches)],
              ['Against a bot', pct(t.vs_bot + t.vs_seeded, t.matches)],
              ['Median search wait', secs(t.median_wait_ms)],
              ['Slowest 10% search', secs(t.p90_wait_ms)],
              ['Time to first question', secs(t.median_first_question_ms)],
              ['Abandoned', pct(t.abandoned, t.abandoned + t.matches)],
              ['Picking lifelines first', secs(t.median_pick_ms)],
            ].map(([label, value]) => (
              <div key={label} className="bg-gray-50 rounded-lg px-3 py-2">
                <div className="text-xs text-gray-400">{label}</div>
                <div className="text-lg font-extrabold text-[#1A1A2E]">{value}</div>
              </div>
            ))}
          </div>
          {data.daily.length > 1 && (
            <div className="text-xs text-gray-500 mb-4 flex flex-wrap gap-x-3 gap-y-1">
              <span className="font-semibold">Against a person by day:</span>
              {data.daily.map(d => (
                <span key={d.day}>{new Date(d.day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} {pct(d.vs_human, d.matches)}</span>
              ))}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-400 border-b border-gray-100">
                  <th className="px-3 py-2">Topic</th>
                  <th className="px-3 py-2">Matches</th>
                  <th className="px-3 py-2">Players</th>
                  <th className="px-3 py-2">vs person</th>
                  <th className="px-3 py-2">vs bot after wait</th>
                  <th className="px-3 py-2">vs waiting bot</th>
                  <th className="px-3 py-2">Median wait</th>
                  <th className="px-3 py-2">Abandoned</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {data.topics.map(r => {
                  const ready = r.matches >= READY_MIN_MATCHES && r.vs_human / r.matches >= READY_SHARE;
                  return (
                    <tr key={r.topic_id} className="border-b border-gray-50">
                      <td className="px-3 py-2 font-semibold text-[#1A1A2E]">{r.name}</td>
                      <td className="px-3 py-2">{r.matches}</td>
                      <td className="px-3 py-2">{r.players}</td>
                      <td className="px-3 py-2 font-bold">{pct(r.vs_human, r.matches)}</td>
                      <td className="px-3 py-2 text-gray-500">{pct(r.vs_bot, r.matches)}</td>
                      <td className="px-3 py-2 text-gray-500">{pct(r.vs_seeded, r.matches)}</td>
                      <td className="px-3 py-2 text-gray-500">{secs(r.median_wait_ms)}</td>
                      <td className="px-3 py-2 text-gray-500">{pct(r.abandoned, r.abandoned + r.matches)}</td>
                      <td className="px-3 py-2">
                        {ready && <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">Ready for fewer bots</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {data?.botRooms?.length > 0 && <BotRooms rows={data.botRooms} />}
      {data?.botJoins?.length > 0 && <BotJoins rows={data.botJoins} />}
    </div>
  );
}

export default function BotsTab({ token }) {
  const [bots, setBots]             = useState([]);
  const [loading, setLoading]       = useState(true);
  const [settings, setSettings]     = useState({});
  const [editSettings, setEditSettings] = useState({});
  const [savingSettings, setSavingSettings] = useState({});
  const [drawerBot, setDrawerBot]   = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [botSortKeys, setBotSortKeys] = useState([]);
  const handleBotSort = makeSortHandler(setBotSortKeys);
  const { addToast } = useToastStore();

  async function load() {
    setLoading(true);
    try {
      const [botsData, settingsData] = await Promise.all([
        adminFetch('/admin/bots', {}, token),
        adminFetch('/admin/bot-settings', {}, token),
      ]);
      setBots(botsData);
      setSettings(settingsData);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function toggleActive(bot) {
    try {
      await adminFetch(`/admin/bots/${bot.id}/active`, { method: 'PATCH', body: { active: !bot.bot_active } }, token);
      setBots(bs => bs.map(b => b.id === bot.id ? { ...b, bot_active: !b.bot_active } : b));
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function saveSetting(key) {
    const meta = SETTINGS_META.find(m => m.key === key);
    const val  = editSettings[key];
    if (!val || isNaN(parseInt(val))) return;
    const dbValue = meta?.isMs ? parseInt(val) * 1000 : parseInt(val);
    setSavingSettings(s => ({ ...s, [key]: true }));
    try {
      await adminFetch('/admin/bot-settings', { method: 'PATCH', body: { key, value: String(dbValue) } }, token);
      setSettings(s => ({ ...s, [key]: dbValue }));
      setEditSettings(e => { const n = { ...e }; delete n[key]; return n; });
      addToast('Setting saved', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSavingSettings(s => ({ ...s, [key]: false }));
    }
  }

  async function saveSettingDirect(key, value) {
    try {
      await adminFetch('/admin/bot-settings', { method: 'PATCH', body: { key, value: String(value) } }, token);
      setSettings(s => ({ ...s, [key]: value }));
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  const sorted = multiSort(bots, botSortKeys);

  const BOT_COLS = [
    { label: 'Bot',         key: 'username'          },
    { label: 'Location',    key: 'location'          },
    { label: 'Tier',        key: 'bot_tier'          },
    { label: 'XP',          key: 'total_xp'          },
    { label: 'Matches',     key: 'real_user_matches' },
    { label: 'Last Active', key: 'last_game_at'      },
    { label: 'Active',      key: 'bot_active'        },
  ];

  const SETTINGS_META = [
    { key: 'matchmaking_bot_delay_ms',               label: 'Matchmaking bot delay',   unit: 's', isMs: true, hint: 'Wait before a bot joins when no real player is found, plus up to 3s at random (default 8s)' },
    { key: 'scheduler_min_delay_ms',                 label: 'Tick interval min',       unit: 's', isMs: true, hint: 'Minimum time between global bot activity ticks (default 60s)' },
    { key: 'scheduler_max_delay_ms',                 label: 'Tick interval max',       unit: 's', isMs: true, hint: 'Maximum time between global bot activity ticks (default 180s = 3 min)' },
    { key: 'bot_cooldown_ms',                        label: 'Per-bot cooldown',        unit: 's', isMs: true, hint: 'How long before the same bot can act again (default 900s = 15 min)' },
    { key: 'max_challenges_per_online_user_per_day', label: 'Max challenges per user/day', unit: '',  isMs: false, hint: 'Max bot challenges a single real user can receive in 24 hours (default 3)' },
    { key: 'challenge_weight_player',                label: 'Challenge topic: theirs',  unit: 'weight', isMs: false, hint: 'Weight for one of the player\'s own topics (most played, rising, looked at). The three weights are relative: 50 · 50 · 0 is half and half. 0 = never (default 50)' },
    { key: 'challenge_weight_bot',                   label: 'Challenge topic: bot\'s favourite', unit: 'weight', isMs: false, hint: 'Weight for one of the challenging bot\'s three favourite topics. 0 = never (default 50)' },
    { key: 'challenge_weight_new',                   label: 'Challenge topic: new to them', unit: 'weight', isMs: false, hint: 'Weight for a topic the player has never played: one they looked at, or one of the 10 most popular in their country. Turns topics into favourites. 0 = off (default 0)' },
    { key: 'queue_seed_topics',                      label: 'Topics with a bot waiting', unit: '', isMs: false, hint: 'Topics that keep a bot waiting in their queue at the market\'s busiest hour, so the header pill shows a match to join; quieter hours get fewer by the busy hours below. 0 turns it off (default 3)' },
    { key: 'queue_seed_min',                         label: 'Topics with a bot waiting at night', unit: '', isMs: false, hint: 'Never fewer than this, however quiet the hour, filled by bots awake in their own time (default 2)' },
    { key: 'queue_seed_pool',                        label: 'Popular pool',            unit: '',  isMs: false, hint: 'Those topics are drawn from this many of the ones people played most this week, then this month. Slots it can\'t fill go to discovery (default 30)' },
    { key: 'queue_seed_discovery',                   label: 'Discovery topics',        unit: '',  isMs: false, hint: 'How many of them walk the library instead: new topics first, then the ones longest without a bot, one per category. 0 = popular only, unless popular runs short (default 1)' },
    { key: 'queue_seed_per_topic',                   label: 'Bots waiting per topic',  unit: '',  isMs: false, hint: 'How many bots wait in each of those topics (default 1)' },
    { key: 'queue_seed_stay_ms',                     label: 'Waiting bot stays',       unit: 's', isMs: true, hint: 'Each waits about this long (±50%) and leaves; another may take its place (default 90s)' },
  ];

  const challengeOfflineEnabled = !!settings['bots_challenge_offline_users'];

  if (loading) return <Spinner />;

  return (
    <div className="flex flex-col gap-6">
      {/* Settings */}
      <div className="bg-white border border-[#E0E0E0] shadow-sm rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-extrabold text-[#1A1A2E] text-base">Bot Settings</h3>
          {/* Master switch */}
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <span className="text-sm font-semibold text-[#1A1A2E]">Bots Enabled</span>
            <div className="relative">
              <input
                type="checkbox"
                className="sr-only"
                checked={!!settings['bots_enabled']}
                onChange={e => saveSettingDirect('bots_enabled', e.target.checked ? 1 : 0)}
              />
              <div
                onClick={() => saveSettingDirect('bots_enabled', settings['bots_enabled'] ? 0 : 1)}
                className={`w-11 h-6 rounded-full cursor-pointer transition-colors ${settings['bots_enabled'] ? 'bg-green-500' : 'bg-gray-300'}`}
              />
              <div
                onClick={() => saveSettingDirect('bots_enabled', settings['bots_enabled'] ? 0 : 1)}
                className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform cursor-pointer ${settings['bots_enabled'] ? 'translate-x-5' : 'translate-x-0'}`}
              />
            </div>
          </label>
        </div>
        <div className={`flex flex-col gap-4 max-w-lg ${!settings['bots_enabled'] ? 'opacity-50 pointer-events-none' : ''}`}>
          {SETTINGS_META.map(({ key, label, hint, unit, isMs }) => {
            const rawDb   = settings[key] ?? '';
            const display = rawDb !== '' && isMs ? String(Math.round(Number(rawDb) / 1000)) : String(rawDb);
            const draft   = editSettings[key] ?? display;
            const dirty   = editSettings[key] !== undefined && editSettings[key] !== display;
            return (
              <div key={key} className="flex flex-col gap-1.5">
                <div className="text-sm font-semibold text-[#1A1A2E]">
                  {label}{unit ? <span className="ml-1 text-xs font-normal text-gray-400">({unit})</span> : null}
                </div>
                <div className="text-xs text-gray-400">{hint}</div>
                <div className="flex gap-2 items-center">
                  <input
                    type="number"
                    value={draft}
                    onChange={e => setEditSettings(es => ({ ...es, [key]: e.target.value }))}
                    className="w-36 border border-[#E0E0E0] rounded-lg px-3 py-2 text-sm text-[#1A1A2E] focus:outline-none focus:border-[#E8453C]"
                  />
                  {dirty && (
                    <Btn onClick={() => saveSetting(key)} variant="success" disabled={savingSettings[key]}>
                      {savingSettings[key] ? 'Saving…' : 'Save'}
                    </Btn>
                  )}
                  {dirty && (
                    <Btn onClick={() => setEditSettings(es => { const n = { ...es }; delete n[key]; return n; })} variant="ghost">
                      Cancel
                    </Btn>
                  )}
                </div>
              </div>
            );
          })}

          {/* Divider */}
          <div className="border-t border-[#E0E0E0] my-1" />

          {/* Checkboxes */}
          {[
            { key: 'bots_challenge_real_users',    label: 'Bots challenge real users',           hint: 'Allow bots to proactively send challenges to real users' },
            { key: 'bots_accept_challenges',        label: 'Bots accept challenges from real users', hint: 'Allow bots to accept challenges sent by real users. If off, bot challenges are immediately declined.' },
            { key: 'bots_challenge_offline_users',  label: 'Bots challenge offline real users',  hint: 'Allow bots to challenge users who are not currently online' },
          ].map(({ key, label, hint }) => (
            <div key={key} className="flex flex-col gap-1">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={!!settings[key]}
                  onChange={e => saveSettingDirect(key, e.target.checked ? 1 : 0)}
                  className="w-4 h-4 accent-[#1A1A2E] cursor-pointer"
                />
                <span className="text-sm font-semibold text-[#1A1A2E]">{label}</span>
              </label>
              <div className="text-xs text-gray-400 ml-6">{hint}</div>
            </div>
          ))}

          {/* Divider */}
          <div className="border-t border-[#E0E0E0] my-1" />

          {/* Challenge cap dropdowns */}
          {[
            { key: 'max_challenges_per_online_user_per_day',  label: 'Max bot challenges per online user per 24 hours',  disabled: false },
            { key: 'max_challenges_per_offline_user_per_day', label: 'Max bot challenges per offline user per 24 hours', disabled: !challengeOfflineEnabled },
          ].map(({ key, label, disabled }) => (
            <div key={key} className={`flex flex-col gap-1.5 ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
              <div className="text-sm font-semibold text-[#1A1A2E]">{label}</div>
              <select
                value={settings[key] ?? 3}
                onChange={e => saveSettingDirect(key, parseInt(e.target.value))}
                disabled={disabled}
                className="w-24 border border-[#E0E0E0] rounded-lg px-3 py-2 text-sm text-[#1A1A2E] bg-white focus:outline-none focus:border-[#E8453C]"
              >
                {[1,2,3,4,5,6,7,8,9,10].map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      <QueueHealth token={token} />

      {/* Bot list */}
      <div>
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="font-extrabold text-[#1A1A2E] text-base">
            Bots ({bots.length})
            <span className="ml-2 text-xs font-normal text-gray-400">
              {bots.filter(b => b.bot_active).length} active
            </span>
          </h3>
          <div className="flex items-center gap-2">
            <Btn onClick={() => setShowCreate(true)} variant="primary">+ Create Bot</Btn>
            <Btn onClick={load} variant="ghost">Refresh</Btn>
          </div>
        </div>

        <div className="overflow-x-auto bg-white border border-[#E0E0E0] rounded-xl shadow-sm">
          <table className="w-full text-sm">
            <SortableTableHeader columns={BOT_COLS} sortKeys={botSortKeys} onSort={handleBotSort} />
            <tbody>
              {sorted.map(bot => (
                <Fragment key={bot.id}>
                  <tr className={`border-b border-gray-100 ${drawerBot?.id === bot.id ? 'bg-blue-50' : 'hover:bg-gray-50'}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {bot.avatar_url
                          ? <img src={bot.avatar_url} className="w-8 h-8 rounded-full object-cover shrink-0" alt="" />
                          : <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold shrink-0">{bot.username[0]}</div>
                        }
                        <span className="font-semibold text-[#1A1A2E]">{bot.username}</span>
                        {bot.bot_role === 'host' && <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-pink-100 text-pink-700" title="Hosts open rooms; no other bot job">Room host</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">
                      {REGION_FLAG[bot.bot_location?.region] || ''} {bot.bot_location?.city ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full capitalize ${TIER_COLOR[bot.bot_tier] ?? 'bg-gray-100 text-gray-500'}`}>
                        {bot.bot_tier ?? '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-cyan-600 font-bold text-xs">{fmtXp(bot.total_xp)}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setDrawerBot(drawerBot?.id === bot.id ? null : bot)}
                        className="text-cyan-600 font-bold text-xs underline-offset-2 hover:underline"
                      >
                        {bot.real_user_matches ?? 0}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">{fmtTimeAgo(bot.last_game_at)}</td>
                    <td className="px-4 py-3">
                      {/* Toggle switch */}
                      <div
                        className={`w-9 h-5 rounded-full cursor-pointer transition-colors relative ${bot.bot_active ? 'bg-green-500' : 'bg-gray-300'}`}
                        onClick={() => toggleActive(bot)}
                      >
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${bot.bot_active ? 'left-4' : 'left-0.5'}`} />
                      </div>
                    </td>
                  </tr>
                  {drawerBot?.id === bot.id && (
                    <MatchHistoryRow bot={bot} token={token} onClose={() => setDrawerBot(null)} />
                  )}
                </Fragment>
              ))}
              {sorted.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center text-gray-400 py-8 text-sm">No bots found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <CreateBotPanel
          token={token}
          onClose={() => setShowCreate(false)}
          onCreated={bot => {
            setBots(bs => [bot, ...bs]);
            setShowCreate(false);
          }}
        />
      )}

      <SettingsSection token={token} tab="bots" title="Bots in lists and clans, and their busy hours" />
    </div>
  );
}
