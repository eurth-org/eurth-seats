<script lang="ts">
  /*
   * The chamber on the page: the same geometry as the exported picture (seats/chamber.ts),
   * drawn in the theme's tokens, with the signature touch: seats fill in party by party, from
   * left to right. Only seats that changed hands fill in again, so typing a number doesn't
   * redraw the whole house. The stylesheet stills the animation for reduced motion.
   *
   * Colour is never the only key: the key under the chamber names every block, and the whole
   * picture has a written description. The presiding officer's chair is a square, members
   * without a vote are rings, and an alliance is a line round the outside of its seats.
   *
   * wave() is the easter egg: the chamber does a Mexican wave, from left to right.
   */
  import { calm } from '@eurth/style';
  import type { Chamber } from '../seats/chamber';
  import { formatNumber } from '../seats/format';
  import { BAND_FONT, bandLabel, ringPath } from '../seats/render';

  let {
    chamber,
    parties,
    total,
    majority,
    description,
    alliances = [],
  }: {
    chamber: Chamber;
    /** Name and colour by party index. */
    parties: { name: string; colour: string; seats: number }[];
    total: number;
    majority: number;
    /** What the picture shows, in words. */
    description: string;
    /** The alliances the chamber's bands refer to, by index. */
    alliances?: { name: string; seats: number }[];
  } = $props();

  let svg: SVGSVGElement | undefined = $state();

  const count = $derived(chamber.seats.length);
  // The whole fill takes under half a second, however large the chamber; very large ones just appear.
  const animated = $derived(count <= 1200);
  const outline = $derived(Math.min(2.5, Math.max(1, chamber.radius * 0.09)));
  const floor = $derived(chamber.floor && chamber.floor.width >= 150 ? chamber.floor : null);
  const drawn = $derived.by(() => {
    const seen = new Map<number, number>();
    for (const seat of chamber.seats) seen.set(seat.party, (seen.get(seat.party) ?? 0) + 1);
    return [...seen].map(([party, seats]) => ({ party, seats, name: parties[party]?.name ?? 'Vacant', colour: parties[party]?.colour ?? null }));
  });
  const extraRadius = $derived(chamber.extraRadius - outline / 2);
  const chair = $derived(chamber.extras.find((e) => e.kind === 'chair'));
  const guests = $derived(chamber.extras.filter((e) => e.kind === 'non-voting'));
  const banded = $derived([...new Set(chamber.bands.map((b) => b.group))].sort((a, b) => a - b).filter((i) => alliances[i]));

  /**
   * The Mexican wave: every seat rises and sits again, from the left of the chamber to the
   * right. Returns false, and moves nothing, when motion is switched off.
   */
  export function wave(): boolean {
    if (!svg || calm()) return false;
    const rise = Math.max(6, chamber.radius * 1.2);
    for (const seat of svg.querySelectorAll<SVGGraphicsElement>('.seat')) {
      const x = seat.getBBox().x;
      seat.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-rise}px)` }, { transform: 'translateY(0)' }], {
        duration: 420,
        delay: (x / chamber.width) * 1400,
        easing: 'ease-in-out',
      });
    }
    return true;
  }
</script>

<figure class="chamber">
  <!-- As wide as the picture is drawn: when its height is capped, the frame narrows with it. -->
  <div class="frame" style:--ratio={chamber.width / chamber.height}>
   <div class="plot">
    <svg bind:this={svg} viewBox="0 0 {chamber.width} {chamber.height}" role="img" aria-label={description}>
      {#each chamber.marks as mark}
        <line class="majority" x1={mark.x1} y1={mark.y1} x2={mark.x2} y2={mark.y2} />
      {/each}
      {#each chamber.seats as seat (`${chamber.layout}:${count}:${seat.order}:${seat.party}`)}
        <circle
          class={['seat', animated && 'fills']}
          cx={seat.x}
          cy={seat.y}
          r={chamber.radius - outline / 2}
          fill={parties[seat.party]?.colour ?? 'none'}
          stroke-width={outline}
          style:--d="{Math.round((seat.order / Math.max(1, count)) * 280)}ms"
        />
      {/each}
      {#each chamber.bands as band}
        {@const label = alliances[band.group] ? bandLabel(alliances[band.group]!.name, band.seats, band.label.room) : ''}
        <path class="band" d={band.line} />
        {#if label}
          <text class="band-label" x={band.label.x} y={band.label.y} transform="rotate({band.label.angle} {band.label.x} {band.label.y})" text-anchor="middle" font-size={BAND_FONT}>{label}</text>
        {/if}
      {/each}
      {#each chamber.extras as extra}
        {#if extra.kind === 'chair'}
          <rect
            class="seat"
            x={extra.x - extraRadius}
            y={extra.y - extraRadius}
            width={2 * extraRadius}
            height={2 * extraRadius}
            rx={extraRadius * 0.25}
            fill={parties[extra.party]?.colour ?? 'none'}
            stroke-width={outline}
          />
        {:else}
          <path class="seat" d={ringPath(extra.x, extra.y, extraRadius)} fill-rule="evenodd" fill={parties[extra.party]?.colour ?? 'none'} stroke-width={outline} />
        {/if}
      {/each}
    </svg>
    <!-- The size of the chamber, on its open floor. Real text, so it never shrinks with the picture. -->
    {#if floor}
      <p class="floor" aria-hidden="true" style:left="{(floor.x / chamber.width) * 100}%" style:top="{(floor.y / chamber.height) * 100}%">
        <strong>{formatNumber(total)}</strong>
        <span>{total === 1 ? 'seat' : 'seats'} · {formatNumber(majority)} for a majority</span>
      </p>
    {/if}
   </div>
    <!-- Under the picture when the floor has no room for it: always for Westminster and tiny arches, and whenever the picture is drawn small. -->
    <p class="eu-muted total" class:narrow={floor !== null}>{formatNumber(total)} {total === 1 ? 'seat' : 'seats'} · {formatNumber(majority)} for a majority</p>
  </div>
  <figcaption>
    <ul class="key">
      {#each drawn as block (block.party)}
        <li><span class="eu-swatch" class:empty={block.colour === null} style:--swatch={block.colour ?? 'transparent'}></span> {block.name} <strong>{formatNumber(block.seats)}</strong></li>
      {/each}
    </ul>
    <!-- What the other marks mean: the square, the rings, the lines. -->
    {#if chair || guests.length > 0 || banded.length > 0}
      <ul class="key">
        {#if chair}
          <li>
            <svg class="mark" viewBox="0 0 20 20" aria-hidden="true"><rect class="seat" x="2" y="2" width="16" height="16" rx="2" fill={parties[chair.party]?.colour ?? 'none'} stroke-width="1.5" /></svg>
            Presiding officer, breaks ties{parties[chair.party] ? ` (${parties[chair.party]!.name})` : ''}
          </li>
        {/if}
        {#if guests.length > 0}
          <li>
            <svg class="mark" viewBox="0 0 20 20" aria-hidden="true"><path class="ring" d={ringPath(10, 10, 9)} fill-rule="evenodd" /></svg>
            Non-voting <strong>{formatNumber(guests.length)}</strong>
          </li>
        {/if}
        {#each banded as group (group)}
          <li>
            <svg class="mark" viewBox="0 0 20 20" aria-hidden="true"><path class="band" d="M2 10h16" /></svg>
            {alliances[group]!.name} <strong>{formatNumber(alliances[group]!.seats)}</strong>
          </li>
        {/each}
      </ul>
    {/if}
  </figcaption>
</figure>

<style>
  .chamber {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
  }

  svg {
    display: block;
    width: 100%;
    height: auto;
  }

  /* The picture is never taller than --chamber-max (most of the screen, unless the page says
     otherwise): the frame is held to the width that goes with that height. */
  .frame {
    width: 100%;
    max-width: calc(var(--chamber-max, 70vh) * var(--ratio));
    margin-inline: auto;
    container-type: inline-size;
  }

  .plot {
    position: relative;
  }

  .total {
    margin: var(--space-2) 0 0;
    text-align: center;
  }

  /* The floor's label is real text and keeps its size, so on a small picture it would cover
     the seats and the chair: there, the same words go under the picture instead. */
  .total.narrow {
    display: none;
  }

  @container (max-width: 30rem) {
    .plot .floor {
      display: none;
    }

    .total.narrow {
      display: block;
    }
  }

  .band {
    fill: none;
    stroke: var(--ink);
    stroke-width: 4;
    stroke-linecap: round;
  }

  .band-label {
    fill: var(--ink);
  }

  /* The picture shrinks with the page and its lettering with it: once the labels along the
     lines would be too small to read, the key under the chamber says it alone. */
  @container (max-width: 34rem) {
    .band-label {
      display: none;
    }
  }

  .ring {
    fill: var(--ink-muted);
  }

  .mark {
    flex: none;
    width: var(--space-4);
    height: var(--space-4);
  }

  .seat {
    stroke: var(--line-strong);
  }

  .floor {
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: max-content;
    max-width: 44%;
    margin: 0;
    transform: translate(-50%, -50%);
    text-align: center;
    color: var(--ink-muted);
    font: var(--type-note);
  }

  .floor strong {
    color: var(--ink);
    font: var(--type-title-lg);
  }

  .seat.fills {
    transform-box: fill-box;
    transform-origin: center;
    animation: seat-in 160ms ease-out both;
    animation-delay: var(--d);
  }

  @keyframes seat-in {
    from {
      opacity: 0;
      transform: scale(0.2);
    }
  }

  .majority {
    stroke: var(--ink-muted);
    stroke-width: 3;
    stroke-dasharray: 8 6;
  }

  figcaption {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    text-align: center;
  }

  .key {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-2) var(--space-5);
    margin: 0;
    padding: 0;
    list-style: none;
    font: var(--type-label);
  }

  .key li {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  /* Round, as the seats are: the square is the presiding officer's. */
  .key .eu-swatch {
    border-radius: var(--radius-full);
  }

  .eu-swatch.empty {
    border-style: dashed;
  }
</style>
