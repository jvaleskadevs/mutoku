import type { Difficulty } from '@/lib/sudoku';

const KEY = 'mutoku_records';
const CAP = 200;

export type PlayerRecord = {
  id: string;
  difficulty: Difficulty;
  seconds: number;
  hints: number;
  slips: number;
  hearts: number;
  at: number;
};

const uid = () => {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
};

const isRecord = (v: unknown): v is PlayerRecord => {
  const r = v as Partial<PlayerRecord> | null;
  return (
    !!r &&
    typeof r.id === 'string' &&
    typeof r.seconds === 'number' &&
    Number.isFinite(r.seconds) &&
    typeof r.at === 'number' &&
    (r.difficulty === 'gentle' || r.difficulty === 'normal' || r.difficulty === 'brutal')
  );
};

export function loadRecords(): PlayerRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isRecord)
      .sort((a, b) => b.at - a.at)
      .slice(0, CAP);
  } catch {
    return [];
  }
}

export function addRecord(input: Omit<PlayerRecord, 'id' | 'at'>): PlayerRecord[] {
  const next = [{ ...input, id: uid(), at: Date.now() }, ...loadRecords()].slice(0, CAP);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function clearRecords() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/** Fastest run for a difficulty; ties broken by hearts. */
export function bestFor(records: PlayerRecord[], difficulty: Difficulty) {
  return records.reduce<PlayerRecord | null>((best, r) => {
    if (r.difficulty !== difficulty) return best;
    if (!best || r.seconds < best.seconds || (r.seconds === best.seconds && r.hearts > best.hearts)) return r;
    return best;
  }, null);
}
