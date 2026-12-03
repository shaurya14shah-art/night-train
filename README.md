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

Look at any moment: `?hour=5.6` pins the clock, `?weather=clear|rain|snow|fog` pins the sky, `?leg=1` makes every leg take one minute.

## How it fits together
- `content/`: the world as JSON. `lines/*.json` are picked up automatically; `sky.json` is colour by hour; `weather.json` is spells and blends.
- `content/stations/*.json`: stations in order along a line. Buildings are lists of parts, stamps are text art (`tools/make_stamps.py --show` previews the starter set).
- `src/core/ride.ts`: the journey: legs, braking, a 45s dwell then self-departure, saved every few seconds.
- `src/art/`: pixel painters. Scenery is painted as an index map (shade, lit windows, where snow settles) and coloured at runtime, so one painting serves every hour and weather. New scenery kinds are added to `generators` in `scenery.ts`.
- `src/view/`: `landscape` (outside) → `glass` (drops, frost, breath) → `cabin` (carriage and instruments). `stubs` is the stub, hand stamp and album. `controls` lays native inputs over the painted ones.
- `src/core/`: clock, weather (a pure function of wall-clock time), train, save.
- `src/audio/`: Howler for beds and touches; wheel clacks are scheduled on its audio clock from the odometer.

Everything is one art-pixel grid scaled by a whole number. Text is the only thing drawn finer.

## Build order
- [x] 1. Window view
- [x] 2. One line, 4 stations, arrivals, stub stamping
- [ ] 3. Map with fog of war, junction lever
- [ ] 4. Sightings and field journal
- [ ] 5. Passengers, tickets, dialogue trees, LLM chat
- [ ] 6. A multi-stop quest
- [ ] 7. Cabin decor
- [ ] 8. Second line unlocked by stubs
