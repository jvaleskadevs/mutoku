'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  findConflicts,
  makePuzzle,
  type Board,
  type Difficulty,
  SYMBOLS,
} from '@/lib/sudoku';
import AlphabetEditor from '@/components/AlphabetEditor';
import PlayerRecords from '@/components/PlayerRecords';
import { addRecord, loadRecords } from '@/lib/records';

/*
const KEYMAP: Record<string, number> = {
  i: 0, l: 1, o: 2, v: 3, e: 4, y: 5, Ø: 6, u: 7, '♥': 8,
};
*/

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/* Fixed tables — pure arithmetic, identical on server and client. */
const TILT = [-3.1, 1.4, 2.6, -1.2, 3.4, -2.8, 0.7, -3.6, 2.1];
const SHIFT = [0.6, -0.4, 0.9, -0.8, 0.3, -0.9, 0.8, -0.2, 0.5];

const tiltOf = (i: number) => ({
  '--r': `${TILT[(i * 5) % 9]}deg`,
  '--tx': `${SHIFT[(i * 7) % 9]}px`,
  '--ty': `${SHIFT[(i * 4) % 9] * 0.6}px`,
}) as CSSProperties;

/* Deterministic hash — no PRNG, so server and client agree. */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const jit = (n: number, amp: number) => (hash(n) * 2 - 1) * amp;

/** Wandering path from A to B. Amplitude stays well under the stroke width. */
function roughPath(x1: number, y1: number, x2: number, y2: number, amp: number, k: number) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  let d = `M ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  let px = x1;
  let py = y1;
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    const tx = x1 + (x2 - x1) * t;
    const ty = y1 + (y2 - y1) * t;
    const a = jit(k * 17 + i, amp);
    const cx = (px + tx) / 2 + nx * a;
    const cy = (py + ty) / 2 + ny * a;
    const ex = tx + jit(k * 29 + i * 3, amp * 0.22);
    const ey = ty + jit(k * 43 + i * 5, amp * 0.22);
    d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    px = ex;
    py = ey;
  }
  return d;
}

type Stroke = { d: string; w: number; o: number };

const GRID: Stroke[] = (() => {
  const out: Stroke[] = [];
  for (let i = 0; i <= 9; i++) {
    const thick = i % 3 === 0;
    const w = thick ? 6.4 : 2.6;
    const amp = thick ? 1.9 : 1.1;
    const p = i * 100 + (i === 9 ? -1.5 : 0);
    for (let k = 0; k < 2; k++) {
      const off = k * 1.8;
      const idx = i * 2 + k;
      out.push({
        d: roughPath(p + off, -4 + off, p + off, 904 + off, amp, idx),
        w: w * (k ? 0.5 : 1),
        o: k ? 0.33 : 0.94,
      });
      out.push({
        d: roughPath(-4 + off, p + off, 904 + off, p + off, amp, idx + 100),
        w: w * (k ? 0.5 : 1),
        o: k ? 0.33 : 0.94,
      });
    }
  }
  out.push({ d: roughPath(-9, -9, 909, -7, 2.4, 900), w: 1.8, o: 0.5 });
  out.push({ d: roughPath(909, -7, 908, 908, 2.4, 901), w: 1.8, o: 0.5 });
  out.push({ d: roughPath(908, 908, -8, 907, 2.4, 902), w: 1.8, o: 0.5 });
  out.push({ d: roughPath(-8, 907, -9, -9, 2.4, 903), w: 1.8, o: 0.5 });
  return out;
})();

type Game = {
  difficulty: Difficulty;
  solution: Board;
  givens: Board;
};

type Snapshot = {
  entries: Board;
  selected: number;
  revealed: boolean;
  stash: Board | null;
};

const emptyBoard = (): Board => Array(81).fill('');

function heartsFor(hints: number, slips: number) {
  const base = 5 - Math.min(4, Math.floor(hints / 2) + Math.floor(slips / 3));
  return hints === 0 && slips <= 2 ? 5 : Math.max(1, Math.min(base, 4));
}

const CLEAN_LINES = [
  'nine symbols, zero excuses.',
  'the pencil never stood a chance.',
  'no hints. no slips. show-off.',
  'the grid blinked first.',
  'someone get this person a bigger page.',
];

const NEARLY_LINES = [
  'you made that look suspiciously easy.',
  'a full page, barely a scratch.',
  'sharp as a fresh pencil.',
  'that is the whole page. done.',
];

const HELPED_LINES = [
  'the hint button did a lot of the lifting.',
  'you and the hint button make a decent team.',
  'the hints were there. you used them. no shame.',
];

const CONFETTI_COLORS = ['#c8324b', '#e0a63c', '#3f7d5c', '#4a6fa5', '#8e5ba6', '#2b2b2b'];

type Piece = {
  id: number;
  left: number;
  delay: number;
  dur: number;
  drift: number;
  spin: number;
  color: string;
  size: number;
  kind: 'sq' | 'circle' | 'heart';
};

function Confetti({ count = 80 }: { count?: number }) {
  const [pieces, setPieces] = useState<Piece[]>([]);

  useEffect(() => {
    setPieces(
      Array.from({ length: count }, (_, i) => {
        const r = Math.random();
        return {
          id: i,
          left: Math.random() * 100,
          delay: Math.random() * 2.2,
          dur: 2.8 + Math.random() * 2.4,
          drift: (Math.random() * 2 - 1) * 160,
          spin: (Math.random() * 2 - 1) * 720,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          size: 7 + Math.random() * 9,
          kind: r > 0.86 ? 'heart' : r > 0.6 ? 'circle' : 'sq',
        };
      }),
    );
  }, [count]);

  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className={`confetti-piece ${p.kind}`}
          style={{
            left: `${p.left}%`,
            width: p.kind === 'heart' ? undefined : p.size,
            height: p.kind === 'sq' ? p.size * 1.6 : p.kind === 'circle' ? p.size : undefined,
            fontSize: p.size * 1.7,
            color: p.color,
            background: p.kind === 'heart' ? 'none' : p.color,
            animationDuration: `${p.dur}s`,
            animationDelay: `${p.delay}s`,
            '--drift': `${p.drift}px`,
            '--spin': `${p.spin}deg`,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}

export default function Sudoku() {
  const [game, setGame] = useState<Game>(() => ({
    difficulty: 'normal',
    solution: emptyBoard(),
    givens: emptyBoard(),
  }));
  const [ready, setReady] = useState(false);
  const [entries, setEntries] = useState<Board>(emptyBoard);
  const [selected, setSelected] = useState(-1);
  const [solved, setSolved] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [note, setNote] = useState('new game, good luck!'); 
  const [revealed, setRevealed] = useState(false);
  const [hints, setHints] = useState(0);
  const [slips, setSlips] = useState(0);
  const [winLine, setWinLine] = useState('');
  const [winDismissed, setWinDismissed] = useState(false);
  const [recordsVersion, setRecordsVersion] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const recordedRef = useRef(false);
  const stash = useRef<Board | null>(null);  
  const history = useRef<Snapshot[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const entriesRef = useRef<Board>(entries);
  const selectedRef = useRef(selected);
  const revealedRef = useRef(revealed);
  entriesRef.current = entries;
  selectedRef.current = selected;
  revealedRef.current = revealed;
  const future = useRef<Snapshot[]>([]);
  const [canRedo, setCanRedo] = useState(false);

  const currentSnapshot = useCallback((): Snapshot => ({
    entries: entriesRef.current,
    selected: selectedRef.current,
    revealed: revealedRef.current,
    stash: stash.current,
  }), []);

  const restore = useCallback((s: Snapshot) => {
    entriesRef.current = s.entries;
    setEntries(s.entries);
    stash.current = s.stash;
    setRevealed(s.revealed);
    setSelected(s.selected);
    setSolved(false);
  }, []);

  const DEFAULT_ALPHABET: string[] = [...SYMBOLS];
  const ALPHA_KEY = 'mutoku_alphabet';

  const [alphabet, setAlphabet] = useState<string[]>(DEFAULT_ALPHABET);
  const [resetKey, setResetKey] = useState(0);
  const alphabetRef = useRef(alphabet);

  const keymap = useMemo(() => {
      const m: Record<string, number> = {};
      alphabet.forEach((s, i) => {
        m[s.toLowerCase()] = i;
      });
      return m;
    }, [alphabet]);

  const values = useMemo(
    () => game.givens.map((g, i) => g || entries[i]),
    [game.givens, entries],
  );
  const bad = useMemo(() => findConflicts(values), [values]);
  
  const applyAlphabet = useCallback((next: string[]) => {
    const map = new Map<string, string>();
    alphabetRef.current.forEach((s, i) => { if (s !== next[i]) map.set(s, next[i]); });
    const remap = (b: Board) => b.map((v) => (v && map.has(v) ? map.get(v)! : v));

    setGame((g) => ({ ...g, solution: remap(g.solution), givens: remap(g.givens) }));
    setEntries(remap);
    alphabetRef.current = next;
    setAlphabet(next);
    history.current = [];
    setCanUndo(false);
    future.current = [];
    setCanRedo(false);
    try { localStorage.setItem(ALPHA_KEY, JSON.stringify(next)); } catch {}
  }, []);

  const resetAlphabet = useCallback(() => {
    applyAlphabet([...SYMBOLS]);
    setResetKey((k) => k + 1);
  }, [applyAlphabet]);
  
  const newGame = useCallback((diff: Difficulty) => {
    const { solution, puzzle } = makePuzzle(diff);
    const map = new Map<string, string>(SYMBOLS.map((s, i) => [s, alphabetRef.current[i]]));
    const remap = (b: Board) => b.map((v) => (v ? map.get(v) ?? v : v));

    setGame({ difficulty: diff, solution: remap(solution), givens: remap(puzzle) });
    setEntries(emptyBoard());
    setSelected(-1);
    setSolved(false);
    setSeconds(0);
    history.current = [];
    setCanUndo(false);
    future.current = [];
    setCanRedo(false);
    setHints(0);
    setSlips(0);
    setWinDismissed(false);
    setNewBest(false);
    recordedRef.current = false;
    setNote('new game, good luck!');
  }, []);

  useEffect(() => {
    let stored: string[] | null = null;
    try {
      const raw = localStorage.getItem(ALPHA_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length === 9 && parsed.every(Boolean) && new Set(parsed).size === 9) {
        stored = parsed as string[];
      }
    } catch {}
    if (stored) {
      alphabetRef.current = stored;
      setAlphabet(stored);
    }
    newGame('normal');
    setReady(true);
  }, [newGame]);

  useEffect(() => {
    if (solved) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [solved]);
  
  useEffect(() => {
      if (!ready || solved || revealed) return;
      if (values.every(Boolean) && bad.size === 0) {
        setSolved(true);
        setNote(`finished in ${fmt(seconds)} · ${game.difficulty}`);
        setWinDismissed(false);
        setWinLine(
          hints === 0
            ? CLEAN_LINES[Math.floor(Math.random() * CLEAN_LINES.length)]
            : hints <= 2
              ? NEARLY_LINES[Math.floor(Math.random() * NEARLY_LINES.length)]
              : HELPED_LINES[Math.floor(Math.random() * HELPED_LINES.length)],
        );
        
      if (!recordedRef.current) {
        recordedRef.current = true;
        const previous = loadRecords()
          .filter((r) => r.difficulty === game.difficulty)
          .reduce<number | null>((best, r) => (best === null || r.seconds < best ? r.seconds : best), null);
        setNewBest(previous === null || seconds < previous);
        addRecord({
          difficulty: game.difficulty,
          seconds,
          hints,
          slips,
          hearts: heartsFor(hints, slips),
        });
        setRecordsVersion((v) => v + 1);
      }
      }
    }, [ready, values, bad, solved, revealed, seconds, game.difficulty, hints]);

  const writeCell = useCallback((i: number, ch: string) => {
    if (entriesRef.current[i] === ch) return;
    history.current.push(currentSnapshot());
    if (history.current.length > 300) history.current.shift();
    setCanUndo(true);
    future.current = [];
    setCanRedo(false);

    const next = entriesRef.current.slice();
    next[i] = ch;
    entriesRef.current = next;
    setEntries(next);

    if (stash.current) {
      const kept = stash.current.slice();
      kept[i] = ch;
      stash.current = kept;
    }
  }, [currentSnapshot]);
    
  const undo = useCallback(() => {
    if (solved) return;
    const prev = history.current.pop();
    if (!prev) return;
    future.current.push(currentSnapshot());
    setCanRedo(true);
    setCanUndo(history.current.length > 0);
    restore(prev);
    setNote('took that one back.');
  }, [currentSnapshot, restore]);

  const redo = useCallback(() => {
    if (solved) return;
    const next = future.current.pop();
    if (!next) return;
    history.current.push(currentSnapshot());
    setCanUndo(true);
    setCanRedo(future.current.length > 0);
    restore(next);
    setNote('put it back.');
  }, [currentSnapshot, restore]);

  const place = useCallback(
    (idx: number) => {
      if (!ready || selected < 0 || solved) return;
      if (game.givens[selected]) { setNote('that one is already in ink.'); return; }
      const ch = alphabet[idx];
      if (entriesRef.current[selected] !== ch && ch !== game.solution[selected]) {
        setSlips((n) => n + 1);
      }
      writeCell(selected, alphabet[idx]);
    },
    [ready, selected, solved, game.givens, alphabet, writeCell],
  );

  useEffect(() => {
    const isField = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      if (!el || !el.tagName) return false;
      return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ||
             el.tagName === 'SELECT' || el.isContentEditable;
    };

    const onKey = (e: KeyboardEvent) => {
      // ignore the alphabet editor (and anything else editable)
      if (isField(e.target)) return;

      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === 'z') {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
        } else if (k === 'y') {
          e.preventDefault();
          redo();
        }
        return;
      }
      if (e.altKey) return;

      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        if (selected >= 0 && !game.givens[selected]) {
          writeCell(selected, '');
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (k in keymap) { e.preventDefault(); place(keymap[k]); return; }
      if (selected < 0) return;
      const r = (selected / 9) | 0;
      const c = selected % 9;
      if (e.key === 'ArrowLeft') { e.preventDefault(); setSelected(r * 9 + (c + 8) % 9); }
      if (e.key === 'ArrowRight') { e.preventDefault(); setSelected(r * 9 + (c + 1) % 9); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSelected(((r + 8) % 9) * 9 + c); }
      if (e.key === 'ArrowDown') { e.preventDefault(); setSelected(((r + 1) % 9) * 9 + c); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [place, selected, game.givens, writeCell, undo, redo, keymap]);

  const hint = () => {
    if (!ready || solved) return;
    const open: number[] = [];
    for (let i = 0; i < 81; i++) if (values[i] !== game.solution[i]) open.push(i);
    if (!open.length) return;
    const pick = open[Math.floor(Math.random() * open.length)];
    if (!game.givens[pick]) {
      writeCell(pick, game.solution[pick]);
    }
    setSelected(pick);
    setHints((n) => n + 1);
    setNote('pencil note from me.');
  };
  
  const reveal = () => {
    if (!ready || solved) return;

    history.current.push({
      entries: entriesRef.current,
      selected: selectedRef.current,
      revealed: revealedRef.current,
      stash: stash.current,
    });
    setCanUndo(true);
    
    future.current = [];
    setCanRedo(false);

    if (!revealed) {
      stash.current = entries.slice();
      setEntries(game.solution.map((v, i) => (game.givens[i] ? '' : v)));
      setRevealed(true);
      setNote('red pen is the answer — nothing counts until you hide it.');
      return;
    }

    if (stash.current) setEntries(stash.current);
    stash.current = null;
    setRevealed(false);
    setNote('back to your own pencil.');
  };

  const selRow = selected >= 0 ? (selected / 9) | 0 : -1;
  const selCol = selected >= 0 ? selected % 9 : -1;
  const selBox = selected >= 0 ? ((selRow / 3) | 0) * 3 + ((selCol / 3) | 0) : -1;

  const hearts = heartsFor(hints, slips);
/*
      <header className="head">
        <h1>sudoku, but it&apos;s <span className="phrase">I LOVE YOU &lt;3</span></h1>
        <p className="sub">nine symbols, nine ways to say it</p>
      </header>
*/
  return (
    <div className="paper">
      <header className="head">
        <h1><span className="phrase">mutoku</span></h1>
        <p className="sub">sudoku, but it&apos;s whatever you love</p>
      </header>

      <div className="topbar">
        <div className="seg">
          {(['gentle', 'normal', 'brutal'] as Difficulty[]).map((d) => (
            <button key={d} className={game.difficulty === d ? 'on' : ''} onClick={() => newGame(d)}>{d}</button>
          ))}
        </div>
        <div className="clock">{fmt(seconds)}</div>
      </div>

      <div className="board">
        <svg viewBox="0 0 900 900" className="grid">
          {GRID.map((s, i) => (
            <path key={i} d={s.d} strokeWidth={s.w} strokeOpacity={s.o} />
          ))}
        </svg>
        <div className="cells">
          {values.map((v, i) => {
            const r = (i / 9) | 0;
            const c = i % 9;
            const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
            const cls = [
              'cell',
              game.givens[i] && 'given',
              !game.givens[i] && entries[i] && 'user',
              revealed && !game.givens[i] && entries[i] && 'revealed',
              bad.has(i) && 'bad',
              selected === i && 'sel',
              selected >= 0 && selected !== i && (r === selRow || c === selCol || b === selBox) && 'peer',
            ].filter(Boolean).join(' ');
            return (
              <button
                key={i}
                className={cls}
                onClick={() => ready && !solved && setSelected(i)}
                style={tiltOf(i)}
              >
              <span className={/^[\p{L}\p{N}]$/u.test(v) ? undefined : 'glyph-tight'}>{v}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="palette">
        {alphabet.map((s, i) => (
          <button
            key={i}
            className={/^[\p{L}\p{N}]$/u.test(s) ? '' : 'glyph-tight'}
            onClick={() => place(i)}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="tools">
        <button onClick={() => newGame(game.difficulty)}>new</button>
        <button onClick={hint}>hint{hints > 0 && <span className="count">{hints}</span>}</button>
        <button onClick={() => {
          if (selected >= 0 && !game.givens[selected]) {
            writeCell(selected, '');
          }
        }}>erase</button>
        <button onClick={undo} disabled={!canUndo} title="undo (ctrl+z)" aria-label="undo" className="arrow">↩</button>
        <button onClick={redo} disabled={!canRedo} title="redo (ctrl+shift+z)" aria-label="redo" className="arrow">↪</button>
        <button className="danger" onClick={reveal}>
          {revealed ? 'hide answer' : 'show answer'}
        </button>
      </div>
      
      {/**<p className={`foot ${bad.size ? 'bad' : ''}`}>{note}</p>**/}
      
      <AlphabetEditor alphabet={alphabet} onApply={applyAlphabet} onReset={resetAlphabet} resetKey={resetKey} />

      {/*solved && (
        <div className="win">
          <div>
            <div className="big">you got it <span className="heart">&lt;3</span></div>
            <div className="small">finished in {fmt(seconds)} · {game.difficulty}</div>
            <button onClick={() => newGame(game.difficulty)}>one more page</button>
          </div>
        </div>
      )*/}
      
      {solved && !winDismissed && (
        <div className="win" role="dialog" aria-modal="true" aria-label="puzzle solved">
          <Confetti />
          <div className="win-card">
            <div className="hearts" aria-hidden="true">
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} className={i < hearts ? 'heart on' : 'heart'}>♥</span>
              ))}
            </div>
            <div className="big">you got it <span className="heart">&lt;3</span></div>
            <p className="win-line">{winLine}</p>
            {newBest && <div className="win-best">new personal record</div>}
            <div className="small">
              finished in {fmt(seconds)} · {game.difficulty} · {hints} hint{hints === 1 ? '' : 's'} · {slips} slip{slips === 1 ? '' : 's'}
            </div>
            <div className="win-actions">
              <button onClick={() => newGame(game.difficulty)}>one more page</button>
              {game.difficulty !== 'brutal' && (
                <button className="secondary" onClick={() => newGame(game.difficulty === 'gentle' ? 'normal' : 'brutal')}>
                  harder
                </button>
              )}
            </div>
            <button className="win-dismiss" onClick={() => setWinDismissed(true)}>look at the board</button>
          </div>
        </div>
      )}

      {solved && winDismissed && (
        <div className="win-bar">
          <span>
            {hints === 0
              ? `solved in ${fmt(seconds)} with no hints`
              : `solved in ${fmt(seconds)} · ${hints} hint${hints === 1 ? '' : 's'}`}
          </span>
          <button onClick={() => setWinDismissed(false)}>result</button>
          <button onClick={() => newGame(game.difficulty)}>new</button>
        </div>
      )}
      
      <PlayerRecords version={recordsVersion} />
      
      <p className="foot">made with <span className="foot bad">♥</span> by j.valeska</p>
    </div>
  );
}
