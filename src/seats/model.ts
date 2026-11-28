/**
 * An election, as Seats holds it: a chamber, a way of counting and a list of parties.
 *
 * Everything that arrives from outside (a link, a pasted table, a profile file) goes through
 * cleanElection before it is counted or drawn: it is someone else's input.
 */
import { cleanColour, defaultColour } from './colours';

/** The formulas that share out seats in proportion to votes. */
export const FORMULAS = ['dhondt', 'sainte-lague', 'modified-sainte-lague', 'hare', 'droop'] as const;
export type FormulaId = (typeof FORMULAS)[number];

/**
 * How votes become seats. The five formulas, plus:
 * - direct: seats are typed in (first past the post, or any system counted elsewhere);
 * - mixed: district seats are typed in and list seats are worked out.
 */
export const SYSTEMS = [...FORMULAS, 'direct', 'mixed'] as const;
export type SystemId = (typeof SYSTEMS)[number];

/** Mixed systems: list seats beside the districts (parallel) or topping them up (compensatory). */
export const MIXED_MODES = ['compensatory', 'parallel'] as const;
export type MixedMode = (typeof MIXED_MODES)[number];

export const LAYOUTS = ['hemicycle', 'westminster', 'horseshoe'] as const;
export type Layout = (typeof LAYOUTS)[number];

/** Votes are typed as counts (1,443,545) or as percentages (33.1). */
export type VotesAs = 'counts' | 'percent';

export interface Party {
  name: string;
  /** Six-digit hex, lower case. */
  colour: string;
  /** Votes for the party: a whole number of votes, or a percentage with up to three decimals. */
  votes: number;
  /** Seats typed in: every seat when the system is direct, district seats when it is mixed. Otherwise unused. */
  seats: number;
  /**
   * Members who sit in the chamber without a vote: delegates, observers, spokespeople. They are
   * drawn apart from the seats and count towards nothing: not the chamber's size, not a majority.
   */
  nonVoting: number;
  /** The alliance the party belongs to, by name: parties with the same name (in any case) are allies. "" for none. */
  alliance: string;
}

export interface Election {
  /** The chamber's name, for example "National Assembly of Teland". */
  chamber: string;
  /** A label for the election, for example "Election 2026". */
  election: string;
  /** Seats in the chamber. */
  size: number;
  system: SystemId;
  /** National threshold: the percentage of all votes a party needs to win list seats. 0 for none. */
  threshold: number;
  /** Majority bonus: seats given to the party with the most votes before the rest are shared out. 0 for none. */
  bonus: number;
  /** For mixed systems only. */
  mixedMode: MixedMode;
  /** For mixed systems only: the formula for the list seats. */
  listFormula: FormulaId;
  votesAs: VotesAs;
  layout: Layout;
  /** The parties picked in the coalition builder, by their place in the list. */
  coalition: number[];
  /**
   * True when the presiding officer sits apart from the members and votes only to break a tie,
   * as the Vice President does in the United States Senate. False when the chair is simply one
   * of the members, and nothing more is drawn or counted.
   */
  chair: boolean;
  /** The presiding officer's party, by its place in the list, or -1 for none. Only read when `chair` is true. */
  chairParty: number;
  /** Draw a line round each alliance in the chamber. On by default; it only shows once a party names an alliance. */
  outlines: boolean;
  /** Parties in the order they sit, left to right. */
  parties: Party[];
}

export const MAX_SIZE = 3000;
export const MAX_PARTIES = 30;
export const MAX_NAME = 60;
export const MAX_TITLE = 80;
export const MAX_VOTES = 1e12;
export const MAX_THRESHOLD = 50;
/** Non-voting members, for each party. */
export const MAX_NON_VOTING = 100;
export const MAX_ALLIANCE = 40;

export const SYSTEM_LABELS: Record<SystemId, string> = {
  dhondt: "D'Hondt",
  'sainte-lague': 'Sainte-Laguë',
  'modified-sainte-lague': 'Modified Sainte-Laguë',
  hare: 'Largest remainder (Hare)',
  droop: 'Largest remainder (Droop)',
  direct: 'Seats entered directly',
  mixed: 'Mixed-member',
};

export const LAYOUT_LABELS: Record<Layout, string> = {
  hemicycle: 'Hemicycle',
  westminster: 'Westminster',
  horseshoe: 'Horseshoe',
};

const number = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const whole = (value: unknown, min: number, max: number, fallback: number): number => Math.round(number(value, min, max, fallback));
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** A name or title: plain text on one line, no markup, no control characters, cut to length. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[<>\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

/** Votes as typed: never negative, whole when they are counts, three decimals at most when they are percentages. */
export function cleanVotes(value: unknown, votesAs: VotesAs): number {
  return votesAs === 'percent' ? Math.round(number(value, 0, 100, 0) * 1000) / 1000 : whole(value, 0, MAX_VOTES, 0);
}

export function cleanParty(value: unknown, index: number, votesAs: VotesAs): Party {
  const o = record(value);
  return {
    name: cleanText(o.name, MAX_NAME) || `Party ${index + 1}`,
    colour: cleanColour(o.colour, defaultColour(index)),
    votes: cleanVotes(o.votes, votesAs),
    seats: whole(o.seats, 0, MAX_SIZE, 0),
    nonVoting: whole(o.nonVoting, 0, MAX_NON_VOTING, 0),
    alliance: cleanText(o.alliance, MAX_ALLIANCE),
  };
}

/** Any value, made into an election that is safe to count and draw. */
export function cleanElection(value: unknown): Election {
  const o = record(value);
  const votesAs: VotesAs = o.votesAs === 'counts' ? 'counts' : 'percent';
  const parties = (Array.isArray(o.parties) ? o.parties : []).slice(0, MAX_PARTIES).map((p, i) => cleanParty(p, i, votesAs));
  const size = whole(o.size, 1, MAX_SIZE, 100);
  const picked = (Array.isArray(o.coalition) ? o.coalition : [])
    .map((i) => (typeof i === 'number' && Number.isInteger(i) ? i : -1))
    .filter((i) => i >= 0 && i < parties.length);
  return {
    chamber: cleanText(o.chamber, MAX_TITLE),
    election: cleanText(o.election, MAX_TITLE),
    size,
    system: oneOf(o.system, SYSTEMS, 'dhondt'),
    threshold: Math.round(number(o.threshold, 0, MAX_THRESHOLD, 0) * 100) / 100,
    bonus: whole(o.bonus, 0, size, 0),
    mixedMode: oneOf(o.mixedMode, MIXED_MODES, 'compensatory'),
    listFormula: oneOf(o.listFormula, FORMULAS, 'sainte-lague'),
    votesAs,
    layout: oneOf(o.layout, LAYOUTS, 'hemicycle'),
    coalition: [...new Set(picked)].sort((a, b) => a - b),
    chair: o.chair === true,
    chairParty: typeof o.chairParty === 'number' && Number.isInteger(o.chairParty) && o.chairParty >= 0 && o.chairParty < parties.length ? o.chairParty : -1,
    outlines: o.outlines !== false,
    parties,
  };
}

/** An empty chamber of 100 seats, counted by D'Hondt. */
export function emptyElection(): Election {
  return cleanElection({});
}

/**
 * The election Seats opens with: the National Assembly of Teland, a made-up country.
 * Parties are listed as they sit, from left to right.
 */
export function defaultElection(): Election {
  return cleanElection({
    chamber: 'National Assembly of Teland',
    election: 'Election 2026',
    size: 120,
    system: 'dhondt',
    threshold: 5,
    votesAs: 'percent',
    parties: [
      { name: 'National Labour', votes: 26.4, colour: '#806220' },
      { name: 'Civic Alliance', votes: 17.9, colour: '#47e9f4' },
      { name: 'Liberal Union', votes: 33.1, colour: '#2698d4' },
      { name: 'Agrarian League', votes: 11.6, colour: '#144800' },
      { name: 'Independents', votes: 8.2, colour: '#a69af9' },
      { name: 'Pirate Party', votes: 2.8, colour: '#540012' },
    ],
  });
}

/** A party to add at the end of the list. */
export function newParty(election: Election): Party {
  const index = election.parties.length;
  const used = new Set(election.parties.map((p) => p.colour));
  let colour = defaultColour(index);
  for (let i = 0; i < 10 && used.has(colour); i++) colour = defaultColour(index + i + 1);
  return { name: `Party ${index + 1}`, colour, votes: 0, seats: 0, nonVoting: 0, alliance: '' };
}

/**
 * Votes as whole numbers, so that every comparison in the count is exact: counts as they are,
 * percentages in thousandths of a point.
 */
export function voteUnits(election: Election): number[] {
  return election.parties.map((p) => (election.votesAs === 'percent' ? Math.round(p.votes * 1000) : Math.round(p.votes)));
}

/** True for the systems that work seats out from votes, for the whole chamber. */
export function isFormula(system: SystemId): system is FormulaId {
  return (FORMULAS as readonly string[]).includes(system);
}

/**
 * The election without the party at this place. Coalition picks and the presiding officer keep
 * pointing at the same parties; a presiding officer from the party removed is left without one.
 */
export function removeParty(election: Election, index: number): Election {
  if (index < 0 || index >= election.parties.length) return election;
  const chair = election.chairParty;
  return {
    ...election,
    parties: election.parties.filter((_, i) => i !== index),
    coalition: election.coalition.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i)),
    chairParty: chair === index ? -1 : chair > index ? chair - 1 : chair,
  };
}

/** The election with a party moved one place left (-1) or right (+1) in the chamber. Coalition picks and the presiding officer follow their parties. */
export function moveParty(election: Election, index: number, by: -1 | 1): Election {
  const to = index + by;
  if (index < 0 || index >= election.parties.length || to < 0 || to >= election.parties.length) return election;
  const parties = [...election.parties];
  [parties[index], parties[to]] = [parties[to]!, parties[index]!];
  const follow = (i: number): number => (i === index ? to : i === to ? index : i);
  return { ...election, parties, coalition: election.coalition.map(follow).sort((a, b) => a - b), chairParty: follow(election.chairParty) };
}

/** One alliance: the parties that name it, in list order. */
export interface AllianceGroup {
  /** As the first party to name it spelled it. */
  name: string;
  /** The parties in it, by their place in the list. */
  members: number[];
}

/** The alliances the parties name, in the order they first appear. Names match in any case. */
export function alliancesOf(parties: readonly Pick<Party, 'alliance'>[]): AllianceGroup[] {
  const groups = new Map<string, AllianceGroup>();
  parties.forEach((party, index) => {
    const key = party.alliance.toLowerCase();
    if (!key) return;
    const group = groups.get(key);
    if (group) group.members.push(index);
    else groups.set(key, { name: party.alliance, members: [index] });
  });
  return [...groups.values()];
}
