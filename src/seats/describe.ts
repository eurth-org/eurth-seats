/**
 * A result in words: for "Copy description", for screen readers, for the picture's text
 * alternative and for the profile's summary.
 */
import { coalition } from './coalition';
import { formatShare, listWords, seatWords } from './format';
import { LAYOUT_LABELS, type Election } from './model';
import { carries, systemCaption, type Outcome, type PartyResult } from './results';

/** Parties with seats, largest first; equal seats keep their order in the list. */
export function bySeats(outcome: Outcome): PartyResult[] {
  return outcome.parties.filter((p) => p.seats > 0).sort((a, b) => b.seats - a.seats || a.index - b.index);
}

/** "National Assembly of Teland, Election 2026", or whichever of the two is set, or "". */
export function title(election: Election): string {
  return [election.chamber, election.election].filter(Boolean).join(', ');
}

/** The result on one line: "120 seats; Liberal Union 41, National Labour 33, Civic Alliance 22." */
export function summaryLine(outcome: Outcome): string {
  const parties = bySeats(outcome).map((p) => `${p.name} ${p.seats}`);
  if (parties.length === 0) return `${seatWords(outcome.total)}; none filled.`;
  const vacant = outcome.vacant > 0 ? `, vacant ${outcome.vacant}` : '';
  return `${seatWords(outcome.total)}; ${parties.join(', ')}${vacant}.`;
}

/** Who has the majority, or that nobody does, in a sentence. */
export function majoritySentence(outcome: Outcome): string {
  if (outcome.seated === 0) return '';
  const leader = bySeats(outcome)[0]!;
  if (leader.seats >= outcome.majority) {
    const spare = leader.seats - outcome.majority;
    return `${leader.name} has a majority: ${leader.seats} of ${seatWords(outcome.total)}, ${spare === 0 ? 'none' : spare} more than the ${outcome.majority} needed.`;
  }
  const casting = outcome.chair?.party ?? null;
  if (casting !== null && carries(outcome, [casting], outcome.parties[casting]!.seats)) {
    const party = outcome.parties[casting]!;
    return `${party.name} has exactly half, ${party.seats} of ${seatWords(outcome.total)}, and the presiding officer's casting vote: enough to win a tied vote.`;
  }
  if (outcome.vacant > 0) return `No party has a majority yet: ${outcome.majority} of ${seatWords(outcome.total)} are needed.`;
  return `No party has a majority: ${outcome.majority} of ${seatWords(outcome.total)} are needed, and the largest party, ${leader.name}, has ${leader.seats}.`;
}

/** The presiding officer, when they sit apart, in a sentence. "" otherwise. */
export function chairSentence(outcome: Outcome): string {
  if (!outcome.chair) return '';
  const party = outcome.chair.party === null ? 'belongs to no party' : `is from ${outcome.parties[outcome.chair.party]!.name}`;
  return `The presiding officer sits apart, votes only to break a tie, and ${party}.`;
}

/** The members without a vote, in a sentence: "6 non-voting members, not counted in the seats: A 3 and B 3." "" when there are none. */
export function nonVotingSentence(outcome: Outcome): string {
  if (outcome.nonVoting === 0) return '';
  const each = outcome.parties.filter((p) => p.nonVoting > 0).map((p) => `${p.name} ${p.nonVoting}`);
  return `${memberWords(outcome.nonVoting)}, not counted in the seats: ${listWords(each)}.`;
}

/** "1 non-voting member", "6 non-voting members". */
export function memberWords(count: number): string {
  return `${count} non-voting ${count === 1 ? 'member' : 'members'}`;
}

/** One alliance in words: "Left Bloc (National Labour and Civic Alliance) 55 seats, 6 short of a majority". */
export function allianceWords(outcome: Outcome, alliance: Outcome['alliances'][number]): string {
  const names = listWords(alliance.members.map((i) => outcome.parties[i]!.name));
  const short = outcome.majority - alliance.seats;
  const verdict =
    outcome.seated === 0
      ? ''
      : alliance.seats >= outcome.majority
        ? ', a majority'
        : carries(outcome, alliance.members, alliance.seats)
          ? ", exactly half, with the presiding officer's casting vote"
          : `, ${short} short of a majority`;
  return `${alliance.name} (${names}) ${seatWords(alliance.seats)}${verdict}`;
}

/** The alliances in a sentence. "" when no party names one. */
export function alliancesSentence(outcome: Outcome): string {
  if (outcome.alliances.length === 0) return '';
  return `${outcome.alliances.length === 1 ? 'Alliance' : 'Alliances'}: ${outcome.alliances.map((a) => allianceWords(outcome, a)).join('; ')}.`;
}

/**
 * The whole result as a short paragraph of plain text.
 *
 * "National Assembly of Teland, Election 2026. 120 seats, D'Hondt, 5% threshold. Liberal Union
 * 41 seats (33.1% of the vote), … Pirate Party won no seats (2.8%, below the threshold). No
 * party has a majority: …"
 */
export function description(election: Election, outcome: Outcome): string {
  const sentences: string[] = [];
  const heading = title(election);
  if (heading) sentences.push(`${heading}.`);
  sentences.push(`${seatWords(outcome.total)}, ${systemCaption(election)}.`);

  const share = (p: PartyResult): string => (p.voteShare === null || outcome.totalVotes === 0 ? '' : formatShare(p.voteShare));
  const winners = bySeats(outcome).map((p, i) => {
    const votes = share(p);
    const seats = i === 0 ? seatWords(p.seats) : String(p.seats);
    const detail = [votes && (i === 0 ? `${votes} of the vote` : votes), p.overhang > 0 ? `${p.overhang} overhang` : '', p.bonus > 0 ? `${p.bonus} as a bonus` : '']
      .filter(Boolean)
      .join(', ');
    return `${p.name} ${seats}${detail ? ` (${detail})` : ''}`;
  });
  if (winners.length > 0) sentences.push(`${winners.join(', ')}.`);
  else sentences.push('No seats are filled.');

  const without = outcome.parties.filter((p) => p.seats === 0 && (p.votes > 0 || !p.qualified));
  if (without.length > 0 && winners.length > 0) {
    const below = without.filter((p) => !p.qualified && p.votes > 0);
    const others = without.filter((p) => !below.includes(p));
    const named = (list: PartyResult[]): string => listWords(list.map((p) => (share(p) ? `${p.name} (${share(p)})` : p.name)));
    if (below.length > 0) sentences.push(`Below the threshold, with no seats: ${named(below)}.`);
    if (others.length > 0) sentences.push(`No seats: ${named(others)}.`);
  }
  if (outcome.vacant > 0 && winners.length > 0) sentences.push(`${seatWords(outcome.vacant)} ${outcome.vacant === 1 ? 'is' : 'are'} vacant.`);
  const majority = majoritySentence(outcome);
  if (majority) sentences.push(majority);
  for (const extra of [alliancesSentence(outcome), chairSentence(outcome), nonVotingSentence(outcome)]) if (extra) sentences.push(extra);
  const picked = coalition(outcome, election.coalition);
  if (picked.status !== 'empty' && picked.members.length > 1) sentences.push(picked.text);
  if (outcome.tie) {
    const names = (list: number[]): string => listWords(list.map((i) => outcome.parties[i]?.name ?? ''));
    sentences.push(`A dead heat between ${names([...outcome.tie.won, ...outcome.tie.lost])} was settled for ${names(outcome.tie.won)}, on more votes or on being listed first.`);
  }
  return sentences.join(' ');
}

/**
 * What the chamber picture shows, for its text alternative: the layout and the blocks in the
 * order they are drawn.
 */
export function chamberDescription(election: Election, outcome: Outcome): string {
  const blocks = outcome.parties.filter((p) => p.seats > 0).map((p) => `${p.name} ${p.seats}`);
  const layout = LAYOUT_LABELS[election.layout].toLowerCase();
  const benches = election.layout === 'westminster';
  // What is drawn beside the seats: the chair, the members without a vote, the lines round the alliances.
  const extras: string[] = [];
  if (outcome.chair) {
    const where = benches ? 'at the head of the aisle' : election.layout === 'horseshoe' ? 'at the open end' : 'on the floor, in the middle';
    const party = outcome.chair.party === null ? '' : `, in the colour of ${outcome.parties[outcome.chair.party]!.name}`;
    extras.push(`The presiding officer's chair, a square, is ${where}${party}.`);
  }
  if (outcome.nonVoting > 0) {
    const each = outcome.parties.filter((p) => p.nonVoting > 0).map((p) => `${p.name} ${p.nonVoting}`);
    extras.push(`${memberWords(outcome.nonVoting)}, drawn as rings ${benches ? 'on the cross benches at the far end' : 'in a row under the chamber'}: ${listWords(each)}.`);
  }
  const drawn = election.outlines ? outcome.alliances.filter((a) => a.seats > 0) : [];
  if (drawn.length > 0) {
    extras.push(`A line round the outside marks each alliance: ${drawn.map((a) => `${a.name} over ${listWords(a.members.filter((i) => outcome.parties[i]!.seats > 0).map((i) => outcome.parties[i]!.name))}`).join('; ')}.`);
  }
  const more = extras.length > 0 ? ` ${extras.join(' ')}` : '';
  if (blocks.length === 0) return `An empty ${layout} chamber of ${seatWords(outcome.total)}.${more}`;
  const vacant = outcome.vacant > 0 ? `, then ${seatWords(outcome.vacant)} vacant` : '';
  const order = benches ? 'Government benches above, opposition below' : 'From left to right';
  return `A ${layout} chamber of ${seatWords(outcome.total)}. ${order}: ${blocks.join(', ')}${vacant}. A majority is ${outcome.majority}.${more}`;
}

/** The description cut to fit the profile's summary (600 characters), ending on a whole sentence. */
export function profileSummary(election: Election, outcome: Outcome, max = 600): string {
  const full = description(election, outcome);
  if (full.length <= max) return full;
  let out = '';
  for (const sentence of full.match(/[^.]+(?:\.(?!\s)[^.]*)*\.(\s|$)/g) ?? []) {
    if ((out + sentence).trimEnd().length > max) break;
    out += sentence;
  }
  return out.trimEnd() || `${full.slice(0, max - 1).trimEnd()}…`;
}

/**
 * What the person should know about a result, a sentence each: nothing to count, empty
 * seats, too many seats, overhang, a dead heat. Empty when all is well.
 */
export function issueNotes(election: Election, outcome: Outcome): string[] {
  const notes: string[] = [];
  const names = (list: number[]): string => listWords(list.map((i) => outcome.parties[i]?.name ?? ''));
  const typed = election.system === 'direct' ? 'seats' : 'district seats';
  for (const issue of outcome.issues) {
    if (issue === 'no-votes') notes.push(election.parties.length === 0 ? 'Add a party to begin.' : 'Enter some votes, and the seats will be shared out.');
    if (issue === 'none-qualified') notes.push(`Every party is below the ${formatShare(election.threshold / 100).replace('.0%', '%')} threshold, so nobody wins a seat. Lower the threshold.`);
    if (issue === 'vacant') {
      notes.push(
        election.system === 'direct'
          ? `${seatWords(outcome.vacant)} ${outcome.vacant === 1 ? 'is' : 'are'} vacant: the seats entered add up to ${outcome.seated}, and the chamber holds ${outcome.total}.`
          : `${seatWords(outcome.vacant)} ${outcome.vacant === 1 ? 'is' : 'are'} vacant.`,
      );
    }
    if (issue === 'too-many-seats') notes.push(`The ${typed} entered add up to more than the chamber's ${outcome.size}. The chart shows all ${outcome.seated}.`);
    if (issue === 'overhang') {
      const extra = outcome.total - outcome.size;
      notes.push(`${seatWords(extra)} of overhang: the chamber has grown from ${outcome.size} to ${outcome.total}.`);
    }
    if (issue === 'tie' && outcome.tie) {
      notes.push(`A dead heat between ${names([...outcome.tie.won, ...outcome.tie.lost])} was settled for ${names(outcome.tie.won)}: more votes wins, then the party listed first. Real laws mostly draw lots.`);
    }
  }
  return notes;
}
