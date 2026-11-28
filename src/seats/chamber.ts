/**
 * Where every seat goes: the geometry of the three chambers.
 *
 * Hemicycle: rows of an arch, as in Wikipedia's parliament diagrams. Seats are filled in order
 * of their angle, so each party is a wedge and the parties run from left to right.
 *
 * Horseshoe: the same arch on two straight arms, open at the bottom.
 *
 * Westminster: two banks of benches facing each other across an aisle, the government above
 * and the opposition below, both filling from the Speaker's end on the left.
 *
 * Beside the seats, three things can be drawn (see ChamberExtras):
 * - the presiding officer's chair, when they sit apart and only break ties: on the floor of a
 *   hemicycle, at the open end of a horseshoe, at the head of Westminster's aisle;
 * - members without a vote: a row under an arch, the cross benches at the far end of Westminster;
 * - a line round each alliance, along the outside of its parties' seats.
 *
 * Everything is worked out on a canvas 1,000 units wide; the height follows from the layout.
 * `order` is the order in which seats fill in: party by party, left to right.
 */
import type { Layout } from './model';
import type { Outcome } from './results';

/** A run of seats for one party. Party -1 is a vacant seat. */
export interface Block {
  party: number;
  seats: number;
}

export interface Seat {
  x: number;
  y: number;
  /** Index of the party, or -1 for a vacant seat. */
  party: number;
  /** Place in the filling order, from 0. */
  order: number;
}

export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Something drawn beside the seats: the presiding officer's chair, or a member without a vote. */
export interface Extra {
  kind: 'chair' | 'non-voting';
  x: number;
  y: number;
  /** Index of the party, or -1 for none. */
  party: number;
}

/**
 * A line along the outside of one alliance's seats, and where its label goes: straight text,
 * centred on a point just outside the middle of the line and turned to run along it. (Text on
 * a curved path would be neater, but the renderer wikis use leaves it out.)
 */
export interface Band {
  /** The alliance, by its place in ChamberExtras.groups. */
  group: number;
  /** The seats under the line. */
  seats: number;
  /** SVG path data, drawn from left to right. */
  line: string;
  label: {
    x: number;
    y: number;
    /** Degrees to turn the text, clockwise, about (x, y). */
    angle: number;
    /** The widest text that fits: the line's length, less where a curve would leave the ends of straight text adrift. */
    room: number;
  };
}

/** What is drawn beside the seats. Everything is optional. */
export interface ChamberExtras {
  /** Members without a vote, per party, in the order they sit. */
  nonVoting?: readonly Block[];
  /** The presiding officer who sits apart: their party, or null for none. Leave out when the chair is one of the members. */
  chair?: { party: number | null } | null;
  /** Alliances to draw a line round: the party indices in each. */
  groups?: readonly (readonly number[])[];
}

export interface Chamber {
  layout: Layout;
  width: number;
  height: number;
  /** Radius of one seat. */
  radius: number;
  /** Rows of seats: per arch, or per bank of benches. */
  rows: number;
  seats: Seat[];
  /** The majority line: the middle of the arch. Empty for Westminster, where the benches show it. */
  marks: Line[];
  /** The middle of the open floor, where a label fits, and how wide it may be. Null for Westminster. */
  floor: { x: number; y: number; width: number } | null;
  /** The presiding officer's chair and the members without a vote. */
  extras: Extra[];
  /** Radius of one of those: a seat's, but never huge. */
  extraRadius: number;
  /** The lines round the alliances. */
  bands: Band[];
}

export const CANVAS = 1000;
const PAD = 8;
/** Length of the horseshoe's straight arms, where the arch's outer radius is 1.75. */
const ARMS = 1.1;
/** Room round the seats for the alliances' lines and their labels. */
const BAND = 44;
/** How far the ends of a straight label may stand off a curved line. */
const BAND_DRIFT = 16;
/** How far outside the seats a line runs, and the baseline of its label. */
const BAND_LINE = 8;
const BAND_TEXT = 17;
/** The chair and the members without a vote are drawn no larger than this, however few seats there are. */
const EXTRA_MAX = 20;

const round = (n: number): number => Math.round(n * 100) / 100;

/** The blocks to draw for a result: parties with seats in list order, then any vacant seats. */
export function blocksOf(outcome: Outcome): Block[] {
  const blocks = outcome.parties.filter((p) => p.seats > 0).map((p) => ({ party: p.index, seats: p.seats }));
  if (outcome.vacant > 0) blocks.push({ party: -1, seats: outcome.vacant });
  return blocks;
}

/** What to draw beside the seats for a result: the chair, the members without a vote and, if they are switched on, the alliances. */
export function extrasOf(outcome: Outcome, outlines = true): ChamberExtras {
  return {
    nonVoting: outcome.parties.filter((p) => p.nonVoting > 0).map((p) => ({ party: p.index, seats: p.nonVoting })),
    chair: outcome.chair,
    groups: outlines ? outcome.alliances.map((a) => a.members) : [],
  };
}

/** Runs of neighbouring seats that belong to the same alliance: [group, first seat, last seat]. */
function runs(parties: readonly number[], groups: readonly (readonly number[])[], breakBefore: (index: number) => boolean = () => false): [number, number, number][] {
  const groupOf = (party: number): number => (party < 0 ? -1 : groups.findIndex((g) => g.includes(party)));
  const found: [number, number, number][] = [];
  let open: [number, number, number] | null = null;
  parties.forEach((party, i) => {
    const group = groupOf(party);
    if (open && (open[0] !== group || breakBefore(i))) {
      found.push(open);
      open = null;
    }
    if (group >= 0) {
      if (open) open[2] = i;
      else open = [group, i, i];
    }
  });
  if (open) found.push(open);
  return found;
}

/** Where the members without a vote go when they sit in rows: as many rows as it takes, each centred. */
function rowsOf(count: number, perRow: number): number[] {
  const rows = Math.ceil(count / Math.max(1, perRow));
  return Array.from({ length: rows }, (_, r) => Math.floor(count / rows) + (r < count % rows ? 1 : 0));
}

const total = (blocks: readonly Block[]): number => blocks.reduce((sum, b) => sum + Math.max(0, Math.floor(b.seats)), 0);

/** One party index per seat, in filling order. */
const sequence = (blocks: readonly Block[]): number[] => blocks.flatMap((b) => Array.from({ length: Math.max(0, Math.floor(b.seats)) }, () => b.party));

interface Row {
  /** Radius of the row's arc. */
  radius: number;
  /** Length of the row's whole path: up one arm, round the arc, down the other. */
  length: number;
  capacity: number;
}

/** The rows of an arch with this many rows, in units where the outer radius is about 1.75. */
function archRows(rows: number, arms: number): Row[] {
  const seat = 0.4 / rows;
  const gap = 1 / rows;
  return Array.from({ length: rows }, (_, i) => {
    const radius = (3 * rows + 4 * (i + 1) - 2) / (4 * rows);
    const length = 2 * arms + Math.PI * radius;
    return { radius, length, capacity: Math.floor((length - 2 * seat) / gap + 1e-9) + 1 };
  });
}

/** The fewest rows that hold this many seats. */
export function rowsFor(seats: number, arms = 0): number {
  let rows = 1;
  while (archRows(rows, arms).reduce((sum, r) => sum + r.capacity, 0) < seats) rows++;
  return rows;
}

/** Shares `seats` over rows in proportion to what each can hold (largest remainder), never overfilling one. */
function spread(seats: number, capacities: readonly number[]): number[] {
  const room = capacities.reduce((a, b) => a + b, 0);
  const exact = capacities.map((c) => (seats * c) / room);
  const counts = exact.map(Math.floor);
  const order = exact.map((e, i) => ({ i, rest: e - Math.floor(e) })).sort((a, b) => b.rest - a.rest || b.i - a.i);
  let left = seats - counts.reduce((a, b) => a + b, 0);
  for (const { i } of order) {
    if (left === 0) break;
    if (counts[i]! < capacities[i]!) {
      counts[i]!++;
      left--;
    }
  }
  return counts;
}

function arch(layout: 'hemicycle' | 'horseshoe', blocks: readonly Block[], extra: ChamberExtras): Chamber {
  const n = total(blocks);
  const arms = layout === 'horseshoe' ? ARMS : 0;
  const rowCount = rowsFor(Math.max(1, n), arms);
  const rows = archRows(rowCount, arms);
  const seat = 0.4 / rowCount;
  const outer = rows[rowCount - 1]!.radius + seat;
  const inner = rows[0]!.radius - seat;
  const parties = sequence(blocks);
  const groups = extra.groups ?? [];
  const banded = runs(parties, groups).length > 0;
  // Room round the arch for the alliances' lines, or headroom above it for the end of the majority line.
  const margin = banded ? BAND : 0;
  const scale = (CANVAS - 2 * PAD - 2 * margin) / (2 * outer);
  const head = banded ? 3 / scale : seat * 1.6;
  const px = (x: number): number => round(PAD + margin + (x + outer) * scale);
  const py = (y: number): number => round(PAD + margin + (outer + head - y) * scale);
  const radius = seat * scale;
  const extraRadius = Math.min(radius, EXTRA_MAX);

  const counts = spread(n, rows.map((r) => r.capacity));
  const placed: { x: number; y: number; t: number; row: number }[] = [];
  /** A point on the path of radius `r`, this far along it from the foot of the left arm. */
  const point = (r: number, along: number): [number, number] => {
    if (along < arms) return [-r, along - arms];
    if (along <= arms + Math.PI * r) {
      const angle = Math.PI - (along - arms) / r;
      return [r * Math.cos(angle), r * Math.sin(angle)];
    }
    return [r, -(along - arms - Math.PI * r)];
  };
  rows.forEach((row, r) => {
    const count = counts[r]!;
    for (let k = 0; k < count; k++) {
      // Distance along the row's path, from the foot of the left arm to the foot of the right.
      const along = count === 1 ? row.length / 2 : seat + (k * (row.length - 2 * seat)) / (count - 1);
      const [x, y] = point(row.radius, along);
      placed.push({ x: px(x), y: py(y), t: along / row.length, row: r });
    }
  });
  // Filling order: by how far round the arch a seat is, so each party becomes a wedge.
  placed.sort((a, b) => a.t - b.t || b.row - a.row);
  const seats = placed.map((p, order) => ({ x: p.x, y: p.y, party: parties[order] ?? -1, order }));

  // A line round each alliance: along a path just outside the outer row, between the same
  // fractions of the way round as its first and last seat.
  const trace = (r: number, from: number, to: number): { d: string; length: number } => {
    const length = 2 * arms + Math.PI * r;
    const inset = Math.min(5 / scale, ((to - from) * length) / 4);
    const a = from * length + inset;
    const b = to * length - inset;
    const at = (along: number): string => {
      const [x, y] = point(r, along);
      return `${px(x)} ${py(y)}`;
    };
    const bend = arms + Math.PI * r;
    let d = `M${at(a)}`;
    if (a < arms) d += `L${at(Math.min(b, arms))}`;
    if (b > arms && a < bend) d += `A${round(r * scale)} ${round(r * scale)} 0 0 1 ${at(Math.min(b, bend))}`;
    if (b > bend) d += `L${at(b)}`;
    return { d, length: round((b - a) * scale) };
  };
  const bands: Band[] = runs(parties, groups).map(([group, first, last]) => {
    const from = first === 0 ? 0 : (placed[first - 1]!.t + placed[first]!.t) / 2;
    const to = last === placed.length - 1 ? 1 : (placed[last]!.t + placed[last + 1]!.t) / 2;
    const line = trace(outer + BAND_LINE / scale, from, to);
    // The label: at the middle of the line, on a path a little further out, turned to run along it.
    const r = outer + BAND_TEXT / scale;
    const along = ((from + to) / 2) * (2 * arms + Math.PI * r);
    const [x, y] = point(r, along);
    const onArc = along >= arms && along <= arms + Math.PI * r;
    const angle = along < arms ? -90 : onArc ? 90 - ((Math.PI - (along - arms) / r) * 180) / Math.PI : 90;
    const room = onArc ? Math.min(line.length, Math.sqrt(8 * r * scale * BAND_DRIFT)) : line.length;
    return { group, seats: last - first + 1, line: line.d, label: { x: px(x), y: py(y), angle: round(angle), room: round(room) } };
  });

  const centre = px(0);
  const extras: Extra[] = [];
  if (extra.chair) {
    // In the middle of the floor's straight edge: where the chair faces every member.
    extras.push({ kind: 'chair', x: centre, y: round(py(-arms) - extraRadius * 1.25), party: extra.chair.party ?? -1 });
  }
  // Members without a vote: in rows under the chamber, in the order their parties sit.
  const guests = sequence(extra.nonVoting ?? []);
  const step = extraRadius * 2.5;
  const foot = py(-arms);
  const guestRows = guests.length > 0 ? rowsOf(guests.length, Math.floor((CANVAS - 2 * PAD) / step)) : [];
  let next = 0;
  guestRows.forEach((count, r) => {
    for (let k = 0; k < count; k++) {
      extras.push({ kind: 'non-voting', x: round(centre + (k - (count - 1) / 2) * step), y: round(foot + extraRadius * 2.8 + r * step), party: guests[next++]! });
    }
  });
  const below = guestRows.length > 0 ? extraRadius * 3.8 + (guestRows.length - 1) * step : 0;

  // With a chair on a hemicycle's floor, the label moves up to leave it room.
  const floorY = layout === 'horseshoe' ? inner * 0.1 - arms / 2 : inner * (extra.chair ? 0.5 : 0.32);
  return {
    layout,
    width: CANVAS,
    height: round(2 * PAD + margin + (outer + head + arms) * scale + below),
    radius: round(radius),
    rows: rowCount,
    seats,
    marks: [{ x1: centre, y1: py(outer + head), x2: centre, y2: py(inner - seat * 0.8) }],
    floor: { x: centre, y: py(floorY), width: round(inner * 2 * scale * (layout === 'horseshoe' ? 0.86 : 0.8)) },
    extras,
    extraRadius: round(extraRadius),
    bands,
  };
}

function westminster(blocks: readonly Block[], government: ReadonlySet<number>, extra: ChamberExtras): Chamber {
  const above = blocks.filter((b) => government.has(b.party));
  const below = blocks.filter((b) => !government.has(b.party));
  const most = Math.max(1, total(above), total(below));
  const rows = Math.max(1, Math.min(12, Math.round(Math.sqrt(most / 5))));
  const columns = Math.ceil(most / rows);
  const groups = extra.groups ?? [];
  const upper = sequence(above);
  const lower = sequence(below);
  const banded = runs([...upper, ...lower], groups).length > 0;
  const margin = banded ? BAND : 0;
  // The chair takes a column at the head of the aisle; members without a vote take the cross
  // benches at the far end, in columns as tall as both banks and the aisle together.
  const guests = sequence(extra.nonVoting ?? []);
  const crossRows = 2 * rows + 1;
  const crossColumns = Math.ceil(guests.length / crossRows);
  const before = extra.chair ? 1.3 : 0;
  const after = crossColumns > 0 ? crossColumns + 0.6 : 0;
  const cell = Math.min(48, (CANVAS - 2 * PAD) / (columns + before + after));
  const aisle = cell * 1.4;
  const left = (CANVAS - (columns + before + after) * cell) / 2 + before * cell;
  const top = PAD + margin;
  const floorTop = top + rows * cell;
  const middle = floorTop + aisle / 2;

  const seats: Seat[] = [];
  const bank = (side: readonly number[], y: (row: number) => number): void => {
    side.forEach((party, j) => {
      // Column by column from the Speaker's end; within a column, from the aisle outwards.
      seats.push({ x: round(left + (Math.floor(j / rows) + 0.5) * cell), y: round(y(j % rows)), party, order: seats.length });
    });
  };
  bank(upper, (row) => floorTop - (row + 0.5) * cell);
  bank(lower, (row) => floorTop + aisle + (row + 0.5) * cell);

  // A line along the back of each alliance's benches: above the government's, below the opposition's.
  const bottom = floorTop + aisle + rows * cell;
  const bands: Band[] = runs(seats.map((s) => s.party), groups, (i) => i === upper.length).map(([group, first, last]) => {
    const onTop = first < upper.length;
    const side = onTop ? upper : lower;
    const a = onTop ? first : first - upper.length;
    const b = onTop ? last : last - upper.length;
    const column = (j: number): number => left + (Math.floor(j / rows) + 0.5) * cell;
    // A party that starts or ends part-way up a column shares it: each line stops short of the middle.
    let x1 = column(a) + (a % rows === 0 ? -0.45 : 0.08) * cell;
    let x2 = column(b) + (b % rows === rows - 1 || b === side.length - 1 ? 0.45 : -0.08) * cell;
    if (x2 - x1 < cell * 0.4) [x1, x2] = [column(a) - cell * 0.2, column(a) + cell * 0.2];
    return {
      group,
      seats: last - first + 1,
      line: `M${round(x1)} ${round(onTop ? top - BAND_LINE : bottom + BAND_LINE)}H${round(x2)}`,
      // The label stands on its baseline: above the upper line, and far enough under the lower one for its letters.
      label: { x: round((x1 + x2) / 2), y: round(onTop ? top - BAND_TEXT : bottom + BAND_TEXT + 16), angle: 0, room: round(x2 - x1) },
    };
  });

  const extras: Extra[] = [];
  if (extra.chair) extras.push({ kind: 'chair', x: round(left - 0.8 * cell), y: round(middle), party: extra.chair.party ?? -1 });
  let next = 0;
  for (let c = 0; c < crossColumns; c++) {
    const count = Math.min(crossRows, guests.length - c * crossRows);
    for (let k = 0; k < count; k++) {
      extras.push({ kind: 'non-voting', x: round(left + (columns + 0.6 + c + 0.5) * cell), y: round(middle + (k - (count - 1) / 2) * cell), party: guests[next++]! });
    }
  }

  return {
    layout: 'westminster',
    width: CANVAS,
    height: round(2 * PAD + 2 * margin + 2 * rows * cell + aisle),
    radius: round(cell * 0.4),
    rows,
    seats,
    marks: [],
    floor: null,
    extras,
    extraRadius: round(cell * 0.4),
    bands,
  };
}

/**
 * Places every seat.
 * @param blocks parties in the order they sit, left to right (see blocksOf)
 * @param government Westminster only: the parties on the government benches. If none of them
 *   has a seat, the largest party governs alone.
 * @param extras the chair, the members without a vote and the alliances (see extrasOf)
 */
export function drawChamber(layout: Layout, blocks: readonly Block[], government: readonly number[] = [], extras: ChamberExtras = {}): Chamber {
  const seated = blocks.filter((b) => b.seats > 0);
  if (layout !== 'westminster') return arch(layout, seated, extras);
  let side = new Set(government.filter((i) => seated.some((b) => b.party === i && i >= 0)));
  if (side.size === 0) {
    const parties = seated.filter((b) => b.party >= 0);
    const largest = parties.reduce<Block | null>((best, b) => (best === null || b.seats > best.seats ? b : best), null);
    side = new Set(largest ? [largest.party] : []);
  }
  return westminster(seated, side, extras);
}
