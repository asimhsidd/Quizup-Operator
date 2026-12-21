// Live → Themes: the theme on the game's real round screens. The markup mirrors Quizup
// frontend/src/pages/live (Arena.jsx, Hud.jsx, Answers.jsx and the round kinds) and the CSS
// is the game's own (./game, copied), so what shows here is what players see: a 384×832
// phone, scaled down. The lobby, results and endings don't change with the theme.
import { useMemo } from 'react';
import './game/fonts.css';
import './game/arena.css';
import './game/stage.css';

const VARS = {
  ground: '--lv-ground', surface: '--lv-surface', line: '--lv-line', accent: '--lv-accent',
  onAccent: '--lv-on-accent', accent2: '--lv-accent2', text: '--lv-text', muted: '--lv-muted',
};
const CHIP = ['#FF4D8D', '#2EC4D6', '#8B5CF6', '#3DDC84'];
const HEART = 'M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z';

export const KINDS = [
  ['choice', 'Pick the answer'], ['tf', 'True or false'], ['word', 'Build the word'],
  ['slider', 'Higher or lower'], ['who', 'Who am I'], ['out', 'Out, playing along'],
];
const TITLE = { choice: 'PICK THE ANSWER', tf: 'TRUE OR FALSE', word: 'BUILD THE WORD', slider: 'HIGHER OR LOWER', who: 'WHO AM I', out: 'TRUE OR FALSE' };

// The game's effect (pages/live/Arena.jsx)
function particles(n, seed) {
  return Array.from({ length: n }, (_, i) => {
    const r = k => ((Math.sin((i + 1) * (seed + k) * 12.9898) * 43758.5453) % 1 + 1) % 1;
    return { left: `${Math.round(r(1) * 100)}%`, dur: 6 + r(2) * 8, delay: -r(3) * 14, scale: 0.6 + r(4) * 0.8, alt: r(5) > 0.5 };
  });
}
function Effect({ kind }) {
  const dots = useMemo(() => particles(kind === 'fog' ? 3 : 22, kind.length), [kind]);
  if (!kind || kind === 'none') return null;
  return (
    <div className={`lv-fx lv-fx-${kind}`} aria-hidden="true">
      {dots.map((d, i) => (
        <i key={i} style={{
          left: kind === 'fog' ? undefined : d.left, bottom: kind === 'fog' ? `${i * 28}%` : undefined,
          animationDuration: `${kind === 'fog' ? d.dur * 2 : d.dur}s`, animationDelay: `${d.delay}s`,
          transform: kind === 'fog' ? undefined : `scale(${d.scale})`,
          background: kind === 'confetti' ? (d.alt ? 'var(--lv-accent)' : 'var(--lv-accent2)') : undefined,
        }} />
      ))}
    </div>
  );
}

const Initial = ({ c, fill, size = 42 }) => (
  <span className="lvs-face lvs-face-initial" style={{ width: size, height: size, background: fill, fontSize: size * 0.42, borderWidth: 3 }}>{c}</span>
);

function Head({ kind }) {
  const out = kind === 'out';
  return (
    <>
      <div className="lvs-hud">
        <div className="lvs-panel" style={{ background: out ? '#9A95AE' : '#FF4D8D', padding: '0 28px 0 10px' }}>
          <Initial c="A" fill="#FFE14D" />
          <span className="flex flex-col gap-0.5 min-w-0">
            <span className="lvs-display text-[17px]" style={{ color: '#14142B' }}>{out ? 'Out' : 'You'}</span>
            {!out && <svg width="14" height="14" viewBox="0 0 24 24"><path d={HEART} fill="#FF4D8D" stroke="#14142B" strokeWidth="2.2" /></svg>}
          </span>
        </div>
        <div className="lvs-disc">
          <span style={{ inset: 0, background: '#FFE14D', boxShadow: '4px 4px 0 #14142B' }} />
          <span style={{ inset: 11, background: 'conic-gradient(#FF4D8D 62%, #fff 0)' }} />
          <span style={{ inset: 21, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Lilita One', sans-serif", fontSize: 26, color: '#14142B' }}>7</span>
          <svg width="30" height="34" viewBox="0 0 24 28" style={{ position: 'absolute', right: -8, top: -12 }}>
            <path d="M14 1L3 16h7l-2 11 13-17h-8z" fill="#FFE14D" stroke="#14142B" strokeWidth="2.2" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="lvs-panel" style={{ background: '#2EC4D6', justifyContent: 'flex-end', padding: '0 10px 0 28px' }}>
          <span className="flex flex-col items-end">
            <span className="font-black text-[11px] tracking-[0.06em]" style={{ color: '#14142B' }}>STILL IN</span>
            <span className="lvs-display text-[32px]" style={{ color: '#fff', textShadow: '2px 2px 0 #14142B' }}>{out ? 97 : 168}</span>
          </span>
        </div>
      </div>
      <div className="lvs-dots">{Array.from({ length: 8 }, (_, i) => <i key={i} data-s={i < 2 ? 'done' : i === 2 ? 'now' : 'next'} />)}</div>
      <div className="lvs-track"><span style={{ width: '62%' }} /></div>
      <div className="flex items-center gap-2.5">
        <span className="lvs-icon-btn" style={{ boxShadow: '3px 3px 0 #14142B' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#14142B" strokeWidth="3"><path d="M15 5l-7 7 7 7" /></svg>
        </span>
        <span className="flex-1 min-w-0 flex flex-col items-center text-center" style={{ color: 'var(--lv-text)', textShadow: '2px 2px 0 #14142B' }}>
          <span className="font-black text-[12px] tracking-[0.1em]">ROUND 3 / 8</span>
          <span className="lvs-display text-[22px] whitespace-nowrap">{TITLE[kind]}</span>
        </span>
        <span className="lvs-pill shrink-0">10K</span>
      </div>
      {(out || kind === 'choice') && (
        <div className="flex justify-center relative z-[2]" style={{ marginBottom: -24 }}>
          <span className={`lvs-note ${out ? 'lvs-note-out' : ''}`}>{out ? "YOU'RE OUT · PLAYING ALONG" : '44 out last round'}</span>
        </div>
      )}
    </>
  );
}

function Answers({ items, picked }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
      {items.map((a, i) => (
        <span key={a} className="lv-answer" aria-pressed={picked === i} style={picked != null && picked !== i ? { opacity: 0.6 } : undefined}>
          <span className="lv-chip" style={{ background: CHIP[i] }}>{'ABCD'[i]}</span>
          <span style={{ flex: 1 }}>{a}</span>
          {picked === i && <span className="lv-locked">LOCKED</span>}
        </span>
      ))}
    </div>
  );
}

function TrueFalse({ dim }) {
  return (
    <>
      <div className="lv-card" style={{ padding: '20px 18px', display: 'flex', flexDirection: 'column', gap: 14, opacity: dim ? 0.92 : 1 }}>
        <p style={{ fontWeight: 700, fontSize: 20, lineHeight: 1.3, textAlign: 'center', margin: 0 }}>What is the capital of Australia?</p>
        <div className="lv-claim">
          <span className="lv-muted" style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em' }}>THE ANSWER IS</span>
          <span className="lv-display" style={{ fontSize: 34 }}>Sydney</span>
        </div>
      </div>
      <div className="lv-tf">
        {['True', 'False'].map(a => (
          <span key={a} className="lv-tf-btn" data-tf={a} style={dim ? { opacity: 0.6, filter: 'saturate(0.6)' } : undefined}>{a.toUpperCase()}</span>
        ))}
      </div>
    </>
  );
}

function Body({ kind }) {
  if (kind === 'choice') return (
    <>
      <div className="lv-card" style={{ padding: '22px 18px 18px' }}>
        <p style={{ fontWeight: 900, fontSize: 21, lineHeight: 1.3, textAlign: 'center', margin: 0 }}>Which planet has the most moons?</p>
      </div>
      <Answers items={['Saturn', 'Jupiter', 'Uranus', 'Neptune']} picked={1} />
      <p className="lv-note">Locked in. Results when the clock hits zero.</p>
    </>
  );
  if (kind === 'tf') return <TrueFalse />;
  if (kind === 'out') return (
    <>
      <TrueFalse dim />
      <div style={{ flex: 1 }} />
      <div className="lv-card" style={{ padding: '10px 12px', boxShadow: '5px 5px 0 #FF4D8D' }}>
        <span className="block" style={{ fontWeight: 900, fontSize: 15 }}>97 fighting for 10,000 XP</span>
        <span className="block" style={{ fontWeight: 700, fontSize: 13 }}>You made it to round 2 of 8</span>
      </div>
      <span className="lv-btn-ghost" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>LEAVE</span>
    </>
  );
  if (kind === 'word') return (
    <>
      <div className="lv-card lv-clue">
        <span className="lv-pic" style={{ background: '#FFE14D' }}>
          <svg width="70" height="70" viewBox="0 0 24 24" fill="#fff" stroke="#14142B" strokeWidth="1.6"><circle cx="12" cy="12" r="10" /><path d="M12 7l4 3-1.5 5h-5L8 10z" fill="#14142B" /></svg>
        </span>
        <span className="lv-op">+</span><span className="lv-letters">BALL</span>
      </div>
      <div className="lv-slots">
        {'FOOT'.split('').map((c, i) => <span key={i} className="lv-slot" data-filled="true">{c}</span>)}
        {[0, 1, 2, 3].map(i => <span key={`e${i}`} className="lv-slot" />)}
      </div>
      <div className="lv-tiles">{'BALLXQRZ'.split('').concat(['', '', '', '']).map((c, i) => (
        c ? <span key={i} className="lv-tile" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{c}</span>
          : <span key={i} className="lv-tile" style={{ background: 'rgba(20, 20, 43, 0.6)', boxShadow: 'none', border: '3px dashed rgba(255,255,255,.4)' }} />
      ))}</div>
      <span className="lv-btn">LOCK IN</span>
    </>
  );
  if (kind === 'slider') return (
    <>
      <div className="lv-card" style={{ padding: '20px 18px' }}>
        <p style={{ fontWeight: 700, fontSize: 20, lineHeight: 1.3, textAlign: 'center', margin: 0 }}>In what year did the first person walk on the Moon?</p>
      </div>
      <div className="lv-slider">
        <div className="lv-slider-readout">
          <span className="lv-slider-nudge" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</span>
          <output className="lv-display" style={{ '--len': 4 }}>1969</output>
          <span className="lv-slider-nudge" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</span>
        </div>
        <div style={{ height: 14, borderRadius: 999, border: '2px solid #14142B', background: 'linear-gradient(90deg, #2EC4D6, #FF4D8D)', margin: '14px 0', position: 'relative' }}>
          <span style={{ position: 'absolute', left: '58%', top: -12, width: 34, height: 34, borderRadius: 999, background: '#fff', border: '4px solid #14142B', boxSizing: 'border-box' }} />
        </div>
        <div className="lv-slider-ends lv-muted"><span>1900</span><span>Exact answer</span><span>2020</span></div>
      </div>
      <span className="lv-btn">LOCK IN</span>
    </>
  );
  return (
    <>
      <div className="lv-card" style={{ padding: '16px 16px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="lv-display" style={{ fontSize: 26, textAlign: 'center', color: '#FF4D8D', margin: 0 }}>WHO AM I?</p>
        <ol className="lv-clues">
          <li className="lv-clue-row"><span className="lv-clue-n">1</span><span>I was born in Stratford-upon-Avon in 1564.</span></li>
          <li className="lv-clue-row"><span className="lv-clue-n">2</span><span>I wrote 39 plays and 154 sonnets.</span></li>
          <li className="lv-clue-row lv-clue-wait"><span className="lv-clue-n">3</span><span>Next clue in 6s</span></li>
        </ol>
      </div>
      <Answers items={['William Shakespeare', 'Christopher Marlowe', 'Ben Jonson', 'John Milton']} />
    </>
  );
}

/** One round screen in the theme `t` ({ palette, bg_image, effect }), at `scale` of a 384×832 phone. */
export default function RoundPreview({ t, kind = 'choice', scale = 0.5 }) {
  const style = {};
  for (const [k, v] of Object.entries(t.palette ?? {})) if (VARS[k]) style[VARS[k]] = v;
  return (
    <div className="op-phone shrink-0 rounded-[22px] border-[5px] border-gray-900 overflow-hidden bg-black"
         style={{ width: 384 * scale + 10, height: 832 * scale + 10 }}>
      <div style={{ width: 384, height: 832, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
        <div className="lv-arena" style={style}>
          {t.bg_image && <div className="lv-bg" style={{ backgroundImage: `url("${t.bg_image}")` }} />}
          <Effect kind={t.effect ?? 'none'} />
          <div className="lv-body"><Head kind={kind} /><Body kind={kind} /></div>
        </div>
      </div>
    </div>
  );
}
