/**
 * The chamber as a standalone SVG picture: a title, the seats, the majority line and a key
 * that names every party, so colour is never the only way to tell them apart.
 *
 * The picture carries its own colours, because it leaves the site: it is downloaded, pasted
 * into wikis and turned into PNG and WebP. The site passes in the theme's token values; the
 * defaults here are the light theme's.
 */
import type { Chamber, Extra } from './chamber';
import { formatNumber, seatWords } from './format';

export interface RenderParty {
  name: string;
  colour: string;
  seats: number;
}

export interface RenderOptions {
  /** Parties by index, as the chamber's seats refer to them. Those without seats are left out of the key. */
  parties: readonly RenderParty[];
  /** Seats in the chamber, and how many are a majority. */
  total: number;
  majority: number;
  /** The alliances the chamber's bands refer to, by index: a name each, for the labels and the key. */
  alliances?: readonly { name: string; seats: number }[];
  /** The first line above the chamber, for example the chamber's name. */
  title?: string;
  /** The second line, for example "Election 2026 · D'Hondt, 5% threshold". */
  subtitle?: string;
  /** The text alternative: what the picture shows, in words. */
  description?: string;
  /** Text colour. */
  ink?: string;
  /** Colour of secondary text, seat outlines and the majority line. */
  muted?: string;
  /** Background colour, or null for none. */
  paper?: string | null;
  /** Draw the key of parties under the chamber. On by default. */
  key?: boolean;
  /** A fixed size to fit the picture into, for sharing sizes such as 1200 by 630. Without it the picture takes its natural size. */
  frame?: { width: number; height: number };
  /** Prefix for the ids inside the SVG, when several are on one page. */
  id?: string;
}

const FONT = 'system-ui, Arial, sans-serif';

export const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const hex = (value: string | undefined | null, fallback: string): string => (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback);
const num = (n: number): string => String(Math.round(n * 100) / 100);

/** A rough width for a run of text in the system font: good enough to wrap a key. */
const textWidth = (text: string, size: number, bold = false): number => [...text].length * size * (bold ? 0.6 : 0.55);

/** Cuts a line that would not fit, ending on an ellipsis. */
const fit = (text: string, size: number, width: number, bold = false): string => {
  const max = Math.max(4, Math.floor(width / (size * (bold ? 0.6 : 0.55))));
  const letters = [...text];
  return letters.length <= max ? text : `${letters.slice(0, max - 1).join('').trimEnd()}…`;
};

/** A ring: the mark of a member without a vote. A path with a hole, so whatever is behind shows through. */
export function ringPath(x: number, y: number, radius: number): string {
  const circle = (r: number): string => `M${num(x - r)} ${num(y)}a${num(r)} ${num(r)} 0 1 0 ${num(2 * r)} 0a${num(r)} ${num(r)} 0 1 0 ${num(-2 * r)} 0z`;
  return circle(radius) + circle(radius * 0.5);
}

/** The label that fits beside a band with this much room: the name and its seats, the name alone, or nothing. */
export function bandLabel(name: string, seats: number, room: number, size = BAND_FONT): string {
  const full = `${name} ${formatNumber(seats)}`;
  if (textWidth(full, size) <= room - 12) return full;
  return textWidth(name, size) <= room - 12 ? name : '';
}

/** Size of the labels along the alliances' lines. */
export const BAND_FONT = 22;

/** The chamber as SVG markup. */
export function renderSvg(chamber: Chamber, options: RenderOptions): string {
  const ink = hex(options.ink, '#222222');
  const muted = hex(options.muted, '#646464');
  const paper = options.paper === null ? null : hex(options.paper, '#ffffff');
  const id = (options.id ?? 'seats').replace(/[^A-Za-z0-9_-]/g, '') || 'seats';
  const width = chamber.width;
  const parts: string[] = [];
  let y = 0;

  // Title and subtitle.
  if (options.title) {
    y += 52;
    parts.push(`<text x="${width / 2}" y="${y}" text-anchor="middle" font-size="34" font-weight="700" fill="${ink}">${escapeXml(fit(options.title, 34, width - 40, true))}</text>`);
  }
  if (options.subtitle) {
    y += options.title ? 34 : 40;
    parts.push(`<text x="${width / 2}" y="${y}" text-anchor="middle" font-size="22" fill="${muted}">${escapeXml(fit(options.subtitle, 22, width - 40))}</text>`);
  }
  if (y > 0) y += 26;

  // The chamber.
  const stroke = num(Math.min(2.5, Math.max(1, chamber.radius * 0.09)));
  const drawing: string[] = [];
  for (const mark of chamber.marks) {
    drawing.push(`<line x1="${num(mark.x1)}" y1="${num(mark.y1)}" x2="${num(mark.x2)}" y2="${num(mark.y2)}" stroke="${muted}" stroke-width="3" stroke-dasharray="8 6"/>`);
  }
  const groups = new Map<number, string[]>();
  for (const seat of chamber.seats) {
    const list = groups.get(seat.party) ?? [];
    list.push(`<circle cx="${num(seat.x)}" cy="${num(seat.y)}" r="${num(chamber.radius - Number(stroke) / 2)}"/>`);
    groups.set(seat.party, list);
  }
  for (const [party, circles] of groups) {
    const info = options.parties[party];
    const label = info ? `${info.name}: ${seatWords(circles.length)}` : `Vacant: ${seatWords(circles.length)}`;
    const fill = info ? hex(info.colour, muted) : 'none';
    drawing.push(`<g fill="${fill}" stroke="${muted}" stroke-width="${stroke}"><title>${escapeXml(label)}</title>${circles.join('')}</g>`);
  }
  // The lines round the alliances, each with its name along it where there is room.
  chamber.bands.forEach((band) => {
    const alliance = options.alliances?.[band.group];
    drawing.push(`<path d="${band.line}" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`);
    const text = alliance ? bandLabel(alliance.name, band.seats, band.label.room) : '';
    const { x, y, angle } = band.label;
    if (text) drawing.push(`<text x="${num(x)}" y="${num(y)}"${angle ? ` transform="rotate(${num(angle)} ${num(x)} ${num(y)})"` : ''} text-anchor="middle" font-size="${BAND_FONT}" fill="${ink}">${escapeXml(text)}</text>`);
  });
  // The presiding officer's chair, a square, and the members without a vote, as rings.
  const er = chamber.extraRadius - Number(stroke) / 2;
  const extraGroups = new Map<string, Extra[]>();
  for (const extra of chamber.extras) {
    const key = `${extra.kind}:${extra.party}`;
    extraGroups.set(key, [...(extraGroups.get(key) ?? []), extra]);
  }
  for (const list of extraGroups.values()) {
    const { kind, party } = list[0]!;
    const info = options.parties[party];
    const fill = info ? hex(info.colour, muted) : 'none';
    if (kind === 'chair') {
      const label = `Presiding officer${info ? `: ${info.name}` : ''}`;
      const { x, y } = list[0]!;
      drawing.push(`<rect x="${num(x - er)}" y="${num(y - er)}" width="${num(2 * er)}" height="${num(2 * er)}" rx="${num(er * 0.25)}" fill="${fill}" stroke="${muted}" stroke-width="${stroke}"><title>${escapeXml(label)}</title></rect>`);
    } else {
      const label = `${info ? info.name : 'No party'}: ${formatNumber(list.length)} non-voting ${list.length === 1 ? 'member' : 'members'}`;
      drawing.push(`<path d="${list.map((e) => ringPath(e.x, e.y, er)).join('')}" fill-rule="evenodd" fill="${fill}" stroke="${muted}" stroke-width="${stroke}"><title>${escapeXml(label)}</title></path>`);
    }
  }
  if (chamber.floor && chamber.floor.width >= 150) {
    const big = Math.min(96, chamber.floor.width * 0.3);
    const small = Math.max(15, Math.min(22, chamber.floor.width * 0.075));
    drawing.push(`<text x="${num(chamber.floor.x)}" y="${num(chamber.floor.y)}" text-anchor="middle" font-size="${num(big)}" font-weight="700" fill="${ink}">${formatNumber(options.total)}</text>`);
    drawing.push(`<text x="${num(chamber.floor.x)}" y="${num(chamber.floor.y + small * 1.7)}" text-anchor="middle" font-size="${num(small)}" fill="${muted}">seats · ${formatNumber(options.majority)} for a majority</text>`);
  } else {
    // No room on the floor (Westminster, or a very small arch): say it under the chamber.
    drawing.push(`<text x="${width / 2}" y="${num(chamber.height + 26)}" text-anchor="middle" font-size="20" fill="${muted}">${seatWords(options.total)} · ${formatNumber(options.majority)} for a majority</text>`);
  }
  parts.push(`<g transform="translate(0 ${num(y)})">${drawing.join('')}</g>`);
  y += chamber.height + (chamber.floor && chamber.floor.width >= 150 ? 0 : 38);

  // The key: a dot, the name and the seats for every party in the chamber, in the order drawn;
  // then what the other marks mean: the chair, the rings, the lines.
  if (options.key !== false) {
    const size = 22;
    interface Entry {
      mark: 'disc' | 'ring' | 'square' | 'line';
      fill: string;
      name: string;
      /** The number after the name, or null for none. */
      count: number | null;
      width: number;
    }
    const entry = (mark: Entry['mark'], fill: string, text: string, count: number | null): Entry => {
      const name = fit(text, size, width * 0.6);
      return { mark, fill, name, count, width: 34 + textWidth(count === null ? name : `${name} ${formatNumber(count)}`, size) + 12 };
    };
    const entries = [...groups.keys()].map((party) => {
      const info = options.parties[party];
      return entry('disc', info ? hex(info.colour, muted) : 'none', info ? info.name : 'Vacant', groups.get(party)!.length);
    });
    const chair = chamber.extras.find((e) => e.kind === 'chair');
    if (chair) {
      const info = options.parties[chair.party];
      entries.push(entry('square', info ? hex(info.colour, muted) : 'none', `Presiding officer, breaks ties${info ? ` (${info.name})` : ''}`, null));
    }
    const guests = chamber.extras.filter((e) => e.kind === 'non-voting').length;
    if (guests > 0) entries.push(entry('ring', muted, 'Non-voting', guests));
    const shown = new Set(chamber.bands.map((b) => b.group));
    (options.alliances ?? []).forEach((alliance, i) => {
      if (shown.has(i)) entries.push(entry('line', ink, alliance.name, alliance.seats));
    });
    const gap = 28;
    const lines: Entry[][] = [];
    for (const item of entries) {
      const line = lines[lines.length - 1];
      const used = line ? line.reduce((sum, e) => sum + e.width + gap, 0) : Infinity;
      if (!line || used + item.width > width - 40) lines.push([item]);
      else line.push(item);
    }
    y += 30;
    for (const line of lines) {
      const used = line.reduce((sum, e) => sum + e.width, 0) + gap * (line.length - 1);
      let x = (width - used) / 2;
      for (const item of line) {
        const cx = x + 11;
        const cy = y - 7;
        const mark =
          item.mark === 'disc'
            ? `<circle cx="${num(cx)}" cy="${num(cy)}" r="10" fill="${item.fill}" stroke="${muted}" stroke-width="1.5"/>`
            : item.mark === 'square'
              ? `<rect x="${num(cx - 10)}" y="${num(cy - 10)}" width="20" height="20" rx="2.5" fill="${item.fill}" stroke="${muted}" stroke-width="1.5"/>`
              : item.mark === 'ring'
                ? `<path d="${ringPath(cx, cy, 10)}" fill-rule="evenodd" fill="${item.fill}"/>`
                : `<path d="M${num(cx - 11)} ${num(cy)}h22" stroke="${item.fill}" stroke-width="4" stroke-linecap="round"/>`;
        const count = item.count === null ? '' : ` <tspan font-weight="700">${formatNumber(item.count)}</tspan>`;
        parts.push(`${mark}<text x="${num(x + 34)}" y="${num(y)}" font-size="${size}" fill="${ink}">${escapeXml(item.name)}${count}</text>`);
        x += item.width + gap;
      }
      y += 36;
    }
    y -= 10;
  }
  const height = Math.ceil(y + 20);

  const label = options.title || 'Seats in the chamber';
  const frame = options.frame;
  const outer = frame ? { width: Math.round(frame.width), height: Math.round(frame.height) } : { width, height };
  let content = parts.join('');
  if (frame) {
    // Fit the natural picture into the frame, with a margin, in the middle.
    const margin = Math.min(outer.width, outer.height) * 0.06;
    const scale = Math.min((outer.width - 2 * margin) / width, (outer.height - 2 * margin) / height);
    const tx = (outer.width - width * scale) / 2;
    const ty = (outer.height - height * scale) / 2;
    content = `<g transform="translate(${num(tx)} ${num(ty)}) scale(${Math.round(scale * 10000) / 10000})">${content}</g>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${outer.width} ${outer.height}" width="${outer.width}" height="${outer.height}" role="img" aria-labelledby="${id}-title${options.description ? ` ${id}-desc` : ''}" font-family="${FONT}">` +
    `<title id="${id}-title">${escapeXml(label)}</title>` +
    (options.description ? `<desc id="${id}-desc">${escapeXml(options.description)}</desc>` : '') +
    (paper ? `<rect width="${outer.width}" height="${outer.height}" fill="${paper}"/>` : '') +
    content +
    `</svg>`
  );
}
