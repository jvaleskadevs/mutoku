export const SYMBOLS = ['I', 'L', 'O', 'V', 'E', 'Y', 'Ø', 'U', '♥'] as const;

export type Difficulty = 'gentle' | 'normal' | 'brutal';

export const CLUES: Record<Difficulty, number> = {
  gentle: 45,
  normal: 34,
  brutal: 25,
};

export type Board = (string | '')[];

const rnd = (n: number) => Math.floor(Math.random() * n);

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Full solved grid, values 0-8. */
function fullGrid(): number[] {
  const g = new Array(81).fill(-1);
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);

  function rec(i: number): boolean {
    if (i === 81) return true;
    const r = (i / 9) | 0;
    const c = i % 9;
    const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
    for (const v of shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8])) {
      const bit = 1 << v;
      if (rows[r] & bit || cols[c] & bit || boxes[b] & bit) continue;
      g[i] = v;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      if (rec(i + 1)) return true;
      g[i] = -1;
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;
    }
    return false;
  }

  rec(0);
  return g;
}

/** Counts solutions up to `cap` (2 is enough for uniqueness checks). */
export function countSolutions(grid: number[], cap = 2): number {
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);

  for (let i = 0; i < 81; i++) {
    const v = grid[i];
    if (v < 0) continue;
    const r = (i / 9) | 0;
    const c = i % 9;
    const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
    const bit = 1 << v;
    rows[r] |= bit;
    cols[c] |= bit;
    boxes[b] |= bit;
  }

  const g = grid.slice();
  let count = 0;

  function rec(): void {
    if (count >= cap) return;

    // minimum-remaining-values cell choice
    let best = -1;
    let bestMask = 0;
    let bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i] >= 0) continue;
      const r = (i / 9) | 0;
      const c = i % 9;
      const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
      const used = rows[r] | cols[c] | boxes[b];
      let mask = 0;
      let n = 0;
      for (let v = 0; v < 9; v++) if (!(used & (1 << v))) { mask |= 1 << v; n++; }
      if (n === 0) return;
      if (n < bestN) { bestN = n; best = i; bestMask = mask; if (n === 1) break; }
    }

    if (best === -1) { count++; return; }

    const r = (best / 9) | 0;
    const c = best % 9;
    const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
    for (let v = 0; v < 9; v++) {
      const bit = 1 << v;
      if (!(bestMask & bit)) continue;
      g[best] = v;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      rec();
      g[best] = -1;
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      boxes[b] &= ~bit;
      if (count >= cap) return;
    }
  }

  rec();
  return count;
}

export function makePuzzle(difficulty: Difficulty): { solution: Board; puzzle: Board } {
  const sol = fullGrid();
  const grid = sol.slice();
  const target = CLUES[difficulty];
  let clues = 81;

  for (const i of shuffle([...Array(81).keys()])) {
    if (clues <= target) break;
    const backup = grid[i];
    grid[i] = -1;
    if (countSolutions(grid, 2) === 1) clues--;
    else grid[i] = backup;
  }

  const toBoard = (g: number[]): Board => g.map((v) => (v < 0 ? '' : SYMBOLS[v]));
  return { solution: toBoard(sol), puzzle: toBoard(grid) };
}

export function findConflicts(cells: Board): Set<number> {
  const bad = new Set<number>();
  const groups: number[][] = [];

  for (let r = 0; r < 9; r++) groups.push([...Array(9).keys()].map((c) => r * 9 + c));
  for (let c = 0; c < 9; c++) groups.push([...Array(9).keys()].map((r) => r * 9 + c));
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const g: number[] = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g.push((br * 3 + r) * 9 + bc * 3 + c);
      groups.push(g);
    }
  }

  for (const group of groups) {
    const seen = new Map<string, number>();
    for (const i of group) {
      const v = cells[i];
      if (!v) continue;
      const prev = seen.get(v);
      if (prev !== undefined) { bad.add(i); bad.add(prev); }
      else seen.set(v, i);
    }
  }
  return bad;
}
