# GOLFFELLAS trip app

Golf trips, live scoring and money games for the fellas. React, TypeScript, Tailwind, Supabase. Installs to the Home Screen and keeps scoring with no signal.

The top folder is the finished app, and GitHub Pages serves it as is. The code it is built from is in `source/`.

## Connect everyone's phones

Left for right before the trip on purpose. A free project goes to sleep when nobody uses it, so set it up a few days before you fly. Until then the app runs on one phone.

1. **Make a free project** at supabase.com. Any name, any strong database password.
2. **Load the database.** SQL Editor > New query > paste all of `supabase/schema.sql` > Run.
3. **Let people in without passwords.** Authentication > Sign In / Providers > turn on *Allow anonymous sign-ins*.
4. **Copy two values** from Project Settings > API Keys: the Project URL and the *publishable* key. Never the secret one.
5. **Paste them** into `config.js` (and `source/public/config.js`, so rebuilds keep them).
6. **Put it online.** GitHub repo > Settings > Pages > Deploy from a branch > `main`, folder `/ (root)`.
7. **Open the site**, tap *Start the Arizona trip*, pick your name and a PIN. More > Invite the fellas has the link and code.

Good to know
- A free project pauses after about a week with no use. Open it in the Supabase dashboard a day or two before the trip to be sure it is awake.
- Supabase allows 30 new sign-ins an hour from one Wi-Fi network. Have people join before the trip, not all at once in the Airbnb.
- On iPhone, the Home Screen app is separate from Safari. Join again there with the same name and PIN.
- Alerts work while the app is open or in the background. Waking a closed app would need a push server, which is not included.

## Course search (optional)

Get a key from golfcourseapi.com, then `supabase secrets set GOLF_COURSE_API_KEY=...` and `supabase functions deploy course-search`, and set `courseSearch: true` in `config.js`. Not tested against the live service.

## Working on it

    npm install
    npm run dev          # local copy
    npm test             # tests: real distances, GPS filtering, club picks, handicaps, ties, payouts, incomplete rounds, settlement, feed, badges, recaps, privacy rules on real Postgres
    npm run build        # run inside source/. Makes dist/; copy it over the top folder
    tests/e2e/run.sh     # two phones, one trip (needs Python Playwright and Chrome)
    npm run preview & python3 tests/e2e/solo.py   # a whole trip on one phone

- `src/engine/` all the math, no screens. Add a game by adding a module to `modules` in `competitions.ts`.
- `src/store/` saving on the phone, sending, conflicts. `actions.ts` is every change a person can make.
- `supabase/schema.sql` tables, who may do what, history, live updates.

## The characters

Copied byte for byte from Golffellas-WorldTour and Golffellas, nothing redrawn. No game ratings come along. When you add a golfer to World Tour, the app picks him up on its own the next time it opens online (the repo has to be public). To bake him in for offline use:

    node scripts/import-characters.mjs ../Golffellas-WorldTour ../Golffellas

The poster, podium, banners, badges and app icon come from the Arizona Swing pack: `python3 scripts/import-art.py <unzipped folder>`.

## GPS map

Open it from Home or the Scorecard. World Tour, Satellite and Course map views share one set of real coordinates (yards from WGS84, checked against Vincenty's formula to within a foot).

- `public/gps/*.json` are the four courses: OpenStreetMap shapes, USGS aerials (NAIP) and elevation (3DEP). `scripts/gps/` rebuilt them from the `trip-courses` branch of Golffellas-WorldTour. Desert Canyon's greens and bunkers were traced from the aerial because nobody had mapped them.
- Grass Clippings holes 10 to 17 have greens but no numbers. An organizer taps the right green once in GPS tools > Fix the map, and every phone gets it.
- `public/gps/lib/light.js` and `env.js` are World Tour's own lighting engine and scenery. Copy newer ones over when the game changes (keep the `gps/scene/` path in env.js).
- Phones only give GPS to https sites, and only while the screen is open. Sharing is off until a golfer turns it on, and locking the round erases it.
- Closest to the pin: Leaderboard > Closest to the pin > Pick holes sets the holes (any par) and prizes for that day. Mark works out the distance from a photo with a putter lying on the line (`src/engine/measure.ts`), or from putter lengths, steps, or a typed number. Everyone on the trip sees the photo. Shots within the measuring error show as too close to call.
- Sounds and pixel effects are in `src/ui/fx.ts`, using the World Tour set. Both can be turned off in More > This phone.
- The live ticker (`src/engine/ticker.ts`) is worked out on each phone from the synced scores, so every phone has the same facts. Lines vanish when a score is corrected. Hide it from its own sheet or More > This phone.
- The caddie shows one thing: how far, and which club. It uses standard distances (`USUAL` in `src/gps/clubs.ts`) until a golfer types his own in My bag or tracks shots.
- `python3 tests/e2e/gps.py` runs the whole screen with pretend and faked-real GPS.

## Feed and badges

`src/engine/story.ts` builds every line from scores, marks and payouts, so fixing a score fixes the feed. Same line on every phone. Add your own jokes to `TALK`. Trip details has the Trash talk switch.

Three-Putt King, Water Magnet and Cart Path Legend only count what gets tapped on the scorecard.

## How the money works

Shared expenses are hidden. Flip `EXPENSES` in `src/data/features.ts` to bring them back.

- $20 tournament, $20 closest to the pin, $10 hardest hole, per round by default. 12 players is $600 a round.
- Whole cents everywhere. Every split adds back to the pot exactly, and the database refuses final payouts that do not.
- Playing Handicap = (Index x Slope / 113 + Rating - Par) x allowance, rounded once at the end.
- Only finished cards are ranked in the final Handicap Tournament. Nobody finishes: everyone is refunded.
- Cash collected sits with one player (Trip details > Who holds the cash?), so the settle up plan has them pay winners first.
- The app only keeps the tally. It never moves money.

## Scorecards

Looked up December 30, 2026 on GolfPass, TheGrint and BlueGolf. Check them at the pro shop. Grass Clippings at night has its own yardages, but its stroke index is copied from the daytime card.

See CREDITS.txt. The four course photos came from the trip itinerary, so swap them before making a repo public.
