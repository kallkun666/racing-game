// One racing car: position, heading, speed, and the arcade physics that make it feel
// like a car — acceleration, braking, steering that bites harder the faster you go, a
// drift when you throw it sideways, and a wall that pushes back. The same car object
// drives the player and the AI rivals; only the steering input differs.
import { CAR, TRACK_HALF_WIDTH, WALL_MARGIN } from './config.js';

export function createCar(track, index, color, name, skill) {
  const car = {
    index,
    color,
    name,
    skill, // 0..1: how fast the AI drives this car, and how tidy its line is.
    x: 0,
    y: 0,
    heading: 0,
    speed: 0,
    lateralVelocity: 0,
    offTrack: false,
    drifting: false,
    scrape: 0, // Seconds since the car last scraped the wall (drives the sparks).
    trackIndex: 0,
    trackDistance: 0,
    lateral: 0,
    lap: 1,
    lapStart: 0,
    nextCheckpoint: 0,
    readyToFinish: false,
    prevDistance: 0,
    finished: false,
    finishTime: 0,
    lastLapTime: 0,
    bestLapTime: 0,
  };

  function placeOnGrid(slot, totalSlots) {
    // Staggered two-wide grid behind the start line, player on pole.
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const start = track.pointAt(0, -46 - row * 52);
    const nx = Math.cos(start.heading + Math.PI / 2) * side * 34;
    const ny = Math.sin(start.heading + Math.PI / 2) * side * 34;
    car.x = start.x + nx;
    car.y = start.y + ny;
    car.heading = start.heading;
    car.trackIndex = start.index;
    car.trackDistance = 0;
    car.lateral = side * 34;
    car.speed = 0;
    car.lap = 1;
    car.lapStart = 0;
    car.nextCheckpoint = 0;
    car.readyToFinish = false;
    car.prevDistance = car.trackDistance;
    car.finished = false;
  }

  /**
   * One fixed step. `steer` is -1..1, `throttle` 0..1, `brake` 0..1. The car moves along
   * its heading with a sideways slide that the grip bleeds off — throw the wheel at speed
   * and the slide lingers, which is the drift.
   */
  function step(dt, steer, throttle, brake) {
    const forwardX = Math.cos(car.heading);
    const forwardY = Math.sin(car.heading);
    const rightX = -forwardY;
    const rightY = forwardX;

    // Longitudinal: engine, brakes, drag, and the gravel's heavy hand off the asphalt.
    let accel = throttle * CAR.accel - brake * CAR.brake;
    accel -= car.speed * CAR.drag * 0.28;
    if (car.speed < 0) accel += CAR.reverseAccel * 0.4;
    car.speed += accel * dt;
    if (throttle === 0 && brake === 0) car.speed -= car.speed * CAR.drag * dt;
    const limit = car.offTrack ? CAR.offTrackMax : CAR.maxSpeed;
    if (car.speed > limit) car.speed = Math.max(limit, car.speed - 400 * dt);
    if (car.speed < -CAR.maxReverse) car.speed = -CAR.maxReverse;
    if (Math.abs(car.speed) < 4 && throttle === 0) car.speed = 0;

    // Steering: sharper at speed, useless standing still; a slide dulls the turn-in.
    const steerAuthority = Math.min(1, Math.abs(car.speed) / 140);
    const grip = car.drifting ? CAR.driftGrip : CAR.grip;
    car.heading += steer * CAR.steer * steerAuthority * dt * (car.speed < 0 ? -1 : 1);
    car.lateralVelocity -= car.lateralVelocity * Math.min(1, grip * dt);
    car.lateralVelocity += steer * Math.abs(car.speed) * 0.55 * dt;

    // Move, then ask the track where we are.
    car.x += (forwardX * car.speed + rightX * car.lateralVelocity) * dt;
    car.y += (forwardY * car.speed + rightY * car.lateralVelocity) * dt;
    const near = track.nearest(car.x, car.y, car.trackIndex);
    car.trackIndex = near.index;
    car.trackDistance = near.distance;
    car.lateral = near.lateral;
    car.offTrack = Math.abs(near.lateral) > TRACK_HALF_WIDTH;
    car.drifting = Math.abs(car.lateralVelocity) > 90 && Math.abs(car.speed) > 220;

    // The wall: past the rock line the car is pushed back onto the road and scrubbed.
    // The push runs along the track's own normal, not the car's heading, so a car
    // sliding sideways still gets shoved straight back to the asphalt.
    const wallAt = TRACK_HALF_WIDTH + WALL_MARGIN;
    if (Math.abs(near.lateral) > wallAt) {
      const excess = Math.abs(near.lateral) - wallAt;
      const sign = near.lateral > 0 ? 1 : -1;
      const roadHeading = track.pointAt(near.index, 0).heading;
      const nx = -Math.sin(roadHeading);
      const ny = Math.cos(roadHeading);
      car.x -= nx * sign * excess;
      car.y -= ny * sign * excess;
      // Recompute after the push so the next frame starts from the road.
      const fixed = track.nearest(car.x, car.y, car.trackIndex);
      car.trackIndex = fixed.index;
      car.lateral = fixed.lateral;
      if (Math.abs(car.speed) > 120) {
        car.speed *= 0.55;
        car.scrape = 0.35;
      }
      car.lateralVelocity *= 0.3;
    }
    if (car.scrape > 0) car.scrape -= dt;
    return car;
  }

  return { car, placeOnGrid, step };
}

/**
 * The AI driver: aim at a point up the road, offset to this car's racing line, brake
 * for the corner ahead, and ease off when another car is right in front. Returns the
 * same steer/throttle/brake triple a player would give.
 */
export function driveAI(car, track, dt, cars) {
  const lookAhead = 90 + Math.abs(car.speed) * 0.55;
  const target = track.pointAt(car.trackIndex, lookAhead);
  // Each rival holds its own line across the road so they do not stack up.
  const lineOffset = (car.skill - 0.5) * 44;
  const tx = target.x + Math.cos(target.heading + Math.PI / 2) * lineOffset;
  const ty = target.y + Math.sin(target.heading + Math.PI / 2) * lineOffset;
  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantHeading = Math.atan2(dy, dx);
  let diff = wantHeading - car.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake when the road ahead bends hard: compare the heading now with the heading
  // a little further on.
  const ahead = track.pointAt(car.trackIndex, lookAhead + 150);
  let bend = ahead.heading - target.heading;
  while (bend > Math.PI) bend -= Math.PI * 2;
  while (bend < -Math.PI) bend += Math.PI * 2;
  const cornerSpeed = 560 - Math.min(1, Math.abs(bend) * 2.2) * 330;
  const topSpeed = CAR.maxSpeed * (0.82 + car.skill * 0.16);
  const targetSpeed = Math.min(topSpeed, cornerSpeed);

  // Do not rear-end the car ahead: lift when one is close and in front.
  let blocked = false;
  for (const other of cars) {
    if (other === car || other.finished) continue;
    const ox = other.x - car.x;
    const oy = other.y - car.y;
    const along = ox * Math.cos(car.heading) + oy * Math.sin(car.heading);
    const across = Math.abs(-ox * Math.sin(car.heading) + oy * Math.cos(car.heading));
    if (along > 0 && along < 64 && across < 26) {
      blocked = true;
      break;
    }
  }
  const throttle = blocked ? 0.25 : car.speed < targetSpeed ? 1 : 0.35;
  const brake = car.speed > targetSpeed + 30 ? 0.8 : 0;
  return { steer, throttle, brake };
}
