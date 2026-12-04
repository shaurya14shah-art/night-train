# Night Train

You are the conductor of a night train crossing a fog-covered continent.

```
npm install
npm run dev        # http://localhost:5420
npm run build      # typecheck + production build
npm run audio      # re-synthesise every sound (python3 + numpy + ffmpeg)
npm run shots      # contact sheet into /shots (dev server must be running)
node tools/check.mjs   # behaviour check (dev server must be running)
```

Look at any moment: `?hour=5.6` pins the clock, `?weather=clear|rain|snow|fog` pins the sky, `?leg=1` makes every stretch of track take one minute, `?sight=aurora` brings one sighting past again and again, `?quest=right-bench` starts that quest at once, `?fog=off` shows the whole map for drawing new country.

## How it fits together
- `content/`: the world as JSON. `lines/*.json` are picked up automatically; `sky.json` is colour by hour; `weather.json` is spells and blends.
- `content/stations/*.json`: the stations of a line in album order. Buildings are lists of parts, stamps are text art (`tools/make_stamps.py --show` previews the starter set).
- `content/lines/*.json`: each line's scenery, weather and pace. A line with `opens` stays shut until that line's stub set is complete; a track with `opens` carries the same rule on the map. Scenery changes in a short tunnel when the nearest place belongs to another line.
- `content/map.json`: the continent, its stations and forks as `nodes`, joined by `tracks` with real minutes. A fork with two ways out raises the lever by itself.
- `content/sightings.json`: what may drift past: lines, weather, hours, rarity, and its art as text. `tools/make_sightings.py` regenerates the starter six and overwrites hand edits.
- `src/core/spotter.ts`: picks one every two to three minutes of open line, only while you are at the window.
- `content/passengers.json`: who may board, their look, persona (for live chat) and written dialogue tree. `content/chat.json`: the Ollama address and model.
- `src/core/passengers.ts`: boarding, getting off, and what people remember. `src/core/ollama.ts`: talks to Ollama straight from the page (no proxy, no key); if it isn't running or fails, the written lines carry on.
- `content/quests.json`: errands that resolve by routing: who, which stations in order, what they say and what you write down. `tools/make_quests.py` redraws only the sketch. `src/core/quests.ts` moves them along at each station call; gifts are kept in the save for the cabin (step 7).
- `content/market.json`: the baggage car. Wagon cards, charms, twists, stops, goods, prices and pay. Wagon effects are data, so new cards need no code; check the balance with `node tools/balance.mjs`.
- `src/core/smallhours.ts`: the card rules, pure and drawing-free: couplings on every dealt wagon (matching neighbours build a clean run), signals played from the hand, a manifest per stop, steam from miles over the target, a choice of route between stops (town, engine works, siding market, fog halt, express), and a boss at the last stop. You never stake anything; a run can end but not cost. `src/core/market.ts`: coins, the suitcase (repacked at every station), what is in use. `src/view/den.ts`: the hatch and the room.
- `src/fonts/`: pixel lettering on the art's own grid. `tools/lamplight.txt` is a hand-drawn face you can edit as text; `tools/make_fonts.py` rebuilds all of them. In CSS use only native sizes: Read 10, Small 8, Sign 14, Hand 12, or whole multiples.
- `src/core/world.ts`: that map as a graph: ways out, left and right, bends, what has been explored.
- `src/core/ride.ts`: the journey: legs, braking, a 45s dwell then self-departure, saved every few seconds.
- `src/art/`: pixel painters. Scenery is painted as an index map (shade, lit windows, where snow settles) and coloured at runtime, so one painting serves every hour and weather. New scenery kinds are added to `generators` in `scenery.ts`.
- `src/view/`: `landscape` (outside) → `glass` (drops, frost, breath) → `cabin` (carriage and instruments). `stubs` is the stub, hand stamp and album; `sightings` is what drifts past and `journal` the sketchbook; `compartment` is the call board, ticket punch and conversation; `lever` the fork; `map` the chart and its fog. `controls` lays native inputs over the painted ones.
- `src/core/`: clock, weather (a pure function of wall-clock time), train, save.
- `src/audio/`: Howler for beds and touches; wheel clacks are scheduled on its audio clock from the odometer.

Everything, lettering included, sits on one art-pixel grid scaled by a whole number. Panels use `snap()` for the same reason, and nothing is rotated except the cord, the moving paper and the punch.

## Build order
- [x] 1. Window view
- [x] 2. One line, 4 stations, arrivals, stub stamping
- [x] 3. Map with fog of war, junction lever
- [x] 4. Sightings and field journal
- [x] 5. Passengers, tickets, dialogue trees, live chat (Ollama, not the Claude API)
- [x] 6. A multi-stop quest
- [x] Extra: the baggage car (Small Hours card game, glims, Moth's black market) and pixel lettering throughout
- [x] 7. Cabin decor (gifts, prints, Moth furniture, radio; cabin tests not yet in tools/check.mjs)
- [x] 8. Second line unlocked by stubs: the Salt Coast, through Mossgate, with lighthouse and whale sightings
