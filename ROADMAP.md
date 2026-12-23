# musical-tourist — Roadmap

See [SPEC.md](SPEC.md) for what's being built. This file covers **order** and **why**.

## Prioritisation

There's a hard date: **the Season 1 opening spin is around Sunday 3 January 2027**, 12 days after this was written (22 Dec 2026). After that, the next date is **the first reveal, around Sunday 10 January**. So the order is set by what each Sunday actually needs:

| Milestone | Needed by | Why then |
|---|---|---|
| **M1: Opening spin** | Sun 3 Jan | Spin a country, everyone sees it, people can submit |
| **M2: First reveal** | Sun 10 Jan | Flip cards, rate, next spin |
| **M3: The map** | ~end of Jan | The payoff. It works once there's data to show |
| **M4: Stats & polish** | ~Feb | Only meaningful once there are several rounds |
| **M4.5: Layout & navigation** | before steps 25–28 | Those steps add UI to the postcards, the submit form and Profile, so they're built into the new layout once rather than twice |
| **M4.6: Less template, more passport** | — | A restyle, after a real passport |
| **Later** | — | Spotify auto-add, globe, themes, recap, reminders |

Principles:
- **The core rules and the security rules are built and tested first.** The UI can stay rough until M2. The wheel animation and the passport look are layered on top, never the other way round.
- **Each step ends in a working, committed state.**
- **Fallback if M1 slips:** run the opening spin with a plain "Spin" button (no animation). The wheel and its animation aren't needed until the *second* spin.

---

## M0: Foundations (≈1–2 sessions)

1. ✅ **Scaffold:**
   - Vite + React + TS, ESLint + Prettier, Vitest, path aliases.
   - `npm run dev`, `test` and `build` scripts.
2. ✅ **Firebase project:** (ID `musical-tourist`, Firestore in `africa-south1`)
   - Create `musical-tourist` (note the actual ID if it gets a suffix).
   - Enable Google sign-in, Firestore and Hosting.
   - Add `firebase.json`, `.firebaserc`, and a skeleton `firestore.rules`.
3. ✅ **Emulators:**
   - Auth and Firestore emulators.
   - `npm run dev` connects to the emulators when in dev mode.
   - A seed script that creates a group with 2 fake members.
4. ✅ **GitHub + CI:**
   - Public repo (`ravelandante/musical-tourist`), for the larger free GitHub Actions allowance.
   - A GitHub Action that lints, tests and builds, deploys to Hosting on `main`, and creates preview channels for pull requests.

**Done when:** a blank app is live at `musical-tourist.web.app` and CI is green.

## M1: Opening spin (by Sun 3 Jan)

5. ✅ **Country dataset:** (232 places)
   - Build a static `countries.json` from Natural Earth 1:50m admin-0: ISO code, name, flag emoji, continent, sub-region, label point, and a "tiny" flag for places that need a dot marker.
   - Curate the exclusion list.
   - Ship the TopoJSON for the map later.
   - *Tests:* the count, that every code is unique, and that every entry has a continent.
6. ✅ **Pure domain logic (`src/domain/`, fully unit-tested):**
   - `drawPool(allCountries, playedThisCycle, rejectedBySpinner)` and its refill when the pool is empty
   - `deadlineOptions(spunAt, tz)`: "this Sunday 16:00" and "the Sunday after", with the default being at least 3 days away
   - `canReroll(round, user, now, memberSeason)`
   - `nextSpinner(memberIds, currentSpinner)`
   - `submissionStatus(submittedAt, deadline, nextSpinAt)`, returning on time, late or missed
   - `seasonOf(spunAt, tz)`
7. ✅ **Auth & membership:**
   - Google sign-in.
   - A "not in this group" screen.
   - Invite link creation and redemption (one-time).
   - Profile with display name and colour.
   - *Rules + rules tests:* non-members can read nothing, and an invite can only be used once.
8. ✅ **Spin (plain button):**
   - The deadline picker.
   - A transaction that creates the round and updates `group.state`.
   - *Rules + tests:* only the right spinner can spin, the previous round must be fully flipped, and the country must be allowed.
9. ✅ **Re-roll:**
   - Re-roll is available to the spinner only, within 60 minutes, with up to 5 per season, and updates the spinner's rejected list.
   - *Rules + tests* for each of those limits.
10. ✅ **Submit:**
    - The form (fields from spec §3; title and artist typed by hand for now).
    - Edit until flipped.
    - The batch write of the submission and its status entry.
    - *Rules + tests:*
      - Others can't read an unflipped song.
      - Late status is calculated by the server.
      - No new submissions after the next spin.
11. ✅ **This Round page (rough):**
    - The country, the deadline in local time, who has submitted (on time or late), and your own submission.

**Done when:** both of you can sign in, one of you spins (and re-rolls if you want), and both of you submit, all in production. *Deploy and smoke-test on real phones before Sunday 3 Jan.*

## M2: First reveal (by Sun 10 Jan)

12. ✅ **Reveal mode:**
    - Face-down postcard cards that any member can flip.
    - The flip shows the embed and notes.
    - *Rules + tests* for the flip.
13. ✅ **Embeds:**
    - Spotify, YouTube, Bandcamp, Apple Music and SoundCloud players from the link.
    - Fallback to a plain link.
14. ✅ **Ratings:**
    - Four categories, you can't rate yourself, ratings stay hidden until everyone has rated, and ratings can be edited.
    - *Rules + tests* for the reveal flag.
    - Resolved open detail §9: ratings are revealed at the next spin if someone never rates.
15. ✅ **Next spin unlock and missed status:**
    - The next spin unlocks once every card is flipped.
    - Submissions close at the next spin, and anyone without one is marked missed.
    - A round with no songs unlocks at its deadline, so a fresh spin can't be skipped by accident.
    - Members who joined after the spin can't miss that round.
16. ✅ **Activity log:** each action writes an entry, shown on the round.
17. ✅ **The wheel:**
    - An animated SVG wheel (8 seconds) with slices coloured by continent and a magnified pointer label. Countries already played this cycle aren't on it.
    - The result is saved first, then the animation runs.
    - Rejected countries are greyed.
    - The animation works properly with `prefers-reduced-motion`.
18. ✅ **Archive:** past rounds, newest first.

**Done when:** the full loop of spin, submit, reveal, rate and spin again works in production.

## M3: The map (~end of Jan)

19. ✅ **The base map:**
    - `react-simple-maps` with the 1:50m TopoJSON.
    - Pan and zoom that work on mobile.
    - Dot markers for tiny places.
20. ✅ **Ratings view:**
    - Countries shaded by average rating, the current country outlined, and a counter.
21. ✅ **Country panel:** tap a country to see its songs, players, notes, ratings and spinner.
22. ✅ **Route view:**
    - Numbered dots at the label points and great-circle arcs.
    - **▶ Play route** animation.

## M4: Stats & polish (~Feb)

23. ✅ **Stats page:** coverage, the head-to-head leaderboard, reliability, discovery and top 5, with a season filter.
24. ✅ **Passport look:**
    - The full theme: paper textures, serif headings, and stamps for completed countries.
    - Dark mode.
    - An accessibility pass covering contrast, focus and screen reader labels.
25. **Playlist v1:**
    - The "Add to our playlist" button (the shared playlist URL lives in group config).
    - "Search on Spotify" links for YouTube-only songs.
    - **Play all.**
26. ✅ **Autofill:**
    - Title and artist pulled from the link, straight from YouTube, SoundCloud and Apple Music. Spotify gives only the title.
    - Bandcamp, short links and failed lookups are typed by hand. Nothing typed is overwritten; editing offers the new link's title and artist instead.
27. ✅ **Edit-after-flip:**
    - "Fix the link" on your own flipped postcard, in the current round or any past one, since links go dead. Nothing else can be changed.
    - The song is marked "Link edited" for good, keeps its on time or late status, and the fix is logged (without the link).
    - *Rules + tests* for each of those limits.
28. ✅ **Settings**, on Profile:
    - Any member can change the turn order. Whoever is next stays next.
    - Admins can edit the rating categories (1 to 8). Each round keeps the ones it was spun with, so a change starts from the next spin.
    - Both are logged. *Rules + tests* for each.

## Admin

Admins (`group.adminIds`, set in the Firebase console) get an Admin page for correcting the current round. Each control is its own rules change, with rules tests.

29. ✅ **Admin foundations:**
    - `adminIds` on the group, and `isAdmin()` in the rules. No app write can change it.
    - The Admin page, linked in the header for admins only, showing the current round's state.
    - *Rules tests:* nobody can edit `adminIds`, admins included.
30. ✅ **Set the next spinner:** an admin picks who spins next; the turn order carries on from them.
31. ✅ **Change the deadline:** to any future time; existing statuses are recalculated against it, and the change is logged.
32. ✅ **Force reveal:** flip every card in one go, and reveal the ratings before everyone has rated.
33. ✅ **Void the current spin:**
    - Deletes the round, its songs, ratings and log, and rolls `group.state` back: the same spinner, the country back in the pool.
    - Re-rolls used in it stay used.
    - The first spin of a new cycle can't be voided (its rollback would need the previous cycle's whole list).

## M4.5: Layout & navigation

A restructure, not a new look: the passport identity stays (cover band, paper, Fraunces, stamps, postcards). The aim is an uncluttered app where each page shows what matters now. It comes **before steps 25–28**, so their UI is built straight into the new pieces. Structural motion lands with each step and respects reduced motion; decorative polish and a globe map wait for a later pass.

34. ✅ **App shell:**
    - A slim passport-cover header with the name and your avatar (colour dot and initial), which opens Profile.
    - Four destinations: **Round · Map · Journal · Stats**. A bottom tab bar with icons on phones, tabs in the header on laptops.
    - Archive is renamed **Journal** (`/archive` redirects to `/journal`). The Admin link moves into Profile, for admins only.
    - Widths per page instead of one 36rem column: wide on Round and Map, two columns on Stats on laptops.
35. ✅ **Round ticket and action card (Home):**
    - A ticket-style round header: number, country and flag, spinner, deadline countdown, and an itinerary strip for the turn order (`● Fynn → ○ Alex`).
    - One action card for the current phase and your place in it (submit, waiting, flip, rate, spin or waiting for a spin). The re-roll offer sits inside it. It cross-fades between phases.
    - A finished round's ticket gets a "visited" stamp and the card switches to the spin.
    - "Last round" and the turn order list leave Home. The activity log becomes a collapsed round log at the foot of the page.
36. ✅ **Submit form:**
    - The link first, with the embed previewed as soon as it's valid. Then title and artist. Notes stay visible.
    - Tags, year and "how I found it" go under "Add details (optional)".
    - Once submitted, your song shows as a checked-in luggage tag: title, artist, embed, on time or late, and Edit.
37. ✅ **Postcards (reveal and rating together):**
    - Face-down postcards with the owner's colour and a "late" airmail sticker. "Tap again to flip" replaces the separate confirm.
    - A flipped postcard shows the embed, title, artist and notes.
    - Once every card is flipped, stars appear on each postcard you can rate, with a sticky "Save ratings · n of m" bar.
    - Once ratings are revealed, each postcard shows its scores, and the best song gets a "best find" stamp.
    - A 2–3 column grid on laptops for presenting.
38. ✅ **Journal:**
    - A grid of stamps by season, newest first.
    - A page per round at `/journal/:n`: the ticket, the postcards with scores, the on time / late / missed summary, and the round's log.
39. ✅ **Map:**
    - Full-bleed, with floating controls: the Ratings | Route toggle (and ▶ Play), a counter chip ("23 / 231 · 4 / 6 continents") and a Key chip that opens the legend.
    - The country panel as a bottom sheet on phones and a side drawer on laptops, linking to the Journal's round pages.
40. ✅ **Stats dashboard:**
    - A segmented "2027 | All time" filter and a hero row of headline figures.
    - One card per section: Top 5, Head to head, Coverage, Discovery, Reliability. No new stats.
41. ✅ **Profile:**
    - A passport ID card: name, colour and "member since", edited in place.
    - Settings rows: Invite someone, Turn order (with step 28), Admin (admins only), Sign out.
42. ✅ **Page transitions:** the View Transitions API between tabs and into round pages (a stamp grows into its round's ticket), with an instant fallback and none under reduced motion.
43. ✅ **Round tab snags:**
    - Postcards sit centred on laptops when a row isn't full.
    - The last round link leaves the foot of the page, the time left shows only on the ticket, and the action card loses its red left edge.
    - The re-roll moves from the action card to the ticket, under who spun it.
44. ✅ **Stepped submit form:**
    - Three steps in the action card: the link, then the song (player, title and artist, with Submit), then optional extras (notes, tags, year, how you found it).
    - A pasted link that's recognised moves on by itself. Back loses nothing, and an error on submit goes to its step.
    - A "1 · 2 · 3" marker, a gentle slide (none under reduced motion), and focus that follows the step.
    - Edit stays on one page.
45. ✅ **Flips wait for the deadline:**
    - Nobody can flip a card before the deadline, checked in the rules. An admin's "Flip all cards" still can.
    - Until then the postcards show whose song is in and when they open, and unlock without a reload.
    - If everyone submits early the action card stays on "You're checked in".
46. ✅ **The spin gets its own page:**
    - After the last flip the Round tab stays on the postcards: the next spinner is asked to rate (or for a late song) like everyone else.
    - Their "You're up next" card sits below the postcards, and moves up into the action card once they've rated.
    - `/spin` holds the deadline choice and the wheel, says if you haven't rated, and leads to the new round. Anyone who can't spin right now goes back to the Round tab.
47. ✅ **Warn before spinning past unrated songs:** right above the Spin button, `/spin` names who is still to rate (you, and anyone else who sent a song), since the app can't rate a round once the next is spun. It never blocks the spin.
48. ✅ **The map becomes a globe:**
    - Drawn with `d3-geo`'s orthographic projection in SVG, replacing the flat map. Colours, dots, labels and dark mode carry over.
    - Drag to spin (north stays up); pinch, scroll or + and − to zoom. It opens on the current round's country, and Reset faces Africa and Europe.
    - Places on the far side are hidden but still reachable by keyboard.
    - It turns to a place when it's tapped or focused, and follows ▶ Play route. Under reduced motion it jumps instead.
49. ✅ **A steady tab bar on phones:**
    - The content scrolls in its own area above the tab bar, so the browser's toolbar stays put and the bar doesn't jump.
    - The map and short pages don't scroll at all.
    - New pages open at the top; Back, Forward and reload return to where you were.
    - Follow-up: no safe-area padding under the tabs, as Firefox for Android reports it too large and left a gap.
50. ✅ **Momentum on the globe:** it glides on after a flick and slows to a stop. A touch stops it, and there's none under reduced motion.

## M4.6: Less template, more passport

The cream, burgundy, soft serif and rounded cards looked like any generated site. This restyles them after a real passport. Layout, navigation, the globe and the wheel's colours stay as they are.

51. ✅ **Passport type:**
    - OCR-B, the typeface of a passport's machine-readable lines, everywhere, in place of Fraunces and the system font. Hosted in the repo as "Tourist Mono" (see `src/fonts/README.md`).
    - One weight: size, capitals and spacing carry the hierarchy.
52. ✅ **Paper and ink:** pale green-blue security paper with a fine guilloche pattern, near-black ink and a navy cover, with red kept for stamps and errors. Dark mode to match.
53. ✅ **Printed, not carded:** square corners, no shadows, thin ruled lines, form-style boxes and flat buttons. Only real objects (postcards, the luggage tag, stamps) keep some depth.
54. ✅ **Document details:**
    - Numbered field labels on the round ticket and the profile card (removed in step 55).
    - A machine-readable strip along the foot of each, from real data and skipped by screen readers.
    - The sign-in page becomes the passport's cover.
55. ✅ **Less text on This Round:**
    - "Submit your song" heads the action card, in place of "Find a song from…" and the line under it. A late song gets one note, not two.
    - No field numbers on the round ticket or the profile card.
    - No "1 · 2 · 3" marker on the song form. Screen readers still hear "Step 1 of 3".
56. ✅ **Less text on the map:** no counter (Stats has it), no "Tap a country" hint and no Reset button. This replaces those parts of steps 20, 39 and 48.
57. ✅ **Nothing said twice:**
    - One late note (the song form's), one note on when cards can be flipped (the action card's), one email on Profile (the ID card's) and one places total in Stats (the top row's).
    - No filler lines under "Waiting for … to spin", "You're up next" and "Rate … songs".

## Later (unscheduled)

- One-tap "add to Spotify playlist" (a Spotify login in the browser; check the Personal-tier rules again first)
- A 3D globe version of the wheel (`react-globe.gl`, reusing the same draw)
- A visual polish pass after M4.5 (ticket stamping, route lines on the ticket, paper details)
- Themed weeks
- A year-end recap ("Wrapped")
- Reminders (Blaze plan + Cloud Functions)
- A custom domain

## Risks to watch

| Risk | Mitigation |
|---|---|
| The M1 deadline is tight over the holidays | Plain spin button fallback; the wheel waits until M2 |
| Firestore rules get complex (`getAfter`, map key checks) | Rules tests from step 7 onward, written alongside each feature |
| The 1:50m TopoJSON is heavy on mobile | Simplify with `mapshaper`, and lazy-load the map route |
| A song lookup stops working or blocks browser requests | It gives up after 3 seconds and leaves title and artist to be typed by hand |
| Natural Earth naming and continents are odd (for example, disputed areas) | A curated override table in the dataset build script |
