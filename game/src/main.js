// Ember Ridge GP — boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown, play,
// paused and results.
//
// ?seed=N fixes the rivals and the grid. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COUNTDOWN, EVENT_FINISH, EVENT_GO, EVENT_LAP, EVENT_SCRAPE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world.track);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.startRace();
    screen = SCREEN_COUNTDOWN;
    announce('Lights out soon. Three laps of Ember Ridge.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.fanfare();
    if (world.state.bestLap > 0 && (best === 0 || world.state.bestLap < best)) {
      best = world.state.bestLap;
      saveBest(best);
    }
    announce(`Finished in position ${world.state.position}. Best lap ${world.state.bestLap.toFixed(3)} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) audio.unlock();
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    const events = world.step(STEP, input.steer(), input.throttle(), input.brake());
    if (events & EVENT_COUNTDOWN) audio.countBeep(false);
    if (events & EVENT_GO) {
      audio.countBeep(true);
      screen = SCREEN_PLAY;
      announce('Go! Lap 1 of 3.');
    }
    if (events & EVENT_LAP) audio.lapBeep();
    if (events & EVENT_SCRAPE) audio.scrape();
    if (events & EVENT_FINISH) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title screen idles over the grid: the world holds still, the camera rests
      // on the start line, and the panel carries the game.
    } else if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
      const player = world.state.player;
      audio.engine(player.speed, input.throttle(), screen === SCREEN_PLAY);
      audio.skid(player.drifting ? Math.min(0.12, Math.abs(player.lateralVelocity) / 2000) : 0);
    } else {
      accumulator = 0;
      audio.engine(0, 0, false);
      audio.skid(0);
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Ridge GP. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
