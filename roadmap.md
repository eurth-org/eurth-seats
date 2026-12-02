# Roadmap

Seats turns votes into seats and draws the chamber, at seats.eurth.org: one of Eurth's free worldbuilding tools, and door 2 of Eurth's advent calendar (11 December 2026, 00:00 in Brussels).

Three parts: what comes next, what each release added (newest first), and what's not planned.

## Pick up here

Seats is built and **live at seats.eurth.org since 15 November 2026** (0.3.1 since 28 November; 0.3.2 of 2 December is not on the site yet): Stijn asked for it to be put up ahead of its door, so it was deployed by hand (`npm run deploy`). Until the door opens on 11 December, CI checks and tests every push but does not deploy; **deploy by hand after a change**. From the door on, CI and the nightly run deploy by themselves.

Check (pages and components), build, 306 tests and axe (five pages, both themes) pass. The smoke test fails five checks on `@eurth/style` 1.15.1, all of them because of the bar Seats still pins by itself: that is the first item of "Next", so start there.

## Next

- **Move the bar that stays at the top into `@eurth/style`.** Seats keeps the line with its mark, name and "by Eurth" at the top of the screen by itself (`src/components/StickyBrand.astro`, in every page), which the handbook reserves for the shell. When `@eurth/style` does it for every tool, delete that file and its five uses, and point the chamber card and the guide's contents at the shell's own measure instead of `--seats-masthead`. Until then, check after each update of `@eurth/style` that the header still sticks once and the scroll line shows once. **Due now:** the shell has pinned the name's line itself since 1.12.0, and on 1.15.1 the stopgap gets in its way: `npm run smoke` fails five checks (the scroll line under the name's line, on a desktop and on a phone, and three on the blue bar coming back on the way up). With the stopgap out, one check is left: the chamber card's `top`, which should be `var(--eu-sticky-top, 0px)` plus its own space.
- **Ask Fjana, who suggested 0.3.0's features, whether they do the job**: non-voting members, the tie-breaking chair and alliances were built from a description, not from the diagrams they had in mind.
- **Try the remaining controls by hand:** the three downloads in each size, Copy picture, saving and loading a profile, dropping a profile on the window, and the whole page with a screen reader. Of 0.3.0, the new fields were tried through links and the wave by its keys on 28 November; typing an alliance and ticking the two new pills by hand were not. Tried on the live site on 15 November and working: the coalition builder and its shortcuts, the three layouts, pasting results, switching systems, the presets, reloading from the link, the share dialog's links and "Hung."; on 22 November, Random with its one warning and the Export card's four formats.
- **The launch workflow still runs on 10 December** and simply deploys again (Stijn decided on 15 November to keep the site public until then). Delete `.github/workflows/launch.yml` afterwards.
- **Propose the extra profile fields to `@eurth/profile`:** `threshold`, `systemId`, `bonus`, `majority`, and `votes` and `voteShare` on each party. Seats writes them already (unknown keys are kept); the schema should describe them.
- **Ask Governmint to write its electoral setting into the `government` section** (`electoralSystem`), so Seats need not read it out of Governmint's link, which only works for Governmint's link version 3.
- **A party that wins a district gets in below the threshold**, as in New Zealand: a switch for mixed-member systems.
- **Sweden's first divisor of 1.2**, and other first divisors for modified Sainte-Laguë.
- **Non-voting members and a presiding officer in the presets and the profile's schema:** a preset can set the chair apart (the United States Senate does) but cannot seat a chamber's delegates, because those belong to parties; `nonVoting` and `alliance` on a party should be proposed to `@eurth/profile` with the other fields.
- **Labels that follow the curve** of an alliance's line. They are straight text now, because the renderer wikis use (librsvg) leaves out text on a path.
- **A member with a restricted vote**, as the Brussels members of the Flemish Parliament have: neither a seat nor a ring.
- **Thresholds per coalition of parties** (Poland's 8%), and legal thresholds expressed in seats (the Netherlands' one full seat, exactly).
- **Compare two formulas side by side** on the same votes, as the guide does for Saltmarsh.
- **A second chamber** for bicameral legislatures, and the profile fields to carry it.
- **Seat change since the last election** (+3, −5) in the table and the wikitext.
- **A sound for the signature touch**, behind the footer's sound switch: a gavel when a majority forms.
- **Launch chores:** submit the sitemap in Search Console, add Seats to status.eurth.org and Eurth's Worldbuilding Tools docs, announce it on the forum and Discord when its door opens.

## 2 December 2026: 0.3.2

On `@eurth/style` 1.15.1, which gives every page an About window, opened by the About pill in the blue bar, the "?" button beside the name and the ? key.

- **About says what Seats does, in its own words:** two paragraphs (`about` in `eurth.config.mjs`), where the description written for search engines stood in.
- **The wave keeps quiet when single-key shortcuts are switched off** in About, for people who use speech input (WCAG 2.1.4): "ola" and "wave" are letters pressed on their own, so the handler asks `shortcutsOn()` first. Mexico in the chamber's name still sets it off.
- Seats has no keyboard shortcuts of its own, so About lists only the suite's two. The wave is not listed: it is an easter egg.

## 28 November 2026: 0.3.1

Three things Stijn asked for after trying 0.3.0.

- **The chamber stays in view on a wide screen.** Its card follows the reader down the settings, so a change shows as it is made. The results, the coalition builder, "Save & share" and "Export" moved under both columns, two abreast. The picture is held short enough for the whole card to be seen; on a screen too short even for that, the card scrolls by itself. On a phone the order is the chamber, the settings, then the rest.
- **"Seats by Eurth" stays at the top of the screen**, on every page, with the scroll line under it; the blue bar scrolls away as before. Jumps and the guide's contents stop clear of it. Done in Seats for now (see "Next").
- **Mexican mode** answers to any word that begins with "mex": Mexico, Mexican, México, Mex.
- A picture drawn small (on a phone, or on a short screen) has its size written under it, and the labels along the alliances' lines give way to the key.

## 28 November 2026: 0.3.0

Three things Fjana (Walneria) missed in every parliament-diagram tool, the evening after Seats went up, and two that Stijn promised in reply.

- **Members without a vote.** Tick "Members without a vote" under the parties and give each party its delegates, observers or spokespeople. They are drawn as rings, in a row under a hemicycle or a horseshoe and on the cross benches at the far end of a Westminster house, and are in no count: not the chamber's size, the shares or the majority.
- **A presiding officer who only breaks ties.** "Sits apart, and only breaks ties" draws the chair as a square (on the floor of a hemicycle, at the open end of a horseshoe, at the head of Westminster's aisle), outside the count, in its party's colour or in none. A party or coalition with exactly half the seats and the chair on its side carries the house: it is not called hung, the coalition builder says so, and the smallest majorities include it.
- **Alliances.** Tick "Its alliance" and name one for each party; parties with the same name are drawn with a line round the outside of their seats, labelled where there is room, and added up in the results, the description and every export. A switch by the chamber, "Lines round the alliances", turns the lines off and on. Each alliance is one click in the coalition builder. Allies who do not sit together get a line each.
- **Mexican mode**, an easter egg: type "ola" (or "wave") anywhere but in a field, or put Mexico in the chamber's name, and the chamber does the wave. With motion switched off, a toast says what was missed.
- **Presets:** both chambers of the Czech parliament, and the United States Senate with its tie-breaking chair. 24 in all.
- **In the link, the profile and the exports.** The link gains `k`, `a` and two places at the end of a party; older links read exactly as before, so its version is still 1. Markdown, wikitext and CSV gain a column, JSON three fields.
- **The guide** gains "Beside the seats", with two pictures; **the glossary** gains alliance, casting vote, non-voting member and presiding officer, three of them illustrated.
- On a narrow screen the size of the chamber is written under the picture, not on its floor, where it covered the seats.

## 22 November 2026: 0.2.0

Caught up with the handbook of `@eurth/style` 1.10.0.

- **The result leaves in two cards, as in Governmint.** "Save & share": Copy link, Share, Copy picture, Copy description, Copy Markdown, and the profile's Load and Save. "Export": the result as text, with Markdown first, then wikitext, CSV and JSON, each with a line saying what it is for, Copy text and Download.
- **Markdown:** the results as a table, who has the majority, the coalition, any notes and the link that brings the election back. Typed names can't turn into markup.
- **CSV and JSON** of the results; a name that starts like a formula stays text in a spreadsheet.
- **The chamber's own downloads** sit with the chamber, in a row that begins "Download as". A WebP that Safari hands back as PNG is named `.png`, and says so.
- **Settings in numbered cards:** the chamber, the system, the parties, each under a heading with an icon; the result side likewise: the chamber, results, coalition builder.
- **The suite's Random:** it warns once before replacing an election you have changed, and rolls straight away when you haven't. Start again warns the same way.
- **The guide, glossary and examples are illustrated**, with chambers drawn by the calculator's own code, each opening in the calculator: twelve in the guide, nine in the glossary. The guide gains a contents column, a section on the shape of the room, and a closing panel; the glossary is cards; the examples are tiles.
- **A line of its own in the footer's "With thanks".**
- **`svelte-check`** joins `npm run check`.
- Large parties in the example elections no longer wear the darkest colour, which read as empty seats at Night.

## 22 November 2026: 0.1.1

- **Seats has a mark of its own:** a red leather armchair with the Eurth yurt stamped in gold on its back, after the chair in Readability's old logo (Stijn's idea, and his choice of red leather). It stands in front of the name in the header, and it is the favicon, the home-screen icon and the mark on the sharing image. It is `src/assets/mark.svg`; the yurt on it is the suite's own, placed as it is.
- **On `@eurth/style` 1.10.0:** the blue bar with the pages as pills, the new footer, chosen options in eurth-blue. Nothing in Seats had to change for it.
- **`npm run smoke`:** the built site in real Chrome under its real headers, as the suite's CI now runs it.

## 15 November 2026: preview (0.1.0)

The first version.

- **Calculator:** parties with a name, a colour and votes as percentages or counts; D'Hondt, Sainte-Laguë, modified Sainte-Laguë, largest remainder with the Hare and the Droop quota; a national threshold and a majority bonus; mixed-member systems with district seats entered and list seats worked out, as a top-up (with overhang seats) or side by side; seats entered directly for first past the post and anything else. Exact whole-number arithmetic; dead heats settled by votes, then by list order, and reported.
- **Results table:** votes, seats, both shares and their difference, the Gallagher index, the method in one sentence, and a note for ties, vacancies, overhang and too many seats.
- **The chamber:** a hemicycle in the style of Wikipedia's parliament diagrams, a horseshoe and Westminster benches, with a majority line; parties sit in list order, left to right. Seats fill in party by party.
- **Coalition builder:** pick parties and read the total, the majority and the margin in words; the smallest majorities are offered as shortcuts.
- **Paste results** from a spreadsheet: tabs, commas or semicolons, thousands separators, percentages, and an optional seats column.
- **Presets:** the size, system and threshold of 21 real chambers, each with a note on how the real thing differs.
- **Random** elections, and **Start again**.
- **Take it with you:** the link holds the whole election (`?d=1.…`); SVG, PNG and WebP in six sizes, in the theme you are looking at; a wikitext table; Copy link, picture and description; the share dialog.
- **The nation profile:** Seats writes the `seats` section and leaves every other section as it was; it starts from Governmint's legislature name and electoral setting when a profile has no seats yet.
- **Guide:** how electoral systems work, with every formula worked through on one small election, thresholds, the majority bonus, mixed-member systems, coalition maths and sources. Its tables are drawn by the calculator's own code, and every worked example is a test.
- **Glossary** of 43 terms, and **four example elections**, one for each family of system.
- **Default party colours** that each sit on their own step of lightness, also for red-green and blue-yellow colour blindness; every block of seats is named beside the chamber.
- **Easter eggs:** "Hung." when a parliament becomes hung, and the suite's "Nice." when a party lands on exactly 69 seats.
- Built from the `@eurth/style` starter on version 1.0.1, with `@eurth/profile` 1.0.0: shared header, footer, theme switch, offline copy, install button, security headers and checks.

## Not planned

- **Constituency-by-constituency counts.** Seats works on national totals; district results are entered as seats won. A district simulator is a different tool.
- **Single transferable vote and other ranked counts.** They need ballots, not totals. The calculator takes their results as seats entered directly.
- **Saving in the browser.** An election lives in its link or in the profile file, as the handbook says.
- **Drawing lots for dead heats.** A result that changes when the page is reloaded can't live in a link; the tie-break is fixed and announced instead.
