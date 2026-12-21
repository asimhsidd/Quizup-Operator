// Economy → Pullers: the characters players pull with on the rope (Quizup docs/pullers-plan.md).
// Him and Her are free and built into the app; every other character is a pair (his and hers)
// that comes with KWIZ+. Draw a new one with fal.ai from a description (or upload a picture),
// check it on the real rope (src/vendor/rope, copied from the game), save it as a draft, then
// release it now or at a time, with the in-app "New pullers!" popup and, if you like, a push.
// Nothing here needs an app build. Players see a change within a minute.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { adminFetch, adminUpload, Badge, Btn, Spinner, fmtWhen } from '../lib/adminUtils.jsx';
import { useToastStore } from '../lib/toastStore';
import { createTug, DUEL } from '../vendor/rope/tugScene';

// The legs' colours, as the app works them out (app lib/pullers.js legVars)
const SKIN_VARS = {
  light: {},
  tan: { '--k0': '#e0ab82', '--k1': '#d49c74', '--k2': '#b0734f', '--k3': '#9a6244' },
  brown: { '--k0': '#c58d66', '--k1': '#b47c56', '--k2': '#8f5a3c', '--k3': '#7a4a30' },
  deep: { '--k0': '#9a6440', '--k1': '#8c5836', '--k2': '#6c3f26', '--k3': '#5c341f' },
};
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = v => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map(v => ch(v).toString(16).padStart(2, '0')).join('')}`;
}
function legVars(legs) {
  const out = { ...(SKIN_VARS[legs?.skin] ?? {}) };
  if (/^#[0-9a-f]{6}$/i.test(legs?.trousers ?? '')) {
    const near = [legs.trousers, shade(legs.trousers, -0.3), shade(legs.trousers, 0.18), shade(legs.trousers, 0.32)];
    near.forEach((c, i) => { out[`--jn${i}`] = c; out[`--jf${i}`] = shade(c, -0.14); });
  }
  return out;
}
const WIDE = [20, 60, 738, 552];

/** One puller pulling against today's puller, on the game's own rope. */
const RopePreview = memo(function RopePreview({ url, box, legs }) {
  const svg = useRef(null);
  const tug = useRef(null);
  useLayoutEffect(() => {
    const t = createTug(svg.current, { cast: DUEL, travel: 30, tagR: 150, auto: true, game: true });
    tug.current = t;
    t.jump(0); t.draw();
    return () => t.destroy();
  }, []);
  useLayoutEffect(() => {
    tug.current?.setPlayers({ blue: [url ? { name: 'You', look: { href: url, box: box ?? WIDE, vars: legVars(legs) } } : null], pink: [null] });
    tug.current?.draw();
  }, [url, box, legs?.trousers, legs?.skin]);
  return (
    <div className="relative h-40 rounded-lg overflow-hidden bg-[#fff3d6] border border-amber-200">
      <svg ref={svg} viewBox="160 97 480 265" preserveAspectRatio="xMidYMax meet" className="absolute inset-0 w-full h-full" aria-hidden="true" />
    </div>
  );
});

/** A puller's head and shoulders (as the app's picker shows it). */
function Face({ url, box, size = 56 }) {
  if (!url) return <div style={{ width: size, height: size }} className="rounded bg-gray-100 grid place-items-center text-[10px] text-gray-400">app</div>;
  const b = box ?? WIDE;
  return (
    <svg viewBox="170 50 340 300" width={size} height={size * 300 / 340} className="rounded bg-[#fff3d6]">
      <image href={url} x={b[0]} y={b[1]} width={b[2]} height={b[3]} preserveAspectRatio="none" />
    </svg>
  );
}

const STATUS = {
  live: 'bg-green-100 text-green-700', draft: 'bg-amber-100 text-amber-800', retired: 'bg-gray-100 text-gray-500', scheduled: 'bg-cyan-100 text-cyan-700',
};
const statusOf = p => (p.status === 'live' && p.release_at && new Date(p.release_at) > new Date() ? 'scheduled' : p.status);

const BLANK = { pair: '', nameHim: '', nameHer: '', look: '', trousers: '', skin: 'tan', sort: 100, urls: {}, box: WIDE };

/** The new or edited pair: describe → draw (or upload) his and hers → check on the rope → save. */
function PairForm({ token, start, onSaved, onCancel, falReady }) {
  const [f, setF] = useState(start);
  const [busy, setBusy] = useState({});
  const { addToast } = useToastStore();
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const top = useRef(null);
  useEffect(() => { top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, []);
  const legs = { trousers: f.trousers || undefined, skin: f.skin };

  async function draw(who) {
    if (!f.look.trim()) return addToast('Describe the character first', 'error');
    setBusy(b => ({ ...b, [who]: 'Drawing… (about a minute)' }));
    try {
      const { url } = await adminFetch('/admin/pullers/draw', { method: 'POST', body: { look: f.look, who, slug: f.pair } }, token);
      setF(x => ({ ...x, urls: { ...x.urls, [who]: url }, box: WIDE }));
    } catch (err) { addToast(err.message, 'error'); }
    setBusy(b => ({ ...b, [who]: null }));
  }
  async function uploadPic(who, file) {
    if (!file) return;
    setBusy(b => ({ ...b, [who]: 'Cutting out…' }));
    try {
      const fd = new FormData();
      fd.append('picture', file);
      fd.append('slug', `${f.pair}-${who}`);
      const { url } = await adminUpload('/admin/pullers/upload', fd, token);
      setF(x => ({ ...x, urls: { ...x.urls, [who]: url }, box: WIDE }));
    } catch (err) { addToast(err.message, 'error'); }
    setBusy(b => ({ ...b, [who]: null }));
  }
  async function save() {
    setBusy(b => ({ ...b, save: true }));
    try {
      for (const [who, name] of [['him', f.nameHim], ['her', f.nameHer]]) {
        if (!f.urls[who]) continue;
        await adminFetch(`/admin/pullers/${f.pair}-${who}`, {
          method: 'PUT', body: { pair: f.pair, name, url: f.urls[who], box: f.box, legs, sort: Number(f.sort) + (who === 'her' ? 1 : 0) },
        }, token);
      }
      addToast(`${f.nameHim || f.pair} saved`, 'success');
      onSaved();
    } catch (err) { addToast(err.message, 'error'); }
    setBusy(b => ({ ...b, save: false }));
  }

  const input = 'border border-[#E0E0E0] rounded px-2 py-1 text-sm w-full';
  return (
    <section ref={top} className="bg-amber-50 rounded-xl border border-amber-200 p-4 flex flex-col gap-3 text-sm scroll-mt-20">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className="flex flex-col gap-1">Character id
          <input className={input} value={f.pair} disabled={start.locked} placeholder="firefighter"
                 onChange={e => set('pair', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} />
          <span className="text-[11px] text-gray-500">Saved as {f.pair || '…'}-him and {f.pair || '…'}-her</span>
        </label>
        <label className="flex flex-col gap-1">His name<input className={input} value={f.nameHim} placeholder="Firefighter" onChange={e => set('nameHim', e.target.value)} /></label>
        <label className="flex flex-col gap-1">Her name<input className={input} value={f.nameHer} placeholder="Firefighter" onChange={e => set('nameHer', e.target.value)} /></label>
        <label className="flex flex-col gap-1">Order in the picker (low first)<input className={input} type="number" value={f.sort} onChange={e => set('sort', e.target.value)} /></label>
      </div>
      <label className="flex flex-col gap-1">What they wear, from the waist up (the legs are drawn by the game)
        <textarea className={`${input} h-16`} value={f.look} placeholder="a firefighter: a yellow firefighter helmet, a tan fire coat with reflective yellow stripes and short sleeves, black gloves"
                  onChange={e => set('look', e.target.value)} />
      </label>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">Trousers
          <span className="flex items-center gap-2">
            <input type="color" value={f.trousers || '#27344d'} onChange={e => set('trousers', e.target.value)} />
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={!f.trousers} onChange={e => set('trousers', e.target.checked ? '' : '#27344d')} /> Denim</label>
          </span>
        </label>
        <label className="flex flex-col gap-1">Ankles (skin)
          <select className="border border-[#E0E0E0] rounded px-2 py-1" value={f.skin} onChange={e => set('skin', e.target.value)}>
            {Object.keys(SKIN_VARS).map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {['him', 'her'].map(who => (
          <div key={who} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <b className="w-10">{who === 'him' ? 'His' : 'Hers'}</b>
              <Btn variant="primary" disabled={!!busy[who] || !falReady} onClick={() => draw(who)}>{f.urls[who] ? 'Draw again' : 'Draw'}</Btn>
              <label className="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 border border-gray-200 cursor-pointer">Upload
                <input type="file" accept="image/png,image/webp,image/jpeg" className="hidden" onChange={e => { uploadPic(who, e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              {busy[who] && <span className="text-xs text-gray-500">{busy[who]}</span>}
            </div>
            <RopePreview url={f.urls[who]} box={f.box} legs={legs} />
          </div>
        ))}
      </div>
      {!falReady && <p className="text-xs text-red-600">Drawing is off: FAL_KEY isn't set on the server. Uploading works.</p>}
      <p className="text-xs text-gray-500">Check the fists sit on the rope and nothing is cut off. An uploaded picture is a 1024 px square on the puller's pose (white or clear background).</p>
      <div className="flex gap-2">
        <Btn variant="success" disabled={busy.save || !f.pair || (!f.urls.him && !f.urls.her) || (f.urls.him && !f.nameHim) || (f.urls.her && !f.nameHer)} onClick={save}>
          {busy.save ? 'Saving…' : 'Save as draft'}
        </Btn>
        <Btn onClick={onCancel}>Cancel</Btn>
      </div>
    </section>
  );
}

/** Release a pair: now or later, the popup, a push. */
function ReleaseForm({ token, ids, names, onDone, onCancel }) {
  const [when, setWhen] = useState('');
  const [popup, setPopup] = useState(true);
  const [push, setPush] = useState(false);
  const [title, setTitle] = useState('New pullers!');
  const [body, setBody] = useState(`${names} just joined the rope. Pick yours.`);
  const [country, setCountry] = useState('');
  const [who, setWho] = useState('any');
  const [busy, setBusy] = useState(false);
  const { addToast } = useToastStore();
  const top = useRef(null);
  useEffect(() => { top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, []);
  async function go() {
    setBusy(true);
    try {
      const r = await adminFetch('/admin/pullers/release', {
        method: 'POST',
        body: { ids, at: when ? new Date(when).toISOString() : null, popup, push: push ? { title, body, segment: { country, plus: who } } : null },
      }, token);
      addToast(`Released ${r.released.join(', ')}${when ? ` at ${fmtWhen(r.at)}` : ''}`, 'success');
      onDone();
    } catch (err) { addToast(err.message, 'error'); }
    setBusy(false);
  }
  const input = 'border border-[#E0E0E0] rounded px-2 py-1 text-sm';
  return (
    <section ref={top} className="bg-green-50 rounded-xl border border-green-200 p-4 flex flex-col gap-3 text-sm scroll-mt-20">
      <h3 className="font-bold">Release {names}</h3>
      <label className="flex items-center gap-2">When
        <input type="datetime-local" className={input} value={when} onChange={e => setWhen(e.target.value)} />
        <span className="text-xs text-gray-500">{when ? 'goes live then' : 'empty: now'}</span>
      </label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={popup} onChange={e => setPopup(e.target.checked)} /> &quot;New pullers!&quot; popup in the app (once per player, on Home)</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={push} onChange={e => setPush(e.target.checked)} /> Also send a push when it goes live</label>
      {push && (
        <div className="grid md:grid-cols-2 gap-2 pl-6">
          <input className={input} value={title} maxLength={65} onChange={e => setTitle(e.target.value)} placeholder="Title" />
          <input className={input} value={body} maxLength={240} onChange={e => setBody(e.target.value)} placeholder="Message" />
          <input className={input} value={country} maxLength={2} onChange={e => setCountry(e.target.value.toUpperCase())} placeholder="Country (empty: all), e.g. AU" />
          <select className={input} value={who} onChange={e => setWho(e.target.value)}>
            <option value="any">Everyone</option><option value="plus">KWIZ+ players</option><option value="free">Players without KWIZ+</option>
          </select>
        </div>
      )}
      <div className="flex gap-2">
        <Btn variant="success" disabled={busy} onClick={go}>{busy ? 'Releasing…' : when ? 'Schedule' : 'Release now'}</Btn>
        <Btn onClick={onCancel}>Cancel</Btn>
      </div>
    </section>
  );
}

export default function Pullers({ token }) {
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState(null);
  const [release, setRelease] = useState(null);
  const { addToast } = useToastStore();

  async function load() {
    try { setData(await adminFetch('/admin/pullers', {}, token)); }
    catch (err) { addToast(err.message, 'error'); }
  }
  useEffect(() => { load(); }, []);

  const pairs = useMemo(() => {
    const by = new Map();
    for (const p of data?.pullers ?? []) {
      if (!by.has(p.pair)) by.set(p.pair, []);
      by.get(p.pair).push(p);
    }
    return [...by.entries()];
  }, [data]);

  async function setStatus(p, to) {
    if (to === 'retire' && !confirm(`Retire ${p.name} (${p.id})? ${p.wearing} player(s) wearing it go back to their free pick.`)) return;
    try { await adminFetch(`/admin/pullers/${p.id}/${to}`, { method: 'POST' }, token); await load(); }
    catch (err) { addToast(err.message, 'error'); }
  }
  function editPair(pair, rows) {
    const him = rows.find(r => r.id.endsWith('-him')), her = rows.find(r => r.id.endsWith('-her'));
    const any = him ?? her;
    setRelease(null);
    setEdit({
      ...BLANK, locked: true, pair, nameHim: him?.name ?? '', nameHer: her?.name ?? '', sort: Math.min(...rows.map(r => r.sort)),
      trousers: any?.legs?.trousers ?? '', skin: any?.legs?.skin ?? 'tan', box: any?.box ?? WIDE,
      urls: { him: him?.bodies?.any, her: her?.bodies?.any },
    });
  }

  if (!data) return <Spinner />;
  const live = (data.pullers ?? []).filter(p => statusOf(p) === 'live' && p.tier === 'plus').length;
  return (
    <div className="flex flex-col gap-5">
      <section className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col gap-2">
        <h2 className="text-lg font-bold text-[#1A1A2E]">Pullers</h2>
        <p className="text-sm text-gray-600">
          Who players pull with on the rope. <b>Him</b> and <b>Her</b> are free; every other character comes with KWIZ+.
          Add a character as a pair (his and hers), check it on the rope, save it as a draft, then release it.
          The picker shows four a row: {live} KWIZ+ pullers live{live % 4 ? `, the last row has ${live % 4}` : ', every row full'}.
          Players only see pullers while <b>Pullers (pick your character)</b> is on (Store &amp; pricing → KWIZ+).
        </p>
        <div><Btn variant="primary" onClick={() => { setRelease(null); setEdit({ ...BLANK, sort: Math.floor(Math.max(90, ...(data?.pullers ?? []).map(r => r.sort)) / 10) * 10 + 10 }); }}>+ New character</Btn></div>
      </section>

      {edit && <PairForm key={edit.pair || 'new'} token={token} start={edit} falReady={data.falReady} onCancel={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
      {release && <ReleaseForm token={token} ids={release.ids} names={release.names} onCancel={() => setRelease(null)} onDone={() => { setRelease(null); load(); }} />}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {pairs.map(([pair, rows]) => {
          const free = rows.some(r => r.tier === 'free');
          const drafts = rows.filter(r => r.status === 'draft' || r.status === 'retired');
          return (
            <div key={pair} className="bg-white rounded-xl border border-gray-200 p-3 flex flex-col gap-2" data-testid={`pair-${pair}`}>
              <div className="flex items-center justify-between gap-2">
                <b className="text-[#1A1A2E]">{free ? 'Free' : pair}</b>
                <span className="text-xs text-gray-500">{free ? 'built into the app' : 'KWIZ+'}</span>
              </div>
              {rows.map(p => {
                const st = statusOf(p);
                return (
                  <div key={p.id} className="flex items-center gap-3">
                    <Face url={p.bodies?.any} box={p.box} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm">{p.name} <span className="font-mono text-[11px] text-gray-400">{p.id}</span></p>
                      <p className="text-xs text-gray-500">
                        <Badge color={STATUS[st]}>{st}</Badge>{' '}
                        {st === 'scheduled' ? `from ${fmtWhen(p.release_at)}` : ''} {p.wearing ? `· ${p.wearing} wearing` : ''}
                        {p.announce?.pushError ? <span className="text-red-600"> · push refused: {p.announce.pushError}</span> : ''}
                      </p>
                    </div>
                    {!free && (p.status === 'retired'
                      ? <Btn onClick={() => setStatus(p, 'draft')}>Back to draft</Btn>
                      : <Btn variant="danger" onClick={() => setStatus(p, 'retire')}>Retire</Btn>)}
                  </div>
                );
              })}
              {!free && (
                <div className="flex gap-2">
                  <Btn onClick={() => editPair(pair, rows)}>Edit</Btn>
                  {drafts.length > 0 && <Btn variant="success" onClick={() => { setEdit(null); setRelease({ ids: drafts.map(r => r.id), names: [...new Set(drafts.map(r => r.name))].join(' & ') }); }}>Release</Btn>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
