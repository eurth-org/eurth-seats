/**
 * What sits beside the seats: members without a vote, a presiding officer who only breaks
 * ties, and alliances with a line round them.
 */
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/content/presets';
import { blocksOf, drawChamber, extrasOf, type Chamber } from '../src/seats/chamber';
import { coalition, minimalWinning } from '../src/seats/coalition';
import { alliancesSentence, chairSentence, chamberDescription, description, majoritySentence, nonVotingSentence } from '../src/seats/describe';
import { mexican } from '../src/seats/eggs';
import { csv, json, markdown } from '../src/seats/exports';
import { electionFromLink, electionLink, fromCompact, toCompact } from '../src/seats/link';
import { alliancesOf, cleanElection, defaultElection, LAYOUTS, MAX_NON_VOTING, moveParty, removeParty, type Election, type Party } from '../src/seats/model';
import { chamberPicture } from '../src/seats/picture';
import { fromSeatsSection, toSeatsSection } from '../src/seats/profile';
import { bandLabel } from '../src/seats/render';
import { carries, count } from '../src/seats/results';
import { wikitext } from '../src/seats/wikitext';

const election = (value: Omit<Partial<Election>, 'parties'> & { parties: Partial<Party>[] }): Election => cleanElection(value);

// Teland with everything: two alliances, six members without a vote and a Liberal in the chair.
const teland = defaultElection();
const full = election({
  ...teland,
  chair: true,
  chairParty: 2,
  parties: teland.parties.map((p, i) => ({ ...p, alliance: i < 2 ? 'Left Bloc' : i < 4 ? 'Centre-right pact' : '', nonVoting: [3, 0, 2, 0, 1, 0][i] })),
});
const outcome = count(full);
const draw = (e: Election): Chamber => drawChamber(e.layout, blocksOf(count(e)), e.coalition, extrasOf(count(e), e.outlines));

// The United States Senate as Fjana described it: level, with the Vice President to break ties.
const senate = (chairParty: number, seats: [number, number] = [50, 50]): Election =>
  election({ size: seats[0] + seats[1], system: 'direct', chair: true, chairParty, parties: [{ name: 'Democrats', seats: seats[0] }, { name: 'Republicans', seats: seats[1] }] });

describe('the model', () => {
  it('opens without any of it', () => {
    expect(teland).toMatchObject({ chair: false, chairParty: -1, outlines: true });
    for (const party of teland.parties) expect(party).toMatchObject({ nonVoting: 0, alliance: '' });
    const plain = count(teland);
    expect(plain).toMatchObject({ nonVoting: 0, chair: null, alliances: [] });
    expect(extrasOf(plain)).toEqual({ nonVoting: [], chair: null, groups: [] });
  });

  it("cleans what arrives: whole numbers within range, plain text, a chair's party that exists", () => {
    const odd = election({ chair: true, chairParty: 7, outlines: false, parties: [{ nonVoting: 2.6, alliance: '  <b>Left</b>   Bloc ' }, { nonVoting: -4, alliance: 'x'.repeat(90) }, { nonVoting: 1e9 }] });
    expect(odd.parties.map((p) => p.nonVoting)).toEqual([3, 0, MAX_NON_VOTING]);
    expect(odd.parties[0]!.alliance).toBe('b Left /b Bloc');
    expect(odd.parties[1]!.alliance).toHaveLength(40);
    expect(odd).toMatchObject({ chair: true, chairParty: -1, outlines: false });
    for (const bad of ['yes', 1, null]) expect(cleanElection({ chair: bad }).chair).toBe(false);
    for (const bad of [1.5, '1', -2]) expect(cleanElection({ chair: true, chairParty: bad, parties: [{}, {}] }).chairParty).toBe(-1);
    expect(cleanElection(full)).toEqual(full);
  });

  it('groups parties by the alliance they name, whatever the case, in the order they first appear', () => {
    expect(alliancesOf([{ alliance: 'Left Bloc' }, { alliance: '' }, { alliance: 'Right' }, { alliance: 'left bloc' }])).toEqual([
      { name: 'Left Bloc', members: [0, 3] },
      { name: 'Right', members: [2] },
    ]);
    expect(alliancesOf([])).toEqual([]);
  });

  it("removing or moving a party keeps the chair with the presiding officer's own party", () => {
    expect(removeParty(full, 0).chairParty).toBe(1);
    expect(removeParty(full, 4).chairParty).toBe(2);
    // Their party is gone: the presiding officer stays, without one.
    expect(removeParty(full, 2)).toMatchObject({ chair: true, chairParty: -1 });
    expect(moveParty(full, 2, 1).chairParty).toBe(3);
    expect(moveParty(full, 1, 1).chairParty).toBe(1);
    expect(moveParty(full, 4, 1).chairParty).toBe(2);
    expect(moveParty({ ...full, chairParty: -1 }, 0, 1).chairParty).toBe(-1);
    for (const changed of [removeParty(full, 0), removeParty(full, 2), moveParty(full, 2, 1)]) expect(cleanElection(changed)).toEqual(changed);
  });
});

describe('the link', () => {
  it('carries all of it, and comes back exactly as it went in', () => {
    for (const e of [full, { ...full, outlines: false }, senate(-1), senate(0), senate(1)]) {
      expect(fromCompact(JSON.parse(JSON.stringify(toCompact(e))))).toEqual(e);
      expect(electionFromLink(electionLink(e, 'https://seats.eurth.org/'))).toEqual(e);
    }
  });

  it('adds only what is set: a party ends where its last value does', () => {
    const compact = toCompact(full);
    expect(compact.k).toBe(3);
    expect(compact).not.toHaveProperty('a');
    expect(compact.p).toEqual([
      ['National Labour', '806220', 26.4, 0, 3, 'Left Bloc'],
      ['Civic Alliance', '47e9f4', 17.9, 0, 0, 'Left Bloc'],
      ['Liberal Union', '2698d4', 33.1, 0, 2, 'Centre-right pact'],
      ['Agrarian League', '144800', 11.6, 0, 0, 'Centre-right pact'],
      ['Independents', 'a69af9', 8.2, 0, 1],
      ['Pirate Party', '540012', 2.8],
    ]);
    expect(toCompact(senate(-1)).k).toBe(0);
    expect(toCompact({ ...full, outlines: false }).a).toBe(0);
    for (const key of ['k', 'a']) expect(toCompact(teland)).not.toHaveProperty(key);
  });

  it('still reads a link made before any of this existed', () => {
    const old = { n: 'Old House', s: 10, y: 'di', c: [0], p: [['A', '2698d4', 0, 6], ['B', '806220', 0, 4]] };
    expect(fromCompact(old)).toEqual(election({ chamber: 'Old House', size: 10, system: 'direct', coalition: [0], parties: [{ name: 'A', seats: 6, colour: '#2698d4' }, { name: 'B', seats: 4, colour: '#806220' }] }));
    expect(fromCompact({ k: 'x', a: 'off', p: [['A', '2698d4', 1, 0, 'many', 7]] })).toMatchObject({ chair: false, outlines: true, parties: [{ nonVoting: 0, alliance: '' }] });
  });
});

describe('members without a vote', () => {
  it('are in none of the counts: not the seats, the shares or the majority', () => {
    const plain = count(teland);
    expect(outcome.nonVoting).toBe(6);
    expect(outcome.parties.map((p) => p.nonVoting)).toEqual([3, 0, 2, 0, 1, 0]);
    expect(outcome.parties.map((p) => p.seats)).toEqual(plain.parties.map((p) => p.seats));
    expect(outcome).toMatchObject({ total: 120, seated: 120, vacant: 0, majority: 61, gallagher: plain.gallagher });
    expect(blocksOf(outcome)).toEqual(blocksOf(plain));
    // A group with nothing but observers: no votes, no seats, three members.
    const observers = count(election({ size: 56, system: 'direct', parties: [{ name: 'Members', seats: 56 }, { name: 'Observers', nonVoting: 3 }] }));
    expect(observers).toMatchObject({ total: 56, majority: 29, nonVoting: 3, hung: false });
    expect(extrasOf(observers).nonVoting).toEqual([{ party: 1, seats: 3 }]);
  });

  it('are named in the description, and never help a coalition', () => {
    expect(nonVotingSentence(outcome)).toBe('6 non-voting members, not counted in the seats: National Labour 3, Liberal Union 2 and Independents 1.');
    expect(nonVotingSentence(count(election({ size: 5, system: 'direct', parties: [{ name: 'A', seats: 5, nonVoting: 1 }] })))).toBe('1 non-voting member, not counted in the seats: A 1.');
    expect(nonVotingSentence(count(teland))).toBe('');
    expect(description(full, outcome)).toContain('6 non-voting members, not counted in the seats');
    const tight = count(election({ size: 100, system: 'direct', parties: [{ name: 'A', seats: 50, nonVoting: 9 }, { name: 'B', seats: 50 }] }));
    expect(coalition(tight, [0]).status).toBe('short');
    expect(tight.hung).toBe(true);
  });
});

describe('a presiding officer who only breaks ties', () => {
  it('gives a party with exactly half the seats the last word', () => {
    const led = count(senate(1));
    expect(led).toMatchObject({ total: 100, majority: 51, chair: { party: 1 }, hung: false });
    expect(majoritySentence(led)).toBe("Republicans has exactly half, 50 of 100 seats, and the presiding officer's casting vote: enough to win a tied vote.");
    expect(coalition(led, [1])).toMatchObject({ status: 'casting', seats: 50, margin: -1 });
    expect(coalition(led, [1]).text).toBe('Republicans holds 50 of the 100 seats: exactly half, and the presiding officer, from Republicans, breaks every tie their way.');
    expect(coalition(led, [0])).toMatchObject({ status: 'short' });
    expect(coalition(led, [0]).text).toBe('Democrats holds 50 of the 100 seats: exactly half, 1 seat short of the 51 needed for a majority. The presiding officer, from Republicans, would break each tie against them.');
    expect(minimalWinning(led)).toEqual([[1]]);
  });

  it('settles nothing when they belong to no party, or when the house is not level', () => {
    const neutral = count(senate(-1));
    expect(neutral).toMatchObject({ chair: { party: null }, hung: true });
    expect(coalition(neutral, [0]).text).toBe('Democrats holds 50 of the 100 seats: exactly half, 1 seat short of the 51 needed for a majority. The presiding officer, who belongs to no party, would break each tie.');
    expect(minimalWinning(neutral)).toEqual([[0, 1]]);
    // 49 to 51: the chair's party is simply short, and an odd house can never be level.
    expect(count(senate(0, [49, 51])).hung).toBe(false);
    expect(coalition(count(senate(0, [49, 51])), [0]).status).toBe('short');
    expect(count(senate(0, [50, 51]))).toMatchObject({ majority: 51, hung: false });
    expect(carries(count(senate(0, [50, 51])), [0], 50)).toBe(false);
    // Without the chair set apart, exactly half is never enough.
    const plain = count(election({ size: 100, system: 'direct', chairParty: 0, parties: [{ seats: 50 }, { seats: 50 }] }));
    expect(plain).toMatchObject({ chair: null, hung: true });
  });

  it('counts for a coalition that holds half the house with their party in it', () => {
    const e = election({ size: 100, system: 'direct', chair: true, chairParty: 2, parties: [{ name: 'A', seats: 40 }, { name: 'B', seats: 10 }, { name: 'C', seats: 10 }, { name: 'D', seats: 40 }] });
    const o = count(e);
    expect(o.hung).toBe(true);
    expect(coalition(o, [0, 2]).status).toBe('casting');
    expect(coalition(o, [0, 1]).status).toBe('short');
    expect(coalition(o, [0, 1, 2]).status).toBe('majority');
    // Every set listed wins, and none still wins once a member leaves: A + B + C is not minimal, because A + C already carries the house.
    const sets = minimalWinning(o);
    expect(sets).toContainEqual([0, 2]);
    expect(sets).toContainEqual([2, 3]);
    expect(sets).toContainEqual([0, 3]);
    expect(sets).not.toContainEqual([0, 1, 2]);
    const seatsOf = (members: number[]): number => members.reduce((sum, i) => sum + o.parties[i]!.seats, 0);
    for (const members of sets) {
      expect(carries(o, members, seatsOf(members))).toBe(true);
      for (const m of members) {
        const rest = members.filter((i) => i !== m);
        expect(carries(o, rest, seatsOf(rest)), `${members} without ${m}`).toBe(false);
      }
    }
  });

  it('is described, with their party or without one', () => {
    expect(chairSentence(outcome)).toBe('The presiding officer sits apart, votes only to break a tie, and is from Liberal Union.');
    expect(chairSentence(count(senate(-1)))).toBe('The presiding officer sits apart, votes only to break a tie, and belongs to no party.');
    expect(chairSentence(count(teland))).toBe('');
    expect(description(full, outcome)).toContain('The presiding officer sits apart');
  });
});

describe('alliances', () => {
  it('add up the seats of the parties that name them', () => {
    expect(outcome.alliances).toEqual([
      { name: 'Left Bloc', members: [0, 1], seats: 55 },
      { name: 'Centre-right pact', members: [2, 3], seats: 55 },
    ]);
    expect(alliancesSentence(outcome)).toBe(
      'Alliances: Left Bloc (National Labour and Civic Alliance) 55 seats, 6 short of a majority; Centre-right pact (Liberal Union and Agrarian League) 55 seats, 6 short of a majority.',
    );
    const one = count(election({ size: 10, system: 'direct', parties: [{ name: 'A', seats: 4, alliance: 'Us' }, { name: 'B', seats: 3, alliance: 'us' }, { name: 'C', seats: 3 }] }));
    expect(alliancesSentence(one)).toBe('Alliance: Us (A and B) 7 seats, a majority.');
    expect(alliancesSentence(count(teland))).toBe('');
    // Level, with the chair: the alliance carries the house.
    const level = count(election({ size: 10, system: 'direct', chair: true, chairParty: 1, parties: [{ name: 'A', seats: 3, alliance: 'Us' }, { name: 'B', seats: 2, alliance: 'Us' }, { name: 'C', seats: 5 }] }));
    expect(alliancesSentence(level)).toBe("Alliance: Us (A and B) 5 seats, exactly half, with the presiding officer's casting vote.");
  });

  it('are left out of the picture, and only the picture, when the lines are switched off', () => {
    const off = { ...full, outlines: false };
    expect(draw(full).bands).toHaveLength(2);
    expect(draw(off).bands).toHaveLength(0);
    expect(count(off).alliances).toHaveLength(2);
    expect(chamberDescription(full, outcome)).toContain('A line round the outside marks each alliance: Left Bloc over National Labour and Civic Alliance; Centre-right pact over Liberal Union and Agrarian League.');
    expect(chamberDescription(off, count(off))).not.toContain('A line round');
    expect(description(off, count(off))).toContain('Alliances: Left Bloc');
  });
});

describe('the chamber, with all of it drawn', () => {
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
  const cases: Election[] = [];
  for (const layout of LAYOUTS) {
    cases.push({ ...full, layout }, { ...full, layout, coalition: [2, 3] }, { ...senate(1), layout });
    for (const size of [1, 4, 7, 40, 435, 3000]) {
      cases.push(election({ size, system: 'direct', layout, chair: true, chairParty: 0, parties: [{ seats: Math.ceil(size / 2), nonVoting: 3, alliance: 'Us' }, { seats: Math.floor(size / 2), nonVoting: 40, alliance: 'Them' }] }));
    }
  }

  it('leaves every seat where it would be drawn, in the same order', () => {
    for (const e of cases) {
      const chamber = draw(e);
      const plain = drawChamber(e.layout, blocksOf(count(e)), e.coalition);
      expect(chamber.seats.map((s) => s.party)).toEqual(plain.seats.map((s) => s.party));
      expect(plain).toMatchObject({ extras: [], bands: [] });
    }
  });

  it('draws one chair, and a ring for every member without a vote, in the order their parties sit', () => {
    for (const layout of LAYOUTS) {
      const chamber = draw({ ...full, layout });
      expect(chamber.extras.filter((e) => e.kind === 'chair')).toMatchObject([{ party: 2 }]);
      expect(chamber.extras.filter((e) => e.kind === 'non-voting').map((e) => e.party)).toEqual([0, 0, 0, 2, 2, 4]);
      expect(draw({ ...senate(-1), layout }).extras).toMatchObject([{ kind: 'chair', party: -1 }]);
    }
    // In an arch they sit in a row beneath, left to right; on the cross benches, top to bottom.
    const rings = (layout: Election['layout']) => draw({ ...full, layout }).extras.filter((e) => e.kind === 'non-voting');
    for (const layout of ['hemicycle', 'horseshoe'] as const) {
      const row = rings(layout);
      expect(new Set(row.map((e) => e.y)).size).toBe(1);
      expect(row.map((e) => e.x)).toEqual([...row.map((e) => e.x)].sort((a, b) => a - b));
      expect(row[0]!.y).toBeGreaterThan(Math.max(...draw({ ...full, layout }).seats.map((s) => s.y)));
    }
    const cross = rings('westminster');
    expect(new Set(cross.map((e) => e.x)).size).toBe(1);
    expect(cross[0]!.x).toBeGreaterThan(Math.max(...draw({ ...full, layout: 'westminster' }).seats.map((s) => s.x)));
  });

  it('puts the chair where it faces the house', () => {
    const hemicycle = draw(full);
    const chair = hemicycle.extras.find((e) => e.kind === 'chair')!;
    expect(chair.x).toBe(500);
    // On the floor: inside the arch, below its label.
    expect(chair.y).toBeGreaterThan(hemicycle.floor!.y);
    expect(chair.y).toBeLessThan(Math.max(...hemicycle.seats.map((s) => s.y)) + hemicycle.radius);
    // With a chair on the floor, the label moves up to leave it room.
    expect(hemicycle.floor!.y).toBeLessThan(drawChamber('hemicycle', blocksOf(outcome)).floor!.y);
    const benches = draw({ ...full, layout: 'westminster' });
    const speaker = benches.extras.find((e) => e.kind === 'chair')!;
    expect(speaker.x).toBeLessThan(Math.min(...benches.seats.map((s) => s.x)));
    const ys = benches.seats.map((s) => s.y);
    expect(speaker.y).toBeCloseTo((Math.min(...ys) + Math.max(...ys)) / 2, 0);
  });

  it('never lets a chair or a ring touch a seat or each other, and keeps them on the canvas', () => {
    for (const e of cases) {
      const chamber = draw(e);
      const where = `${e.layout} ${e.size}`;
      const r = chamber.extraRadius;
      expect(r, where).toBeLessThanOrEqual(chamber.radius);
      expect(r, where).toBeGreaterThan(0);
      for (const extra of chamber.extras) {
        expect(extra.x - r, where).toBeGreaterThanOrEqual(0);
        expect(extra.x + r, where).toBeLessThanOrEqual(chamber.width);
        expect(extra.y - r, where).toBeGreaterThanOrEqual(0);
        expect(extra.y + r, where).toBeLessThanOrEqual(chamber.height);
        // A square's corner reaches further than a circle: allow for it.
        const reach = extra.kind === 'chair' ? r * Math.SQRT2 : r;
        for (const seat of chamber.seats) expect(apart(extra, seat), where).toBeGreaterThanOrEqual((reach + chamber.radius) * 0.999);
        for (const other of chamber.extras) if (other !== extra) expect(apart(extra, other), where).toBeGreaterThanOrEqual(2 * r * 0.999);
      }
    }
  });

  it('draws one line for each run of allied neighbours, over exactly their seats', () => {
    for (const layout of LAYOUTS) {
      const chamber = draw({ ...full, layout, coalition: [2, 3] });
      expect(chamber.bands.map((b) => [b.group, b.seats]).sort()).toEqual([[0, 55], [1, 55]]);
    }
    // Allies who do not sit together get a line each.
    const split = election({ ...teland, parties: teland.parties.map((p, i) => ({ ...p, alliance: i % 2 === 0 ? 'Evens' : 'Odds' })) });
    expect(draw(split).bands.map((b) => [b.group, b.seats])).toEqual([[0, 33], [1, 22], [0, 41], [1, 14], [0, 10]]);
    // A party without seats, an alliance without seats and vacant seats draw nothing.
    const none = election({ size: 10, system: 'direct', parties: [{ seats: 4 }, { seats: 0, alliance: 'Ghosts' }] });
    expect(draw(none).bands).toEqual([]);
    expect(draw(none).height).toBe(drawChamber('hemicycle', blocksOf(count(none))).height);
  });

  it('keeps every line and its label on the canvas, outside the seats', () => {
    for (const e of cases) {
      const chamber = draw(e);
      const where = `${e.layout} ${e.size}`;
      for (const band of chamber.bands) {
        expect(band.line, where).toMatch(/^M[\d. ]+(?:[LAH][\d. ]+)+$/);
        expect(band.line).not.toMatch(/NaN|Infinity|-/);
        const { x, y, angle, room } = band.label;
        for (const n of [x, y, angle, room]) expect(Number.isFinite(n), where).toBe(true);
        expect(room, where).toBeGreaterThanOrEqual(0);
        expect(x, where).toBeGreaterThanOrEqual(0);
        expect(x, where).toBeLessThanOrEqual(chamber.width);
        expect(y, where).toBeGreaterThanOrEqual(0);
        expect(y, where).toBeLessThanOrEqual(chamber.height);
        expect(Math.abs(angle), where).toBeLessThanOrEqual(90);
        for (const seat of chamber.seats) expect(apart({ x, y }, seat), where).toBeGreaterThan(chamber.radius);
      }
    }
  });

  it('turns a label to run along its line: level at the top of the arch, upright on the arms', () => {
    const whole = election({ size: 120, system: 'direct', parties: [{ seats: 120, alliance: 'Everyone' }] });
    expect(draw(whole).bands[0]!.label).toMatchObject({ x: 500, angle: 0 });
    const arms = draw({ ...full, layout: 'horseshoe' }).bands;
    expect(arms[0]!.label.angle).toBeLessThan(0);
    expect(arms[1]!.label.angle).toBeGreaterThan(0);
    for (const band of draw({ ...full, layout: 'westminster', coalition: [2, 3] }).bands) expect(band.label.angle).toBe(0);
  });

  it('labels a line with as much as fits beside it', () => {
    expect(bandLabel('Left Bloc', 55, 400)).toBe('Left Bloc 55');
    expect(bandLabel('Left Bloc', 55, 130)).toBe('Left Bloc');
    expect(bandLabel('Left Bloc', 55, 60)).toBe('');
    expect(bandLabel('Left Bloc', 1234, 400)).toBe('Left Bloc 1,234');
  });
});

describe('the picture', () => {
  const svg = chamberPicture(full, outcome, { theme: 'light' });

  it('draws the chair as a square and the members without a vote as rings, each with its words', () => {
    expect(svg).toContain('<title>Presiding officer: Liberal Union</title>');
    expect(svg).toContain('<title>National Labour: 3 non-voting members</title>');
    expect(svg).toContain('<title>Independents: 1 non-voting member</title>');
    expect(svg.match(/fill-rule="evenodd"/g)).toHaveLength(3 + 1); // three parties, and the key
    expect(svg.match(/<rect /g)).toHaveLength(1 + 1 + 1); // the background, the chair, and the key
    expect(svg.match(/<circle /g)).toHaveLength(120 + 5);
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('names the alliances beside their lines and in the key, in text every renderer draws', () => {
    expect(svg).toContain('>Left Bloc 55</text>');
    expect(svg).toMatch(/transform="rotate\(-?[\d.]+ [\d.]+ [\d.]+\)" text-anchor="middle" font-size="22"/);
    expect(svg).not.toContain('textPath');
    expect(svg).toContain('Presiding officer, breaks ties (Liberal Union)</text>');
    expect(svg).toContain('Non-voting <tspan font-weight="700">6</tspan>');
    expect(svg).toContain('Centre-right pact <tspan font-weight="700">55</tspan>');
    expect(svg).toContain('A line round the outside marks each alliance');
  });

  it('is the same picture as ever without any of it', () => {
    const plain = chamberPicture(teland, count(teland), { theme: 'light' });
    expect(plain).not.toMatch(/evenodd|Presiding|Non-voting|rotate\(/);
    expect(plain.match(/<rect /g)).toHaveLength(1);
  });

  it('keeps an alliance called anything from becoming markup', () => {
    const e = election({ size: 200, system: 'direct', parties: [{ name: 'A', seats: 200, alliance: '"&\'' }] });
    const drawn = chamberPicture(e, count(e));
    expect(drawn).toContain('&quot;&amp;&#39; 200</text>');
    expect(drawn).not.toContain('"&\'');
  });
});

describe('the result as text', () => {
  const link = 'https://seats.eurth.org/?d=1.abc';

  it('adds a column for members without a vote, and sentences for the rest, to the Markdown', () => {
    const text = markdown(full, outcome, link);
    expect(text).toContain('| Party | Vote share | Seats | Seat share | Without a vote | Difference |');
    expect(text).toContain('| National Labour | 26\\.4% | 33 | 27\\.5% | 3 |');
    expect(text).toContain('| Civic Alliance | 17\\.9% | 22 | 18\\.3% |  |');
    expect(text).toContain('Alliances: Left Bloc');
    expect(text).toContain('The presiding officer sits apart');
    expect(text).toContain('6 non\\-voting members');
    const rows = text.split('\n').filter((l) => l.startsWith('|'));
    expect(new Set(rows.map((r) => r.split('|').length)).size).toBe(1);
    expect(markdown(teland, count(teland), link)).not.toMatch(/Without a vote|Alliances?:|presiding/);
  });

  it('adds columns to the CSV and the wikitext, and fields to the JSON', () => {
    const lines = csv(full, outcome).trim().split('\n');
    expect(lines[0]).toBe('Party,Colour,Votes,Vote share %,Seats,Seat share %,Without a vote,Alliance');
    expect(lines[1]).toBe('National Labour,#806220,26.4,26.4,33,27.5,3,Left Bloc');
    expect(lines[6]).toBe('Pirate Party,#540012,2.8,2.8,0,0.0,0,');
    expect(csv(teland, count(teland)).split('\n')[0]).toBe('Party,Colour,Votes,Vote share %,Seats,Seat share %');

    const wiki = wikitext(full, outcome);
    expect(wiki).toContain('! Without a vote');
    const cells = wiki
      .split('\n|-')
      .slice(1)
      .map((row) => row.split('\n').filter((l) => l.startsWith('|') || l.startsWith('!')).reduce((n, l) => n + (l.includes('colspan="2"') ? 2 : 1), 0));
    cells[cells.length - 1]!--;
    expect(new Set(cells).size, JSON.stringify(cells)).toBe(1);

    const data = JSON.parse(json(full, outcome, link));
    expect(data).toMatchObject({
      nonVoting: 6,
      presidingOfficer: { breaksTies: true, party: 'Liberal Union' },
      alliances: [
        { name: 'Left Bloc', parties: ['National Labour', 'Civic Alliance'], seats: 55 },
        { name: 'Centre-right pact', parties: ['Liberal Union', 'Agrarian League'], seats: 55 },
      ],
    });
    expect(data.parties[0]).toMatchObject({ nonVoting: 3, alliance: 'Left Bloc' });
    expect(data.parties[5]).not.toHaveProperty('nonVoting');
    expect(JSON.parse(json(senate(-1), count(senate(-1)), link)).presidingOfficer).toEqual({ breaksTies: true, party: null });
    const plain = JSON.parse(json(teland, count(teland), link));
    for (const key of ['nonVoting', 'presidingOfficer', 'alliances']) expect(plain).not.toHaveProperty(key);
  });

  it("goes into the profile's section, and comes back from its link", () => {
    const section = toSeatsSection(full, outcome, { link: electionLink(full, 'https://seats.eurth.org/') });
    expect(section.parties!.find((p) => p.name === 'National Labour')).toMatchObject({ nonVoting: 3, alliance: 'Left Bloc' });
    expect(section.parties!.find((p) => p.name === 'Independents')).not.toHaveProperty('alliance');
    expect(fromSeatsSection(section)).toEqual(full);
    // Written by hand, without a link: the parties' own fields still come back.
    const { link: _link, ...byHand } = section;
    expect(fromSeatsSection(byHand)!.parties.find((p) => p.name === 'National Labour')).toMatchObject({ nonVoting: 3, alliance: 'Left Bloc' });
  });
});

describe('the presets', () => {
  it('include both chambers of the Czech parliament, and a Senate whose chair breaks ties', () => {
    expect(PRESETS.find((p) => p.id === 'cz')).toMatchObject({ country: 'Czechia', size: 200, threshold: 5 });
    expect(PRESETS.find((p) => p.id === 'cz-senate')).toMatchObject({ size: 81, system: 'direct' });
    expect(PRESETS.filter((p) => p.chair).map((p) => p.id)).toEqual(['us-senate']);
  });
});

describe('Mexican mode', () => {
  it('is set off by any word that begins with "mex"', () => {
    for (const name of ['Mexico', 'mexican senate', 'Congress of México', 'MEXIC', 'Mex', 'Tex-Mex Assembly', 'New Mexico Legislature']) expect(mexican(name), name).toBe(true);
    for (const name of ['', 'National Assembly of Teland', 'Amex Council', 'Essex', 'Me, X']) expect(mexican(name), name).toBe(false);
    expect(mexican('Senate', 'Election in Mexico 2026')).toBe(true);
    expect(mexican('Senate', 'Election 2026')).toBe(false);
    expect(mexican()).toBe(false);
  });
});
