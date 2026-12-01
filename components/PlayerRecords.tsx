'use client';

import { useEffect, useMemo, useState } from 'react';
import { bestFor, clearRecords, loadRecords, type PlayerRecord } from '@/lib/records';
import type { Difficulty } from '@/lib/sudoku';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const DIFFS: Difficulty[] = ['gentle', 'normal', 'brutal'];

const when = (at: number) => {
  const d = new Date(at);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export default function PlayerRecords({ version = 0 }: { version?: number }) {
  const [records, setRecords] = useState<PlayerRecord[]>([]);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setRecords(loadRecords());
  }, [version]);

  const bests = useMemo(
    () => Object.fromEntries(DIFFS.map((d) => [d, bestFor(records, d)])) as Record<Difficulty, PlayerRecord | null>,
    [records],
  );

  const recent = records.slice(0, 12);

  const wipe = () => {
    clearRecords();
    setRecords([]);
    setConfirming(false);
  };

  return (
      <section className="records">
        <div className="records-head">
          <button className="records-title" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            your records
            {/*records.length > 0 && <span className="count">{records.length}</span>*/}
          </button>
          {records.length > 0 &&
            (confirming ? (
              <span className="records-confirm">
                sure?
                <button className="records-clear danger" onClick={wipe}>wipe</button>
                <button className="records-clear" onClick={() => setConfirming(false)}>keep</button>
              </span>
            ) : (
              <button className="records-clear" onClick={() => setConfirming(true)}>clear</button>
            ))}
        </div>

        {open && (
          <div className="records-body">
            {records.length === 0 ? (
              <p className="records-empty">no pages finished yet. the grid is waiting.</p>
            ) : (
              <>
                <div className="records-bests">
                  {DIFFS.map((d) => {
                    const b = bests[d];
                    return (
                      <div key={d} className="records-best">
                        <span className="records-diff">{d}</span>
                        {b ? (
                          <span className="records-time">
                            {fmt(b.seconds)} <span className="records-hearts" aria-label={`${b.hearts} of 5`}>{'♥'.repeat(b.hearts)}</span>
                          </span>
                        ) : (
                          <span className="records-none">—</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <ul className="records-list">
                  {recent.map((r) => (
                    <li key={r.id}>
                      <span className={`records-tag ${r.difficulty}`}>{r.difficulty}</span>
                      <span className="records-time">{fmt(r.seconds)}</span>
                      <span className="records-meta">
                        {r.hints}h · {r.slips}s
                      </span>
                      <span className="records-hearts" aria-hidden="true">{'♥'.repeat(r.hearts)}</span>
                      <span className="records-when">{when(r.at)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </section>
   );
}
