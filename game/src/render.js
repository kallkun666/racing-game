// Drawing only: the world's state and the current screen in, pixels out. The camera
// follows the player car over a pre-rendered terrain of the whole ridge, so a frame is
// one blit of the ground, the asphalt, the cars and the HUD. Flat canvas shapes, system
// fonts, no images and no network.
import { CAR, LAPS, TRACK_HALF_WIDTH, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const CAMERA_ZOOM = 1.0;
const MINIMAP = { x: 16, y: 0, width: 220, height: 150 };

/** m:ss.mmm, or --:--.--- when there is no time yet. */
export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.45);
}

export function createRenderer(canvas, track) {
  const context = canvas.getContext('2d');
  const view = { width: 0, height: 0, ratio: 1 };
  const ground = document.createElement('canvas');
  ground.width = WORLD.width;
  ground.height = WORLD.height;
  paintGround(ground.getContext('2d'));

  const fonts = new Map();
  function font(size, weight = 600) {
    const key = `${weight}/${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', weight = 600) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    view.ratio = ratio;
    view.width = window.innerWidth;
    view.height = window.innerHeight;
    canvas.width = Math.round(view.width * ratio);
    canvas.height = Math.round(view.height * ratio);
    MINIMAP.y = view.height - MINIMAP.height - 16;
  }

  /** The ridge itself, painted once: grass, dirt patches, trees and rocks kept off the road. */
  function paintGround(g) {
    const gradient = g.createLinearGradient(0, 0, WORLD.width, WORLD.height);
    gradient.addColorStop(0, '#3d6b35');
    gradient.addColorStop(0.5, '#4a7a3c');
    gradient.addColorStop(1, '#356030');
    g.fillStyle = gradient;
    g.fillRect(0, 0, WORLD.width, WORLD.height);
    // Mown patches and dirt, placed by a fixed hash so the terrain never changes.
    for (let i = 0; i < 900; i += 1) {
      const x = hash(i, 1) * WORLD.width;
      const y = hash(i, 2) * WORLD.height;
      if (track.nearest(x, y, 0).along < (TRACK_HALF_WIDTH + 60) ** 2) continue;
      g.fillStyle = hash(i, 3) > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,220,0.05)';
      g.beginPath();
      g.arc(x, y, 12 + hash(i, 4) * 42, 0, Math.PI * 2);
      g.fill();
    }
    // Trees: a dark canopy over a trunk, ringing the circuit but never on it.
    for (let i = 0; i < 260; i += 1) {
      const x = hash(i, 5) * WORLD.width;
      const y = hash(i, 6) * WORLD.height;
      if (track.nearest(x, y, 0).along < (TRACK_HALF_WIDTH + 46) ** 2) continue;
      const r = 12 + hash(i, 7) * 12;
      g.fillStyle = '#5a3d24';
      g.fillRect(x - 2, y - 2, 4, 6);
      g.fillStyle = hash(i, 8) > 0.5 ? '#2c5a26' : '#3a7030';
      g.beginPath();
      g.arc(x, y - 6, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.beginPath();
      g.arc(x - r * 0.3, y - 6 - r * 0.3, r * 0.5, 0, Math.PI * 2);
      g.fill();
    }
    // Rocks at the wall line: the pale boulders the wall is built from.
    for (let i = 0; i < 160; i += 1) {
      const sample = track.samples[Math.floor(hash(i, 9) * track.total)];
      const heading = track.pointAt(Math.floor(hash(i, 9) * track.total), 0).heading;
      const side = hash(i, 10) > 0.5 ? 1 : -1;
      const offset = TRACK_HALF_WIDTH + 34 + hash(i, 11) * 60;
      const x = sample[0] + Math.cos(heading + Math.PI / 2) * side * offset;
      const y = sample[1] + Math.sin(heading + Math.PI / 2) * side * offset;
      g.fillStyle = '#8d8578';
      g.beginPath();
      g.arc(x, y, 5 + hash(i, 12) * 9, 0, Math.PI * 2);
      g.fill();
    }
    // The asphalt: a wide dark stroke along the centreline, pale edges, a dashed spine.
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = '#3a3a40';
    g.lineWidth = TRACK_HALF_WIDTH * 2 + 10;
    traceCentreline(g);
    g.stroke();
    g.strokeStyle = '#4c4c55';
    g.lineWidth = TRACK_HALF_WIDTH * 2;
    traceCentreline(g);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 3;
    g.setLineDash([26, 30]);
    traceCentreline(g);
    g.stroke();
    g.setLineDash([]);
    // Red-and-white kerbs on the outside of the two tightest bends.
    paintKerbs(g, 0.30, 0.38);
    paintKerbs(g, 0.62, 0.70);
    // The start/finish line: a chequered band across the road at sample 0.
    paintStartLine(g);
  }

  function hash(seed, salt) {
    const value = Math.sin(seed * 127.1 + salt * 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  function traceCentreline(g) {
    g.beginPath();
    const points = track.samples;
    g.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) g.lineTo(points[i][0], points[i][1]);
    g.closePath();
  }

  /** Kerb stripes along a stretch of the lap (fractions of the centreline). */
  function paintKerbs(g, from, to) {
    const start = Math.floor(track.total * from);
    const end = Math.floor(track.total * to);
    for (let i = start; i < end; i += 1) {
      const point = track.samples[i];
      const heading = track.pointAt(i, 0).heading;
      const nx = Math.cos(heading + Math.PI / 2);
      const ny = Math.sin(heading + Math.PI / 2);
      g.fillStyle = (Math.floor(i / 6) % 2 === 0) ? '#d23b2e' : '#f2f2f2';
      g.fillRect(point[0] + nx * TRACK_HALF_WIDTH - 5, point[1] + ny * TRACK_HALF_WIDTH - 5, 10, 10);
    }
  }

  function paintStartLine(g) {
    // A chequered band across the road at sample 0, drawn in the road's own frame so
    // the squares line up with the asphalt whatever the heading there.
    const start = track.start;
    g.save();
    g.translate(start.x, start.y);
    g.rotate(start.heading);
    const rows = 2;
    const cols = 12;
    const cell = (TRACK_HALF_WIDTH * 2) / cols;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        g.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f5f5';
        g.fillRect(-7 + row * 7, -TRACK_HALF_WIDTH + col * cell, 7, cell);
      }
    }
    g.restore();
  }

  function drawCar(car, isPlayer, highlight) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.heading);
    // Skid marks while drifting: two dark streaks behind the rear wheels.
    if (car.drifting) {
      context.strokeStyle = 'rgba(20,20,20,0.45)';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(-CAR.length / 2, -CAR.width / 2 + 3);
      context.lineTo(-CAR.length / 2 - 26, -CAR.width / 2 + 3 - car.lateralVelocity * 0.08);
      context.moveTo(-CAR.length / 2, CAR.width / 2 - 3);
      context.lineTo(-CAR.length / 2 - 26, CAR.width / 2 - 3 - car.lateralVelocity * 0.08);
      context.stroke();
    }
    // Wall scrape sparks.
    if (car.scrape > 0) {
      context.fillStyle = '#ffd23e';
      for (let i = 0; i < 6; i += 1) {
        const angle = hash(i, car.scrape * 100) * Math.PI * 2;
        context.beginPath();
        context.arc(Math.cos(angle) * 22, Math.sin(angle) * 16, 2.5, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Body: a rounded nose, a cabin, a spoiler and a racing stripe.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(2, 3, CAR.length / 2 + 2, CAR.width / 2 + 2, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = car.color;
    roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.85)';
    context.fillRect(-CAR.length / 2 + 5, -CAR.width / 2 + 2, CAR.length * 0.32, 3);
    context.fillRect(-CAR.length / 2 + 5, CAR.width / 2 - 5, CAR.length * 0.32, 3);
    context.fillStyle = '#1b2430';
    roundRect(-4, -CAR.width / 2 + 3, 12, CAR.width - 6, 3);
    context.fill();
    context.fillStyle = car.color;
    context.fillRect(-CAR.length / 2 - 3, -CAR.width / 2 - 1, 4, CAR.width + 2);
    // The player's car carries a white marker so it is never lost in the pack.
    if (isPlayer) {
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(0, -CAR.width / 2 - 14);
      context.lineTo(-6, -CAR.width / 2 - 24);
      context.lineTo(6, -CAR.width / 2 - 24);
      context.closePath();
      context.fill();
    }
    if (highlight) {
      context.strokeStyle = 'rgba(255,255,255,0.9)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, CAR.length * 0.75, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function roundRect(x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  function drawMinimap(state) {
    const box = MINIMAP;
    const scaleX = box.width / WORLD.width;
    const scaleY = box.height / WORLD.height;
    context.fillStyle = 'rgba(10,14,10,0.72)';
    roundRect(box.x, box.y, box.width, box.height, 8);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 1;
    context.stroke();
    context.save();
    context.translate(box.x, box.y);
    context.strokeStyle = '#c8c8c8';
    context.lineWidth = 4;
    context.lineJoin = 'round';
    context.beginPath();
    for (let i = 0; i < track.samples.length; i += 1) {
      const point = track.samples[i];
      if (i === 0) context.moveTo(point[0] * scaleX, point[1] * scaleY);
      else context.lineTo(point[0] * scaleX, point[1] * scaleY);
    }
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(car.x * scaleX, car.y * scaleY, car === state.player ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (car === state.player) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
    context.restore();
    text('EMBER RIDGE', box.x + 8, box.y + box.height - 8, 11, 'rgba(255,255,255,0.75)', 'left', 700);
  }

  function drawHud(state, screen) {
    const player = state.player;
    const width = view.width;
    const height = view.height;
    // Top-left: the lap counter, big enough to read at a glance.
    context.fillStyle = 'rgba(10,14,10,0.72)';
    roundRect(16, 16, 190, 64, 10);
    context.fill();
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 48, 30, '#ffffff', 'left', 800);
    text(`P${state.position} / ${state.cars.length}`, 30, 70, 16, '#ffd23e', 'left', 700);
    // Top-centre: the race clock and the current lap.
    text(formatTime(state.raceTime), width / 2, 48, 30, '#ffffff', 'center', 800);
    text(`LAP ${formatTime(state.lapTime)}   BEST ${formatTime(state.bestLap)}`, width / 2, 70, 14, 'rgba(255,255,255,0.8)', 'center', 600);
    // Top-right: the standings tower.
    const order = [...state.cars].sort((a, b) => state.positions[a.index] - state.positions[b.index]);
    context.fillStyle = 'rgba(10,14,10,0.72)';
    roundRect(width - 216, 16, 200, 30 + order.length * 26, 10);
    context.fill();
    for (let i = 0; i < order.length; i += 1) {
      const car = order[i];
      const y = 16 + 30 + i * 26;
      context.fillStyle = car.color;
      context.fillRect(width - 202, y - 12, 12, 12);
      text(`${i + 1}`, width - 182, y, 14, '#ffffff', 'left', 700);
      text(car.name, width - 162, y, 14, car === player ? '#ffd23e' : '#ffffff', 'left', 600);
      if (car.finished) text(formatTime(car.finishTime), width - 30, y, 13, 'rgba(255,255,255,0.8)', 'right', 600);
    }
    // Bottom-right: the speedometer.
    text(String(kmh(player.speed)), width - 30, height - 46, 64, '#ffffff', 'right', 800);
    text('km/h', width - 30, height - 22, 16, 'rgba(255,255,255,0.8)', 'right', 600);
    if (player.offTrack) text('OFF TRACK', width - 30, height - 96, 18, '#ff7a45', 'right', 800);
    if (player.drifting) text('DRIFT!', width - 30, height - 122, 18, '#ffd23e', 'right', 800);
    drawMinimap(state);
    // A centre message (lap changes, finish) fades over the road while racing; the
    // results panel carries its own words, so it stays out of the way there.
    if (state.message && screen !== SCREEN_OVER) {
      context.font = font(26, 800);
      const messageWidth = context.measureText(state.message).width + 48;
      context.fillStyle = 'rgba(10,14,10,0.6)';
      roundRect(width / 2 - messageWidth / 2, height * 0.62, messageWidth, 52, 10);
      context.fill();
      text(state.message, width / 2, height * 0.62 + 35, 26, '#ffffff', 'center', 800);
    }
  }

  function drawCountdown(state) {
    const width = view.width;
    const height = view.height;
    const lights = COUNTDOWN_LIGHTS(state);
    const size = 54;
    const gap = 18;
    const total = lights.length * size + (lights.length - 1) * gap;
    const x0 = width / 2 - total / 2;
    const y0 = height * 0.3;
    context.fillStyle = 'rgba(10,14,10,0.75)';
    roundRect(x0 - 24, y0 - 24, total + 48, size + 48, 12);
    context.fill();
    for (let i = 0; i < lights.length; i += 1) {
      context.fillStyle = lights[i] ? '#ff2e1f' : '#3a1512';
      context.beginPath();
      context.arc(x0 + i * (size + gap) + size / 2, y0 + size / 2, size / 2, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 2;
      context.stroke();
    }
    text('GET READY', width / 2, y0 + size + 62, 26, '#ffffff', 'center', 800);
  }

  function drawPanel(title, lines, prompt, accent, topY) {
    const width = view.width;
    const height = view.height;
    const panelWidth = Math.min(620, width - 48);
    const lineHeight = 30;
    const panelHeight = 150 + lines.length * lineHeight + 64;
    const x = (width - panelWidth) / 2;
    // Panels centre by default; the title panel rides high so the grid stays visible.
    const y = topY ?? (height - panelHeight) / 2;
    context.fillStyle = 'rgba(8,12,8,0.88)';
    roundRect(x, y, panelWidth, panelHeight, 14);
    context.fill();
    context.strokeStyle = accent;
    context.lineWidth = 3;
    context.stroke();
    text(title, width / 2, y + 64, 44, '#ffffff', 'center', 800);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], width / 2, y + 116 + i * lineHeight, 19, 'rgba(255,255,255,0.85)', 'center', 600);
    }
    text(prompt, width / 2, y + panelHeight - 28, 20, '#ffd23e', 'center', 700);
  }

  function drawTitle(state, best) {
    const lines = [
      'A 3-lap sprint around the Ember Ridge circuit.',
      'Out-brake your rivals into the hairpin. Mind the walls.',
      '↑ accelerate    ↓ brake / reverse    ← → steer    P pause    R restart',
      best > 0 ? `Best lap: ${formatTime(best)}` : 'No best lap yet — set one.',
    ];
    drawPanel('EMBER RIDGE GP', lines, 'Press Space or click to race', '#ff5a1f', view.height * 0.07);
  }

  function drawResults(state, best) {
    const order = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return (b.lap * 1e9 + b.trackDistance) - (a.lap * 1e9 + a.trackDistance);
    });
    const lines = order.map((car, i) => {
      const time = car.finished ? formatTime(car.finishTime) : `Lap ${Math.min(car.lap, LAPS)}/${LAPS}`;
      return `${i + 1}.  ${car.name} — ${time}`;
    });
    lines.push('');
    lines.push(`Your best lap: ${formatTime(state.bestLap)}   All-time best: ${formatTime(best)}`);
    const title = state.position === 1 ? 'YOU WIN THE RIDGE!' : `FINISHED P${state.position}`;
    drawPanel(title, lines, 'Press Space or R to race again', state.position === 1 ? '#ffd23e' : '#ff5a1f');
  }

  /** Paint one frame: the ground under the camera, the cars, then the HUD or a panel. */
  function draw(state, screen, best) {
    const ratio = view.ratio;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#22301f';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const player = state.player;
    const zoom = CAMERA_ZOOM;
    const camX = Math.max(view.width / 2 / zoom, Math.min(WORLD.width - view.width / 2 / zoom, player.x));
    const camY = Math.max(view.height / 2 / zoom, Math.min(WORLD.height - view.height / 2 / zoom, player.y));
    context.setTransform(ratio * zoom, 0, 0, ratio * zoom, ratio * (view.width / 2 - camX * zoom), ratio * (view.height / 2 - camY * zoom));
    context.drawImage(ground, 0, 0);
    // Draw the rivals first so the player sits on top in a pack.
    const cars = [...state.cars].sort((a, b) => (a === player ? 1 : 0) - (b === player ? 1 : 0));
    for (const car of cars) drawCar(car, car === player, false);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state, screen);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    else if (screen === SCREEN_PAUSED) drawPanel('PAUSED', ['The ridge will wait for you.'], 'Press P to resume', '#ffffff');
    else if (screen === SCREEN_OVER) drawResults(state, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

/** Which of the three start lights are lit: they come on one by one, then all go out. */
function COUNTDOWN_LIGHTS(state) {
  const lit = Math.max(0, Math.min(3, state.countdownLight));
  return [lit >= 1, lit >= 2, lit >= 3];
}
