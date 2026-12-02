# Ember Ridge GP

A top-down 2D circuit racer for make.fun's best racing game bounty. Three laps
around the Ember Ridge circuit — climbing S-bends, a hairpin, a long back straight
and a fast downhill kink — against three AI rivals (Mira Vale, Juno Park, Theo Ash).

## How to play

- **↑ / W** — accelerate
- **↓ / S** — brake / reverse
- **← → / A D** — steer
- **P / Esc** — pause, **R** — restart, **Space / click** — start / race again

Brake early for the hairpin, use the kerbs, and don't kiss the rock walls — off the
asphalt the gravel drags you down and the wall scrubs your speed. First across the
line after 3 laps wins.

## What you see

- Lap counter (LAP 1/3), live position (P1–P4), race clock, current and best lap
- A big speedometer (km/h), an off-track / drift warning, a minimap and a standings
  tower
- Countdown lights, a chequered start/finish line, skid marks, wall-scrape sparks,
  and a results board with everyone's finish time
- Synthesised WebAudio sound: engine hum that follows your speed, skid noise in a
  drift, countdown beeps and a finish fanfare — no audio files

## Running it

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no network requests: `game/` is plain static files. Screenshots are
taken from the game's own code with `?shot=start|play|end&seed=1`.

## Handing it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

## License

MIT — see `LICENSE`.
