# musical-tourist — Spec

A small web app for a group of friends doing a weekly world-music challenge: each round, a wheel picks a country, everyone finds a song from that country they've never heard before, and the songs are revealed, presented and rated together. Every round fills in the map.

- **Name:** `musical-tourist` → `musical-tourist.web.app`
- **Season 1:** 2027 (opening spin around Sunday 3 January 2027)
- **Group time zone:** `Africa/Johannesburg` (SAST, UTC+2, no DST)

---

## 1. Core loop

1. **Spin.** The member whose turn it is spins the wheel. Before confirming, they choose the deadline: *this coming Sunday 16:00* or *the Sunday after*. The pre-selected option is the first Sunday 16:00 that is at least 3 days away.
2. **Re-roll (optional).** Within **1 hour** of the spin, **only the spinner** may re-roll. Each re-roll uses one of their **5 per season**. The rejected country is removed **from that spinner's future spins only**: it stays in the pool for other members, and if someone else lands on it, everyone, including the person who rejected it, plays it.
3. **Submit.** Every member finds a song from the country and submits it.
   - Submitted before the deadline → **on time**.
   - Submitted after the deadline but before the next spin → **late**.
   - Nothing submitted by the next spin → **missed**.
   - Changing the song (link, title or artist) after the deadline makes it **late**. Editing only the notes, tags, year or "how I found it" keeps the original status.
4. **Reveal.** This is manual and happens while presenting together. Each submission is a face-down card, and **any member can flip any card** once the deadline has passed, even if every song is in early. A late submission shows up as a new face-down card.
5. **Rate.** Once every card for the round is flipped, rating opens and the **next spin unlocks** for the next member in the turn order. If nobody has submitted, the next spin unlocks at the deadline instead.

Rounds are not calendar weeks. The group only moves on when someone spins, so a missed week pauses the group rather than skipping a country.

## 2. Rules

### Members
- Any number of members (two at launch). Nothing is hard-coded to two.
- **Turn order** is the join order, and any member can change it from Profile. Whoever is up next stays up next, and the new order carries on from them. The change is logged.
- All members have equal powers in the game itself.
- **Admins** (a list on the group, set by hand in the Firebase console and never from the app) can change the rating categories from Profile, and also get an **Admin** page for correcting the current round: set who spins next, change the deadline (to any time from the spin to four weeks ahead, not only a Sunday; songs already in are re-marked on time or late against it), flip every card (before the deadline too) and reveal ratings early, or void the spin.

### Country pool
- Every place drawn as its **own shape on the Natural Earth 1:50m admin-0 map** (about 230 places, after a small curated list of exclusions such as Antarctica and uninhabited specks).
- Tiny places get a clickable dot marker on the map.
- **No repeats** until the pool is used up. Once every country has been played, the pool refills with everything.
- The pool **carries across seasons**.
- The pool for a spin is: *all countries − countries already played (in the current refill cycle) − the spinner's rejected countries (this season)*.

### Seasons
- A season is a calendar year. A round belongs to the season in which it was **spun**.
- Re-rolls (5 each) and each person's rejected countries **reset each season**.

### Corrections
- **Spins cannot be undone** by members: re-rolls are the only way to change a country. An admin can void the current spin, which deletes the round and puts its country back in the pool (re-rolls used in it stay used). The spinner spins again, and the round before is current until then. The first spin of a new cycle (after the pool refilled) can't be voided.
- A card cannot be hidden again once it is flipped.
- Ratings can be edited at any time.
- A submission can be edited freely until its card is flipped. After that, **only the link** can be changed, by its owner and in any round, past ones included, and the submission gets an "edited" marker. Its on time or late status stays the same.
- Every action (spin, re-roll, submit, late submit, link fix, flip, rating) is written to the round's **activity log**.

## 3. Submissions

| Field | Required | Notes |
|---|---|---|
| Link | ✅ | Spotify, YouTube, Bandcamp, Apple Music, SoundCloud. Rendered as an embed. |
| Title | ✅ | Filled in from the link (oEmbed, or the iTunes lookup for Apple Music) where possible, and editable |
| Artist | ✅ | As above |
| Notes / talking points | – | Shown on the card during the reveal |
| Genre tags | – | Free text, with autocomplete from past tags |
| Release year | – | Used in stats |
| How I found it | – | Free text |

"Haven't heard it before" is on trust.

## 4. Ratings
- Four categories, 1–5 stars each (stored in config so they can be changed; each round keeps the categories it was spun with, so a change starts from the next spin). An admin can rename, add, remove and reorder them, from 1 to 8. A renamed category keeps its scores in the stats. The four to start with:
  1. **Vibe:** how much you enjoyed it
  2. **Discovery:** how obscure or surprising the find was
  3. **Sense of place:** how much it feels like that country
  4. **Replay:** would you listen again
- You rate **other members' songs only**, never your own.
- Ratings stay **hidden until everyone who submitted has rated**, and are then shown together. If someone never rates, they're shown at the next spin anyway.
- Saving rates every other song in every category. Members who didn't submit can rate too, but the reveal doesn't wait for them.
- Rating is optional and never blocks the next spin. Ratings can be edited at any time.
- A song's score is the average of its categories, averaged across the people who rated it.

## 5. Pages

### This Round (home)
- The country, the deadline (shown in local time, with the group time if different), and who has submitted (on time or late).
- The submit/edit form for your own song.
- Reveal mode: face-down cards that any member can flip after the deadline.
- Rating panel (opens once every card is flipped).
- Once every card is flipped the page stays on this round. The next spinner gets a "You're up next" card below the postcards, which moves to the top once they've rated.
- Activity log.

### Spin (`/spin`, the next spinner only)
- A page of its own, so the wheel never lands on top of the postcards. It has the deadline choice and the wheel, and leads to the new round. Anyone who can't spin right now is sent back to This Round.
- If you or anyone who submitted hasn't rated yet, a warning above the Spin button names them. It doesn't block the spin.
- **Wheel:** one wheel with a thin slice for each country in the spinner's pool, coloured by continent, with a magnified label next to the pointer. The result is drawn and saved **before** the animation starts, and the animation lands on it. Countries the spinner has rejected show as greyed slices. Countries already played this cycle aren't on the wheel at all. The spin takes 8 seconds (it can be skipped), and re-rolls land on the same wheel, over This Round.

### Map
- **Ratings view (default):** completed countries are shaded by average song rating. The current round's country is outlined or pulsing, and countries not yet played are neutral. A country played but not rated yet is hatched. A round where nobody submitted leaves its country unvisited: it isn't shaded and doesn't count towards the visited counter.
- **Route view:** a numbered dot on each completed country (placed at the Natural Earth label point, not the geographic centre), joined in round order by great-circle arcs, with a **▶ Play route** animation.
- Clicking a country opens a panel with every song for it: players, notes, ratings, and who spun it.
- Counter: "23 / 231 countries · 4 / 6 continents".

### Archive
- Rounds, newest first, each with the country, songs and scores.

### Stats (with a filter: this season / all time)
- **Coverage:** countries done out of the total, a progress bar per continent, and a breakdown by sub-region.
- **Head to head (leaderboard):** each member's average rating received (overall and per category), weekly wins, and best pick.
- **Reliability:** on-time, late and missed counts, plus re-rolls used (for example 2/5).
- **Discovery:** most common genre tags, songs by decade, oldest and newest finds.
- **Top 5 songs** of all time.

### Admin (admins only)
- The current round's state: country, spinner, deadline, cards flipped, ratings revealed, next spinner.
- The corrections listed under §2 Members, each with a confirmation, and each written to the activity log.

### Profile & settings
- Display name and colour for each member.
- Turn order, which any member can change.
- Rating categories, which admins can change.
- Invite links.

## 6. Playlist
- **v1:**
  - An "Add to our playlist" button on Spotify-linked songs opens the song and the shared Spotify playlist so it can be added by hand.
  - YouTube-only songs get a "search on Spotify" link in case the song becomes available there.
  - An in-app **Play all** button queues a round's embeds one after another.
- **Later:** a one-tap "add to playlist" button using a Spotify login in the browser, with no server (Premium required under Spotify's current Personal-tier rules).

## 7. Look & feel
- A **passport / travel-journal** look: pale green-blue security paper with a fine guilloche pattern, a navy cover, red kept for stamps and errors, a passport's own typeface (OCR-B) throughout, panels and form fields printed as flat, square ruled boxes, numbered fields and a machine-readable strip on the round ticket and profile card, a sign-in page that is the passport's cover, a passport **stamp** for each completed country, and **postcard**-style reveal cards.
- A dark mode.
- **Mobile-first**, while still working well on a laptop for presenting.

## 8. Tech

- **Frontend:** Vite + React + TypeScript, with `d3-geo` + `topojson-client` for the map, drawn as a globe in SVG.
- **Backend:** Firebase on the **Spark (free) plan**:
  - Hosting
  - Auth (Google sign-in only)
  - Firestore
  - **No Cloud Functions.** All rules are enforced by Firestore transactions and security rules.
- **Auth & membership:**
  - Only accounts on the group's members list can read or write anything. Anyone else sees "You're not in this group".
  - Joining is by a one-time invite link created by an existing member.
- **Testing:**
  - Vitest for the pure logic: pool, deadline, re-roll window, turn order, submission status.
  - `@firebase/rules-unit-testing` against the emulator for the security rules.
- **Dev:** Firebase Local Emulator Suite.
- **Repo / CI:**
  - Public GitHub repo (for the larger free GitHub Actions allowance). Nothing in it is secret: the Firebase web config is public by design.
  - A GitHub Action deploys on every push to `main`.
  - Pull requests get Hosting preview channels.

### 8.1 Draft data model (Firestore)

```
groups/{groupId}
  name, timezone: "Africa/Johannesburg"
  memberIds: string[]                 // also the turn order
  adminIds: string[]                  // set in the console only; the rules never let the app change it
  config: { rerollsPerSeason: 5, rerollWindowMins: 60, minDeadlineDays: 3,
            ratingCategories: [{id, label}] }
  state: { currentRoundId, nextSpinnerId, cycle: number,
           playedThisCycle: string[] } // ISO codes

groups/{g}/members/{uid}
  displayName, colour, joinedAt

groups/{g}/seasons/{year}/memberSeason/{uid}
  rerollsUsed: number, rejected: string[]

groups/{g}/invites/{token}            // one-time
  createdBy, createdAt, usedBy?

groups/{g}/rounds/{roundId}
  number, season, spinnerId, spunAt, deadline, country,
  rerolls: [{ country, at }],
  submissionStatus: { [uid]: { at, late } },   // public: who has submitted, never what
  flipped: { [uid]: true },
  ratedBy: { [uid]: true }, ratingsRevealed: boolean,
  ratingCategories: [{id, label}]              // the config's at the spin

groups/{g}/rounds/{r}/submissions/{uid}      // the song itself
  link, title, artist, notes, tags, year, foundHow, edited, flippedAt?

groups/{g}/rounds/{r}/ratings/{raterUid}
  scores: { [submissionUid]: { [categoryId]: 1..5 } }, categoriesSnapshot

groups/{g}/rounds/{r}/activity/{autoId}
  type, actorId, at, payload
```

**Hidden until reveal.** Firestore rules can only hide whole documents, not individual fields, so the song lives in its own `submissions/{uid}` document:
- It can be read by its **owner**, or by any member once `flippedAt` is set.
- Submitting writes the submission and its `submissionStatus` entry in **one batch**. The rules check the pairing using `getAfter`, and calculate `late` from `request.time` compared with `round.deadline`.
- Flipping a card is a member update that may only set `flippedAt` (checked with `affectedKeys().hasOnly`), and only after `round.deadline`. An admin flipping every card at once isn't held to the deadline.

**Ratings hidden until everyone has rated.** A rating document can only be read by others once `round.ratingsRevealed` is true. The rules only allow that flag to be set when `ratedBy` contains every member who submitted in that round. Once the round is no longer current (the next spin), ratings are readable regardless.

**Spin integrity.** Spinning is a transaction that creates the round and updates `group.state`. The rules check that:
- the spinner is `nextSpinnerId`;
- every card in the previous round has been flipped;
- the country is not in `playedThisCycle` or in the spinner's `rejected` list.

The random draw happens on the spinner's device and can't be verified by the server. That's accepted: you're friends.

**Re-roll.** The rules check that it's the spinner, that it's within `spunAt + 60 min`, and that `rerollsUsed < 5`. It swaps the round's country, adds the old country to the spinner's `rejected`, and removes it from `playedThisCycle`.

## 9. Open details (decide during build)
- The exact list of excluded Natural Earth features, and how continents and sub-regions are assigned (Natural Earth `CONTINENT` / `SUBREGION`, with fixes).
- ~~Whether oEmbed works from the browser.~~ Resolved: YouTube, Spotify and SoundCloud allow it, and Apple Music has the iTunes lookup. Spotify gives no artist, and Bandcamp and short links can't be looked up, so those are typed by hand.
- Tie-breaks for "weekly win".

## 10. Later / out of scope for v1
- A one-tap Spotify playlist button (§6)
- A 3D globe version of the wheel
- Themed weeks ("pre-1980 only", "no English lyrics")
- A year-end recap ("Wrapped"-style)
- Reminders and notifications (these need Cloud Functions and the Blaze plan)
- A custom domain
