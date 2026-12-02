<script lang="ts">
  /*
   * The calculator: parties and votes in, seats, a chamber and a coalition out.
   *
   *   - The election lives in the link (?d=1.…): read safely on arrival, kept in step after.
   *   - Nothing is stored: "save" is the link, a picture, text to paste or the nation's profile file.
   *   - What is typed is kept as typed; everything counted, drawn or shared goes through
   *     cleanElection first, and the fields are tidied when focus leaves them.
   *   - Settings that belong together share a card, numbered in the order to take them; the
   *     result leaves in two cards, "Save & share" and "Export", as the handbook asks.
   *   - Only tokens and eu- classes: the only colours of its own are the parties', which are data.
   */
  import { faMarkdown, faWikipediaW } from '@fortawesome/free-brands-svg-icons';
  import {
    faArrowLeft,
    faArrowRight,
    faChair,
    faCheck,
    faFileCode,
    faFileCsv,
    faFileExport,
    faLandmark,
    faPaste,
    faPeopleGroup,
    faPlus,
    faRotateLeft,
    faScaleBalanced,
    faShareNodes,
    faTrashCan,
  } from '@fortawesome/free-solid-svg-icons';
  import { createProfile, getSection, setSection, type EurthProfile } from '@eurth/profile';
  import ProfileButtons from '@eurth/profile/ProfileButtons.svelte';
  import { PICTURE_SIZES, download, fileSlug, getPrefs, niceWatcher, pictureFilename, shortcutsOn, stateFromLocation, stateToLocation, svgToPicture, toast } from '@eurth/style';
  import ExportPanel, { type ExportFormat } from '@eurth/style/components/ExportPanel.svelte';
  import Icon from '@eurth/style/components/Icon.svelte';
  import Line from '@eurth/style/components/Line.svelte';
  import RandomButton from '@eurth/style/components/RandomButton.svelte';
  import ShareButtons from '@eurth/style/components/ShareButtons.svelte';
  import { lineDownloadOutline } from '@eurth/style/line';
  import { onMount } from 'svelte';
  import { PRESETS } from '../content/presets';
  import { blocksOf, drawChamber, extrasOf } from '../seats/chamber';
  import { chamberDescription, description, summaryLine, title } from '../seats/describe';
  import { csv, json, markdown } from '../seats/exports';
  import { mexican as mexicanMode } from '../seats/eggs';
  import { electionLink, fromCompact, LINK_VERSION, toCompact } from '../seats/link';
  import {
    cleanElection,
    defaultElection,
    FORMULAS,
    isFormula,
    LAYOUT_LABELS,
    LAYOUTS,
    MAX_NON_VOTING,
    MAX_PARTIES,
    MAX_SIZE,
    moveParty,
    newParty,
    removeParty,
    SYSTEM_LABELS,
    SYSTEMS,
    type Election,
  } from '../seats/model';
  import type { Pasted } from '../seats/paste';
  import { chamberPicture, type Theme } from '../seats/picture';
  import { fromGovernment, fromSeatsSection, startFromGovernment, toSeatsSection } from '../seats/profile';
  import { randomElection } from '../seats/random';
  import { count } from '../seats/results';
  import { wikitext } from '../seats/wikitext';
  import ChamberView from './ChamberView.svelte';
  import Coalition from './Coalition.svelte';
  import PasteDialog from './PasteDialog.svelte';
  import Results from './Results.svelte';

  // Passed in by the page: browser code never imports eurth.config.mjs (see the note there).
  let { siteName, siteUrl }: { siteName: string; siteUrl: string } = $props();

  let election = $state<Election>(defaultElection());
  let profile = $state<EurthProfile | null>(null);
  let nation = $state('');
  let ready = $state(false);
  let pasting = $state(false);
  let pictureSize = $state<(typeof PICTURE_SIZES)[number]['id']>('preview');
  let preset = $state('');
  let view: ReturnType<typeof ChamberView> | undefined = $state();
  // The fields for alliances and for members without a vote stay out of the way until asked for.
  let askAlliances = $state(false);
  let askGuests = $state(false);

  // What is typed may be half-finished: an empty box, a number too large. This is the election as counted.
  const clean = $derived(cleanElection(election));
  const outcome = $derived(count(clean));
  const chamber = $derived(drawChamber(clean.layout, blocksOf(outcome), clean.coalition, extrasOf(outcome, clean.outlines)));
  const words = $derived(description(clean, outcome));
  const heading = $derived(title(clean));
  // Before the page has loaded there is no address to read: the site's own, then.
  const link = $derived(electionLink(clean, ready ? location.href : `${siteUrl}/`));
  const formula = $derived(isFormula(clean.system));
  const typedSeats = $derived(clean.system === 'direct' || clean.system === 'mixed');
  const chosenPreset = $derived(PRESETS.find((p) => p.id === preset));
  const fileName = $derived(`${fileSlug(clean.chamber, 'chamber')}-seats`);
  const withAlliances = $derived(askAlliances || clean.parties.some((p) => p.alliance !== ''));
  const withGuests = $derived(askGuests || clean.parties.some((p) => p.nonVoting > 0));

  // Random and Start again only warn when there is something to lose: an election that is
  // still the example rolls straight away.
  const untouched = JSON.stringify(toCompact(defaultElection()));
  const changed = $derived(JSON.stringify(toCompact(clean)) !== untouched);

  // The result as text, for the Export card: Markdown first (the forum takes it), then
  // wikitext for the nation's article, CSV for a spreadsheet and JSON for other tools.
  const formats: ExportFormat[] = [
    { id: 'markdown', label: 'Markdown', icon: faMarkdown, extension: 'md', type: 'text/markdown', help: 'For a post on the Eurth forum or a wiki that takes Markdown: the results as a table, who has the majority, and the link.', make: () => markdown(clean, outcome, link) },
    { id: 'wikitext', label: 'Wikitext', icon: faWikipediaW, extension: 'wiki', type: 'text/plain', help: "For your nation's article on the Eurth wiki or any MediaWiki: a sortable table with each party's colour.", make: () => wikitext(clean, outcome) },
    { id: 'csv', label: 'CSV', icon: faFileCsv, extension: 'csv', type: 'text/csv', help: 'For a spreadsheet: one party per line, plain numbers.', make: () => csv(clean, outcome) },
    { id: 'json', label: 'JSON', icon: faFileCode, extension: 'json', type: 'application/json', help: 'For other tools: the settings, every party and the link, as data.', make: () => json(clean, outcome, link) },
  ];

  onMount(() => {
    // A link is someone else's input: decodeState never throws, and fromCompact cleans every value.
    const arrived = stateFromLocation();
    const linked = arrived ? fromCompact(arrived.value, arrived.version) : null;
    if (linked) election = linked;
    ready = true;

    // An easter egg: type "ola" (or "wave") anywhere but in a field, and the chamber does one.
    // Letters typed on their own are single-key shortcuts, so About's switch turns this off too
    // (WCAG 2.1.4). Being an egg, it is not in the list of keys there.
    let typed = '';
    const keys = (event: KeyboardEvent) => {
      if (!shortcutsOn()) return;
      if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLElement && event.target.matches('input, textarea, select, [contenteditable]')) return;
      typed = (typed + event.key.toLowerCase()).slice(-4);
      if (typed.endsWith('ola') || typed === 'wave') {
        typed = '';
        wave();
      }
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  });

  /** Mexican mode: the whole chamber does the wave, from left to right. */
  function wave() {
    toast(view?.wave() ? 'Mexican mode. There goes the wave.' : 'Mexican mode: the chamber would do the wave, but motion is switched off.');
  }

  // The same egg for those without a keyboard: a chamber or an election whose name has a word
  // that begins with "mex".
  const mexican = $derived(mexicanMode(clean.chamber, clean.election));
  let wasMexican = false;
  $effect(() => {
    const now = mexican;
    if (!ready) return;
    const before = wasMexican;
    wasMexican = now;
    if (before || !now) return;
    const timer = setTimeout(wave, 900);
    return () => clearTimeout(timer);
  });

  // The address bar follows the election, so the link can be copied from there too. Browsers
  // limit how often the address may change, so wait until the typing pauses.
  $effect(() => {
    const state = toCompact(clean);
    if (!ready) return;
    const timer = setTimeout(() => stateToLocation(state, { version: LINK_VERSION }), 250);
    return () => clearTimeout(timer);
  });

  // The suite's wink: "Nice." when a party settles on exactly 69 seats.
  const watchers = Array.from({ length: MAX_PARTIES }, () => niceWatcher());
  $effect(() => {
    outcome.parties.forEach((party, i) => watchers[i]?.(party.seats, () => document.querySelector(`[data-seats-of="${i}"]`)));
  });

  // This tool's own: a parliament that becomes hung earns a one-word verdict. Only when an edit
  // tips it over: an election that arrives whole (Random, a paste, a profile) has its own toast.
  let wasHung: boolean | null = null;
  $effect(() => {
    const hung = outcome.hung;
    if (!ready) return;
    const before = wasHung;
    wasHung = hung;
    if (before === null || before || !hung) return;
    const timer = setTimeout(() => toast('Hung.'), 700);
    return () => clearTimeout(timer);
  });

  /** Tidies what was typed once focus leaves a field: names trimmed, numbers clamped. */
  function tidy() {
    election = cleanElection(election);
  }

  /** A new election arrives whole (Random, a paste, a profile): it starts afresh, without a "Hung." */
  function replace(next: Election) {
    wasHung = null;
    askAlliances = false;
    askGuests = false;
    election = next;
  }

  /** Unticking "Alliances" or "Non-voting members" takes them out of the election, not just out of sight. */
  function setAlliances(on: boolean) {
    askAlliances = on;
    if (!on) for (const party of election.parties) party.alliance = '';
  }

  function setGuests(on: boolean) {
    askGuests = on;
    if (!on) for (const party of election.parties) party.nonVoting = 0;
  }

  function random() {
    replace(randomElection());
    toast('A fresh election. Nobody rigged it.');
  }

  function startAgain() {
    replace(defaultElection());
    preset = '';
    toast('Back to Teland.');
  }

  function addParty() {
    election.parties.push(newParty(clean));
  }

  function usePreset() {
    const chosen = chosenPreset;
    if (!chosen) return;
    election = cleanElection({
      ...clean,
      size: chosen.size,
      system: chosen.system,
      threshold: chosen.threshold,
      bonus: chosen.bonus ?? 0,
      mixedMode: chosen.mixedMode ?? clean.mixedMode,
      listFormula: chosen.listFormula ?? clean.listFormula,
      chair: chosen.chair === true,
    });
    toast(`${chosen.country}: ${chosen.size} seats. The parties are still yours.`);
  }

  function pasted(result: Pasted) {
    const system = result.hasSeats && isFormula(clean.system) ? 'direct' : clean.system;
    replace(
      cleanElection({
        ...clean,
        system,
        votesAs: result.votesAs,
        coalition: [],
        parties: result.parties.map((p, i) => ({ name: p.name, votes: p.votes, seats: p.seats ?? 0, colour: clean.parties[i]?.colour })),
      }),
    );
    toast(`${result.parties.length} ${result.parties.length === 1 ? 'party' : 'parties'} pasted${result.hasSeats && system === 'direct' ? ', seats and all' : ''}.`);
  }

  // The picture leaves the site in the colours the visitor is looking at.
  function theme(): Theme {
    const chosen = getPrefs().theme;
    return chosen === 'dark' || (chosen !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }

  function saveSvg() {
    download(chamberPicture(clean, outcome, { theme: theme() }), `${fileName}.svg`, 'image/svg+xml');
  }

  async function savePicture(type: 'image/png' | 'image/webp') {
    const size = PICTURE_SIZES.find((s) => s.id === pictureSize) ?? PICTURE_SIZES[0];
    const frame = { width: size.width, height: size.height };
    try {
      const picture = await svgToPicture(chamberPicture(clean, outcome, { theme: theme(), frame }), { ...frame, type, quality: 0.92 });
      // Named for what the browser made: Safari hands back a PNG when asked for WebP.
      const file = pictureFilename(`${fileName}-${size.id}`, picture, type);
      download(picture, file.filename);
      if (file.note) toast(file.note);
    } catch {
      toast("The picture couldn't be made. Try the SVG instead.");
    }
  }

  function loaded(next: EurthProfile) {
    profile = next;
    nation = next.meta.nation;
    const name = nation || 'Your nation';
    const own = fromSeatsSection(getSection(next, 'seats'));
    if (own) {
      replace(own);
      toast(`${name} is loaded, chamber and all.`);
      return;
    }
    // No seats yet: start from what Governmint wrote, and never change its section.
    const start = fromGovernment(getSection(next, 'government'));
    election = startFromGovernment(clean, start);
    toast(start ? `${name} is loaded. Its legislature starts from Governmint's settings.` : `${name} is loaded. It has no seats yet: this is where they start.`);
  }

  // What "Save profile" writes: this tool's own section, and every other section exactly as it was.
  // The link in the file is always the site's own address, wherever this copy is running.
  const saved = $derived.by(() => {
    const base = profile ?? (nation.trim() ? createProfile(nation.trim()) : null);
    if (!base) return null;
    const section = toSeatsSection(clean, outcome, { link: electionLink(clean, `${siteUrl}/`), previous: getSection(base, 'seats') });
    return setSection(base, 'seats', section as Parameters<typeof setSection<'seats'>>[2]);
  });

  const votesLabel = $derived(election.votesAs === 'percent' ? 'Votes, %' : 'Votes');
  const seatsLabel = $derived(clean.system === 'mixed' ? 'Districts' : 'Seats');
</script>

<div class="calculator">
  <form class="controls" onsubmit={(e) => e.preventDefault()}>
    <div class="eu-row">
      <RandomButton onrandom={random} guard={changed} what="election" tip="A made-up election, parties and all" />
      <button type="button" class={['eu-btn', changed && 'eu-btn--risky']} data-click="spin" data-tip={changed ? 'Replaces your election with the example' : undefined} onclick={startAgain}>
        <Icon icon={faRotateLeft} /> Start again
      </button>
      <button type="button" class="eu-btn" onclick={() => (pasting = true)}><Icon icon={faPaste} /> Paste results</button>
    </div>

    <section class="eu-card" aria-labelledby="chamber-title">
      <h2 class="eu-card-title" id="chamber-title"><span class="eu-step">1</span><Icon icon={faLandmark} /> The chamber</h2>
      <div class="fields">
        <label class="eu-field wide">
          <span class="eu-label">Name</span>
          <input class="eu-input" bind:value={election.chamber} onchange={tidy} maxlength="80" autocomplete="off" placeholder="National Assembly" />
        </label>
        <label class="eu-field wide">
          <span class="eu-label">Election</span>
          <input class="eu-input" bind:value={election.election} onchange={tidy} maxlength="80" autocomplete="off" placeholder="Election 2026" />
        </label>
        <label class="eu-field">
          <span class="eu-label">Seats</span>
          <input class="eu-input eu-input--data" type="number" inputmode="numeric" min="1" max={MAX_SIZE} step="1" bind:value={election.size} onchange={tidy} />
        </label>
        <label class="eu-field wide">
          <span class="eu-label">Start from a real chamber</span>
          <select class="eu-select" bind:value={preset} onchange={usePreset} aria-describedby="preset-help">
            <option value="">Choose one…</option>
            {#each PRESETS as p (p.id)}
              <option value={p.id}>{p.country}, {p.chamber} ({p.size})</option>
            {/each}
          </select>
          <span class="eu-help" id="preset-help">{chosenPreset ? chosenPreset.note : 'Sets the seats, the system and the threshold. Your parties stay.'}</span>
        </label>
        <label class="eu-field wide">
          <span class="eu-label">Presiding officer</span>
          <select class="eu-select" value={election.chair ? 'apart' : 'member'} onchange={(e) => (election.chair = e.currentTarget.value === 'apart')} aria-describedby="chair-help">
            <option value="member">One of the members</option>
            <option value="apart">Sits apart, and only breaks ties</option>
          </select>
          <span class="eu-help" id="chair-help">
            {#if clean.chair}
              Drawn as a square, apart from the seats and not counted in them. When the house splits exactly in half, their side wins.
            {:else}
              A Speaker who is a member like any other is counted in their party's seats.
            {/if}
          </span>
        </label>
        {#if clean.chair}
          <label class="eu-field wide">
            <span class="eu-label">The presiding officer's party</span>
            <select class="eu-select" bind:value={election.chairParty}>
              <option value={-1}>No party</option>
              {#each clean.parties as p, i (i)}
                <option value={i}>{p.name}</option>
              {/each}
            </select>
          </label>
        {/if}
      </div>
    </section>

    <section class="eu-card" aria-labelledby="system-title">
      <h2 class="eu-card-title" id="system-title"><span class="eu-step">2</span><Icon icon={faScaleBalanced} /> The system</h2>
      <div class="fields">
        <label class="eu-field wide">
          <span class="eu-label">How votes become seats</span>
          <select class="eu-select" bind:value={election.system} aria-describedby="system-help">
            {#each SYSTEMS as system (system)}
              <option value={system}>{SYSTEM_LABELS[system]}</option>
            {/each}
          </select>
          <span class="eu-help" id="system-help">
            {#if clean.system === 'direct'}
              For first past the post, or any system counted elsewhere: type the seats each party won.
            {:else if clean.system === 'mixed'}
              Type the district seats each party won; the list seats are worked out from the votes.
            {:else}
              The <a href="/guide/" data-same-tab>guide</a> works through each formula.
            {/if}
          </span>
        </label>
        {#if clean.system === 'mixed'}
          <fieldset class="options wide">
            <legend class="eu-label">List seats</legend>
            <div class="eu-row">
              <label class="eu-pill">
                <input type="radio" name="mixed-mode" value="compensatory" bind:group={election.mixedMode} />
                <span class="eu-check"><Icon icon={faCheck} /></span>
                Top up to a fair share
              </label>
              <label class="eu-pill">
                <input type="radio" name="mixed-mode" value="parallel" bind:group={election.mixedMode} />
                <span class="eu-check"><Icon icon={faCheck} /></span>
                Side by side
              </label>
            </div>
          </fieldset>
          <label class="eu-field wide">
            <span class="eu-label">Formula for the list seats</span>
            <select class="eu-select" bind:value={election.listFormula}>
              {#each FORMULAS as f (f)}
                <option value={f}>{SYSTEM_LABELS[f]}</option>
              {/each}
            </select>
          </label>
        {/if}
        {#if clean.system !== 'direct'}
          <label class="eu-field">
            <span class="eu-label">Threshold, %</span>
            <input class="eu-input eu-input--data" type="number" inputmode="decimal" min="0" max="50" step="0.25" bind:value={election.threshold} onchange={tidy} />
          </label>
        {/if}
        {#if formula}
          <label class="eu-field">
            <span class="eu-label">Bonus seats</span>
            <input class="eu-input eu-input--data" type="number" inputmode="numeric" min="0" max={clean.size} step="1" bind:value={election.bonus} onchange={tidy} aria-describedby="bonus-help" />
          </label>
          <p class="eu-help wide" id="bonus-help">Bonus seats go to the party with the most votes before the rest are shared out. 0 for none.</p>
        {/if}
      </div>
    </section>

    <section class="eu-card" aria-labelledby="parties-title">
      <h2 class="eu-card-title" id="parties-title"><span class="eu-step">3</span><Icon icon={faPeopleGroup} /> The parties <span class="eu-count">{election.parties.length}</span></h2>
      <p class="eu-help">In the order they sit, from left to right.</p>
      <fieldset class="options">
        <legend class="eu-label">Votes are</legend>
        <div class="eu-row">
          <label class="eu-pill">
            <input type="radio" name="votes-as" value="percent" bind:group={election.votesAs} onchange={tidy} />
            <span class="eu-check"><Icon icon={faCheck} /></span>
            Percentages
          </label>
          <label class="eu-pill">
            <input type="radio" name="votes-as" value="counts" bind:group={election.votesAs} onchange={tidy} />
            <span class="eu-check"><Icon icon={faCheck} /></span>
            Counts
          </label>
        </div>
      </fieldset>

      <fieldset class="options">
        <legend class="eu-label">Also note, for each party</legend>
        <div class="eu-row">
          <label class="eu-pill">
            <input type="checkbox" checked={withAlliances} onchange={(e) => setAlliances(e.currentTarget.checked)} />
            <span class="eu-check"><Icon icon={faCheck} /></span>
            Its alliance
          </label>
          <label class="eu-pill">
            <input type="checkbox" checked={withGuests} onchange={(e) => setGuests(e.currentTarget.checked)} />
            <span class="eu-check"><Icon icon={faCheck} /></span>
            Members without a vote
          </label>
        </div>
        {#if withAlliances}
          <p class="eu-help">Parties that give the same alliance are drawn with a line round them, and counted together.</p>
        {/if}
        {#if withGuests}
          <p class="eu-help">Delegates, observers and others who sit but cannot vote: drawn as rings beside the chamber, and left out of every count.</p>
        {/if}
      </fieldset>
      <datalist id="alliance-names">
        {#each outcome.alliances as alliance (alliance.name)}
          <option value={alliance.name}></option>
        {/each}
      </datalist>

      <ol class="list">
        {#each election.parties as party, i (i)}
          {@const name = clean.parties[i]?.name ?? `Party ${i + 1}`}
          <li class="party" class:with-seats={typedSeats} class:with-alliance={withAlliances} class:with-guests={withGuests}>
            <label class="colour">
              <span class="eu-visually-hidden">Colour of {name}</span>
              <input type="color" bind:value={party.colour} />
            </label>
            <label class="eu-field name">
              <span class="eu-label" class:eu-visually-hidden={i > 0}>Party</span>
              <input class="eu-input" bind:value={party.name} onchange={tidy} maxlength="60" autocomplete="off" aria-label="Name of party {i + 1}" />
            </label>
            <label class="eu-field votes">
              <span class="eu-label" class:eu-visually-hidden={i > 0}>{votesLabel}</span>
              <input
                class="eu-input eu-input--data"
                type="number"
                inputmode="decimal"
                min="0"
                step={election.votesAs === 'percent' ? '0.1' : '1'}
                bind:value={party.votes}
                onchange={tidy}
                aria-label="{votesLabel} for {name}"
              />
            </label>
            {#if typedSeats}
              <label class="eu-field seats">
                <span class="eu-label" class:eu-visually-hidden={i > 0}>{seatsLabel}</span>
                <input class="eu-input eu-input--data" type="number" inputmode="numeric" min="0" max={MAX_SIZE} step="1" bind:value={party.seats} onchange={tidy} aria-label="{seatsLabel} won by {name}" />
              </label>
            {/if}
            {#if withAlliances}
              <label class="eu-field alliance">
                <span class="eu-label" class:eu-visually-hidden={i > 0}>Alliance</span>
                <input class="eu-input" bind:value={party.alliance} onchange={tidy} maxlength="40" autocomplete="off" list="alliance-names" aria-label="Alliance of {name}" />
              </label>
            {/if}
            {#if withGuests}
              <label class="eu-field guests">
                <span class="eu-label" class:eu-visually-hidden={i > 0}>Without a vote</span>
                <input class="eu-input eu-input--data" type="number" inputmode="numeric" min="0" max={MAX_NON_VOTING} step="1" bind:value={party.nonVoting} onchange={tidy} aria-label="Members without a vote, {name}" />
              </label>
            {/if}
            <div class="tools">
              <button type="button" class="eu-btn eu-btn--quiet eu-btn--icon" aria-label="Move {name} left" disabled={i === 0} onclick={() => (election = moveParty(election, i, -1))}>
                <Icon icon={faArrowLeft} />
              </button>
              <button
                type="button"
                class="eu-btn eu-btn--quiet eu-btn--icon"
                aria-label="Move {name} right"
                disabled={i === election.parties.length - 1}
                onclick={() => (election = moveParty(election, i, 1))}
              >
                <Icon icon={faArrowRight} />
              </button>
              <button type="button" class="eu-btn eu-btn--quiet eu-btn--icon" aria-label="Remove {name}" onclick={() => (election = removeParty(election, i))}>
                <Icon icon={faTrashCan} />
              </button>
            </div>
          </li>
        {/each}
      </ol>
      <div class="eu-row">
        <button type="button" class="eu-btn" data-click="bounce" onclick={addParty} disabled={election.parties.length >= MAX_PARTIES}><Icon icon={faPlus} /> Add party</button>
      </div>
    </section>
  </form>

  <!-- The chamber stays in view beside the settings on a wide screen, so a change shows as it is made. -->
  <div class="result">
    <h2 id="result-title" class="eu-visually-hidden">The result</h2>

    <section class="eu-card picture" aria-labelledby="picture-title">
      <h3 class="eu-card-title" id="picture-title"><Icon icon={faChair} /> The chamber</h3>
      {#if heading}
        <p class="heading">
          <strong>{clean.chamber || clean.election}</strong>
          {#if clean.chamber && clean.election}<span class="eu-muted">{clean.election}</span>{/if}
        </p>
      {/if}

      <fieldset class="options">
        <legend class="eu-visually-hidden">Layout of the chamber</legend>
        <div class="eu-row">
          {#each LAYOUTS as layout (layout)}
            <label class="eu-pill">
              <input type="radio" name="layout" value={layout} bind:group={election.layout} />
              <span class="eu-check"><Icon icon={faCheck} /></span>
              {LAYOUT_LABELS[layout]}
            </label>
          {/each}
        </div>
      </fieldset>

      {#if outcome.alliances.length > 0}
        <div class="eu-row">
          <label class="eu-pill">
            <input type="checkbox" bind:checked={election.outlines} />
            <span class="eu-check"><Icon icon={faCheck} /></span>
            Lines round the alliances
          </label>
        </div>
      {/if}

      <ChamberView bind:this={view} {chamber} parties={outcome.parties} total={outcome.total} majority={outcome.majority} alliances={outcome.alliances} description={chamberDescription(clean, outcome)} />
      {#if clean.layout === 'westminster'}
        <p class="eu-help">Government benches above, opposition below. The parties picked in the coalition builder govern; with none picked, the largest party does.</p>
      {/if}

      <!-- The picture itself, to keep: beside the picture, in the colours on screen. -->
      <div class="eu-row downloads">
        <span class="eu-help">Download as</span>
        <button type="button" class="eu-btn" data-click="bounce" onclick={saveSvg}><Line icon={lineDownloadOutline} /> SVG</button>
        <button type="button" class="eu-btn" data-click="bounce" onclick={() => savePicture('image/png')}><Line icon={lineDownloadOutline} /> PNG</button>
        <button type="button" class="eu-btn" data-click="bounce" onclick={() => savePicture('image/webp')}><Line icon={lineDownloadOutline} /> WebP</button>
        <label class="eu-field size">
          <span class="eu-visually-hidden">Size of the PNG or WebP</span>
          <select class="eu-select" bind:value={pictureSize}>
            {#each PICTURE_SIZES as size (size.id)}
              <option value={size.id}>{size.name}, {size.width} × {size.height}</option>
            {/each}
          </select>
        </label>
      </div>
    </section>
  </div>

  <div class="more">
    <Results election={clean} {outcome} />
    <Coalition {outcome} bind:picks={election.coalition} />

    <!-- Two cards, as in Governmint: "Save & share" keeps the result or passes it on; "Export"
         hands it over as text, in the formats other places take. -->
    <section class="eu-card" aria-labelledby="share-title">
      <h3 class="eu-card-title" id="share-title"><Icon icon={faShareNodes} /> Save &amp; share</h3>
      <ShareButtons
        url={link}
        title={heading || `${siteName}: ${summaryLine(outcome)}`}
        text={`${heading ? `${heading}: ` : ''}${summaryLine(outcome)} Made with ${siteName}.`}
        description={() => words}
        markdown={() => markdown(clean, outcome, link)}
        picture={() => svgToPicture(chamberPicture(clean, outcome, { theme: theme(), frame: { width: 1200, height: 630 } }), { width: 1200, height: 630 })}
        heading={clean.chamber ? `Share the ${clean.chamber.replace(/^the /i, '')}` : 'Share this chamber'}
        said={{ link: 'Link copied: the whole election is in it.', description: 'Description copied, seat by seat.' }}
      >
        <ProfileButtons profile={saved} onload={loaded} onerror={(errors) => toast(errors[0]?.message ?? "That file isn't a nation profile. Pick one that ends in .eurth.json.")} />
      </ShareButtons>
      {#if profile}
        <p class="eu-label">Nation: {profile.meta.nation}</p>
      {:else}
        <label class="eu-field">
          <span class="eu-label">Nation, to save a new profile file</span>
          <input class="eu-input" bind:value={nation} maxlength="80" autocomplete="off" placeholder="Your nation" />
        </label>
      {/if}
      <p class="eu-help">
        The link holds the whole election, so it brings this chamber back exactly. The profile file carries your nation from one Eurth tool to the next; Seats
        writes only its own section. Nothing is kept in this browser.
      </p>
    </section>

    <section class="eu-card" aria-labelledby="export-title">
      <h3 class="eu-card-title" id="export-title"><Icon icon={faFileExport} /> Export</h3>
      <ExportPanel name={fileName} {formats} />
    </section>
  </div>
</div>

<PasteDialog bind:open={pasting} onpaste={pasted} />

<style>
  .calculator {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
    gap: var(--space-6);
    align-items: start;
  }

  .controls {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  p {
    margin: 0;
  }

  /* Fields two to a row, with the wide ones taking the whole row. */
  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
    min-width: 0;
  }

  .wide {
    grid-column: 1 / -1;
  }

  .options {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .options > legend {
    padding: 0;
    margin-bottom: var(--space-2);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* One party: its colour and name on one row, then its numbers and its tools. */
  .party {
    display: grid;
    grid-template-columns: var(--size-target) minmax(0, 1fr) minmax(0, 1fr) auto;
    gap: var(--space-2);
    align-items: end;
  }

  .party .name {
    grid-column: 2 / -1;
  }

  .party .votes {
    grid-column: 2 / span 2;
  }

  .party.with-seats .votes {
    grid-column: 2;
  }

  .party .seats {
    grid-column: 3;
  }

  .party .tools {
    grid-column: 4;
    grid-row: 2;
  }

  /* A third row, when asked for: the alliance, and the members without a vote. */
  .party .alliance {
    grid-column: 2 / -1;
    grid-row: 3;
  }

  .party .guests {
    grid-column: 2;
    grid-row: 3;
  }

  /* Both: the name gets the room, the number sits under the tools. */
  .party.with-guests .alliance {
    grid-column: 2 / 4;
  }

  .party.with-alliance .guests {
    grid-column: 4;
  }

  .colour input {
    display: block;
    width: var(--size-target);
    height: var(--size-target);
    padding: var(--space-1);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-md);
    background: var(--surface);
    cursor: pointer;
  }

  .tools {
    display: flex;
  }

  .result {
    align-self: stretch;
    min-width: 0;
  }

  /* The numbers behind the picture, and the ways to take it away: under both columns, two abreast. */
  .more {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
    align-items: start;
    min-width: 0;
  }

  /* On a wide screen the chamber follows the reader down the settings, under the shell's
     header: the name's line, and the blue bar while it shows (--eu-sticky-top, which the shell
     keeps true and glides; HANDBOOK.md, Shell). The card moves down with the bar. The picture
     is sized for the tallest the header gets (--tallest), so it is seen whole either way and
     doesn't change size as the bar comes and goes; on a screen too short even for that, the
     card scrolls by itself. */
  @media (min-width: 901px) {
    .picture {
      --stuck: calc(var(--eu-sticky-top, 0px) + var(--space-4));
      --tallest: calc(var(--eu-topbar-height, 0px) + var(--eu-name-height, 0px) + var(--space-4));
      --chamber-max: max(12rem, min(70vh, calc(100dvh - var(--tallest) - 27rem)));
      position: sticky;
      top: var(--stuck);
      max-height: calc(100dvh - var(--stuck) - var(--space-4));
      overflow-y: auto;
    }
  }

  .heading {
    display: flex;
    flex-direction: column;
    font: var(--type-title);
  }

  .heading span {
    font: var(--type-body);
  }

  .downloads {
    align-items: center;
  }

  .downloads .size {
    flex: 1 1 12rem;
  }

  @media (max-width: 900px) {
    .calculator {
      grid-template-columns: minmax(0, 1fr);
    }

    /* On a phone the chamber comes first: it is what the visitor came for. */
    .result {
      order: -1;
    }

    .more {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
