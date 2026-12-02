// The race itself: the countdown, the laps, the clock and the standings. No drawing and
// no browser in here — step() advances one fixed step and returns what happened as bit
// flags, so the caller can react (beeps, announcements) without the world knowing about
// screens or sound.
import { COUNTDOWN, LAPS, RIVALS, CAR_COLORS, DRIVER_NAMES } from './config.js';
import { buildTrack } from './track.js';
import { createCar, driveAI } from './car.js';

export const EVENT_COUNTDOWN = 1;
export const EVENT_GO = 2;
export const EVENT_LAP = 4;
export const EVENT_FINISH = 8;
export const EVENT_SCRAPE = 16;

/** Checkpoints around a lap: a lap only counts after the car has passed them all. */
const CHECKPOINTS = 8;

export function createWorld(random) {
  const track = buildTrack();
  const cars = [];
  for (let i = 0; i < RIVALS + 1; i += 1) {
    const skill = i === 0 ? 1 : 0.55 + random.next() * 0.35;
    const { car, placeOnGrid, step } = createCar(track, i, CAR_COLORS[i], DRIVER_NAMES[i], skill);
    cars.push({ car, placeOnGrid, step });
  }
  const player = cars[0].car;

  const state = {
    track,
    cars: cars.map((entry) => entry.car),
    player,
    phase: 'title', // title | countdown | racing | finished
    countdown: 0,
    countdownLight: 0,
    raceTime: 0,
    lapTime: 0,
    lapTimes: [],
    bestLap: 0,
    position: 1,
    positions: [1, 2, 3, 4],
    message: '',
    messageTimer: 0,
  };

  function reset() {
    for (let i = 0; i < cars.length; i += 1) cars[i].placeOnGrid(i, cars.length);
    state.phase = 'title';
    state.countdown = 0;
    state.countdownLight = 0;
    state.raceTime = 0;
    state.lapTime = 0;
    state.lapTimes = [];
    state.bestLap = 0;
    state.position = 1;
    state.positions = [1, 2, 3, 4];
    state.message = '';
    state.messageTimer = 0;
  }

  function startRace() {
    reset();
    state.phase = 'countdown';
    state.countdown = COUNTDOWN.lights + COUNTDOWN.hold;
    state.countdownLight = COUNTDOWN.lights;
  }

  /** Progress along the race: completed laps, then distance along the current lap. */
  function progress(car) {
    return (car.lap - 1) * track.length + car.trackDistance + (car.finished ? 1e9 : 0);
  }

  function updatePositions() {
    const order = [...state.cars].sort((a, b) => progress(b) - progress(a));
    for (let i = 0; i < order.length; i += 1) {
      state.positions[order[i].index] = i + 1;
    }
    state.position = state.positions[0];
  }

  /** Crossed the start line having passed every checkpoint: a lap is done. */
  function crossLine(car) {
    const lapTime = state.raceTime - car.lapStart;
    if (car === player) {
      state.lapTimes.push(lapTime);
      if (state.bestLap === 0 || lapTime < state.bestLap) state.bestLap = lapTime;
    }
    car.lastLapTime = lapTime;
    if (car.bestLapTime === 0 || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
    car.lap += 1;
    car.nextCheckpoint = 0;
    car.readyToFinish = false;
    car.lapStart = state.raceTime;
    if (car.lap > LAPS) {
      car.finished = true;
      car.finishTime = state.raceTime;
      return true;
    }
    return false;
  }

  /** Simple circle push-apart between cars so they cannot drive through each other. */
  function separateCars() {
    const list = state.cars;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = 30;
        if (dist > 0.01 && dist < min) {
          const push = (min - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          const swap = (a.speed + b.speed) / 2;
          a.speed = a.speed * 0.7 + swap * 0.3;
          b.speed = b.speed * 0.7 + swap * 0.3;
        }
      }
    }
  }

  /**
   * One fixed step. `steer` is -1..1, `throttle` and `brake` 0..1, from the player. The
   * rivals drive themselves. During the countdown every car holds still; once the lights
   * go out the race runs until the player finishes, then the rivals are left to come home.
   */
  function step(dt, steer, throttle, brake) {
    let events = 0;
    if (state.messageTimer > 0) {
      state.messageTimer -= dt;
      if (state.messageTimer <= 0) state.message = '';
    }
    if (state.phase === 'countdown') {
      const before = Math.ceil(state.countdown);
      state.countdown -= dt;
      // One light a second, starting at once: 1, 2, 3, then all out and GO.
      const elapsed = COUNTDOWN.lights + COUNTDOWN.hold - state.countdown;
      state.countdownLight = Math.max(0, Math.min(3, Math.floor(elapsed) + 1));
      if (Math.ceil(state.countdown) !== before && state.countdown > COUNTDOWN.hold) events |= EVENT_COUNTDOWN;
      if (state.countdown <= 0) {
        state.phase = 'racing';
        events |= EVENT_GO;
      }
      return events;
    }
    if (state.phase !== 'racing') return events;

    state.raceTime += dt;
    state.lapTime = state.raceTime - player.lapStart;

    // The player drives; the rivals follow their racing line.
    const held = player.finished;
    cars[0].step(dt, held ? 0 : steer, held ? 0 : throttle, held ? 0.4 : brake);
    for (let i = 1; i < cars.length; i += 1) {
      const rival = cars[i].car;
      if (rival.finished) {
        cars[i].step(dt, 0, 0, 0.4);
        continue;
      }
      const input = driveAI(rival, track, dt, state.cars);
      cars[i].step(dt, input.steer, input.throttle, input.brake);
    }
    separateCars();

    // Lap counting, from the wrap of the distance along the track: when the previous
    // distance sat near the end of the lap and the new one sits near the start, the car
    // crossed the line. A lap only counts after every checkpoint segment was visited in
    // order since the last crossing, so reversing over the line cannot fake a lap.
    for (const car of state.cars) {
      if (car.finished) continue;
      const prev = car.prevDistance ?? car.trackDistance;
      const segment = Math.floor((car.trackDistance / track.length) * CHECKPOINTS);
      if (segment === car.nextCheckpoint) {
        car.nextCheckpoint = (car.nextCheckpoint + 1) % CHECKPOINTS;
        if (car.nextCheckpoint === 0) car.readyToFinish = true;
      }
      const crossedForward = prev > track.length * 0.75 && car.trackDistance < track.length * 0.25;
      const crossedBackward = prev < track.length * 0.25 && car.trackDistance > track.length * 0.75;
      if (crossedBackward) {
        car.readyToFinish = false;
        car.nextCheckpoint = 0;
      } else if (crossedForward && car.readyToFinish) {
        car.readyToFinish = false;
        car.nextCheckpoint = 0;
        const finished = crossLine(car);
        if (car === player) {
          events |= EVENT_LAP;
          if (finished) {
            events |= EVENT_FINISH;
            state.phase = 'finished';
            state.message = `Finished P${state.position}!`;
            state.messageTimer = 6;
          } else {
            state.message = `Lap ${car.lap} of ${LAPS}`;
            state.messageTimer = 2.5;
          }
        }
      }
      car.prevDistance = car.trackDistance;
    }
    updatePositions();
    if (player.scrape > 0.3) events |= EVENT_SCRAPE;
    return events;
  }

  reset();
  return { state, track, reset, startRace, step };
}
