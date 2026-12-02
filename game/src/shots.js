// The screenshot scenes behind ?shot=start|play|end. Each one plays the real race
// forward from a fresh grid for a fixed time, steered by an autopilot that drives the
// player's car the way the AI drives the rivals, so the frame is what a real race looks
// like and the same seed always gives the same frame.
import { LAPS, STEP } from './config.js';
import { driveAI } from './car.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 38;
const END_LIMIT_SECONDS = 600;

/**
 * Drive the player's car with the same brain the rivals use, but with full skill, so
 * the play and end scenes show a car racing hard at the front of the pack.
 */
function autopilot(world) {
  const state = world.state;
  const input = driveAI(state.player, state.track, STEP, state.cars);
  return input;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best lap to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    // Title screen: the grid formed up on the start line, lights about to come on.
    world.startRace();
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, 0, 0, 0);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.startRace();
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const input = autopilot(world);
    const events = world.step(STEP, input.steer, input.throttle, input.brake);
    if (events & EVENT_FINISH) break;
    if (name === 'play' && state.player.lap >= 2) break;
  }
  if (name === 'end' && state.phase !== 'finished') {
    // The autopilot won on pace but the clock ran out: jump the standings to a finish
    // so the end scene still shows the results board.
    state.phase = 'finished';
    state.player.finished = true;
    state.player.finishTime = state.raceTime;
  }
  const over = state.phase === 'finished';
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.bestLap };
}
