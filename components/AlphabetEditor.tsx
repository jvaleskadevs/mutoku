'use client';

import { useEffect, useRef, useState } from 'react';

type Props = {
  alphabet: string[];
  onApply: (next: string[]) => void;
  onReset: () => void;
  resetKey: number;
};

function segment(s: string): string[] {
  if (!s) return [];
  const Seg = (Intl as unknown as {
    Segmenter?: new (l?: string, o?: { granularity: string }) => {
      segment: (x: string) => Iterable<{ segment: string }>;
    };
  }).Segmenter;
  if (Seg) {
    return [...new Seg(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment);
  }
  return Array.from(s);
}

const MODIFIERS = new Set([
  'Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock',
  'Fn', 'FnLock', 'Hyper', 'Super', 'Symbol', 'SymbolLock', 'OS',
]);

export default function AlphabetEditor({ alphabet, onApply, onReset, resetKey }: Props) {
  const [draft, setDraft] = useState<string[]>(alphabet);
  const [note, setNote] = useState('nine slots - one character each, no repeats');
  const [bad, setBad] = useState(false);
  const [flash, setFlash] = useState<number | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    setDraft(alphabet);
    setNote('nine slots - one character each, no repeats');
    setBad(false);
  }, [resetKey]);

  useEffect(() => {
    if (flash === null) return;
    const id = setTimeout(() => setFlash(null), 666);
    return () => clearTimeout(id);
  }, [flash]);

  const focusSlot = (i: number) => {
    const next = inputs.current[i];
    if (next) {
      next.focus();
      next.select();
    }
  };

  const commit = (next: string[]) => {
    setDraft(next);
    const filled = next.filter(Boolean).length;
    if (filled < 9) {
      setBad(false);
      setNote(`${9 - filled} slot${9 - filled === 1 ? '' : 's'} to go`);
      return;
    }
    if (new Set(next).size !== 9) {
      setBad(true);
      setNote('two slots match - every character must be unique');
      return;
    }
    setBad(false);
    setNote('applied to the board');
    onApply(next);
  };

  const write = (i: number, raw: string) => {
    const parts = segment(raw);
    const current = draft[i];

    let ch = parts[0] ?? '';
    // typing into a filled slot appends to the old value; take the new grapheme
    if (parts.length > 1 && parts[0] === current) ch = parts[parts.length - 1];

    if (!ch) {
      const next = draft.slice();
      next[i] = '';
      commit(next);
      return;
    }

    const clash = draft.findIndex((s, j) => j !== i && s === ch);
    if (clash >= 0) {
      setFlash(clash);
      setBad(true);
      setNote(`"${ch}" is already in slot ${clash + 1}`);
      return;
    }

    const next = draft.slice();
    next[i] = ch;
    commit(next);
    //if (i < 8) focusSlot(i + 1);
  };

  const onKeyDown = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (MODIFIERS.has(e.key)) return;
    if (e.key === 'Enter' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (i < 8) focusSlot(i + 1);
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (i > 0) focusSlot(i - 1);
      return;
    }
    if (e.key === 'Backspace' && !draft[i] && i > 0) {
      e.preventDefault();
      focusSlot(i - 1);
    }
  };

  return (
    <section className="set">
      <div className="set-head">
        <span className="set-title">your own mutoku</span>
        <button type="button" className="set-reset" onClick={onReset}>reset to default</button>
      </div>
      <div className="slots">
        {draft.map((ch, i) => (
          <input
            key={i}
            ref={(el) => { inputs.current[i] = el; }}
            value={ch}
            aria-label={`symbol slot ${i + 1}`}
            autoComplete="off"
            spellCheck={false}
            className={[
              flash === i ? 'flash' : '',
              ch && !/^[\p{L}\p{N}]$/u.test(ch) ? 'glyph-tight' : '',
            ].filter(Boolean).join(' ')}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const before = draft[i];
              write(i, e.target.value);
              if (i < 8 && draft[i] === before) return;
              if (i < 8) focusSlot(i + 1);
            }}
            onKeyDown={(e) => onKeyDown(i, e)}
          />
        ))}
      </div>
      <p className={`set-note ${bad ? 'bad' : ''}`}>{note}</p>
    </section>
  );
}
