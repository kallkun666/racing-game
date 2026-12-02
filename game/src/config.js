// Ember Ridge GP — every tuning number in one place: the track shape, the cars, the
// race format and the feel. A designer tweaks here and nowhere else.
export const STEP = 1 / 60;

// The race: 3 laps around Ember Ridge, a winding ridge-top circuit, against 3 rivals.
export const LAPS = 3;
export const RIVALS = 3;

// The world the track lives in; the camera follows the player car through it.
export const WORLD = { width: 2200, height: 1500 };

// Track: half-width of the asphalt, and how far a car may stray past the edge before the
// rock wall stops it.
export const TRACK_HALF_WIDTH = 64;
export const WALL_MARGIN = 26;

// Car physics. Speeds are world units per second; a unit is roughly a metre.
export const CAR = {
  length: 34,
  width: 18,
  accel: 340,
  brake: 520,
  reverseAccel: 180,
  maxSpeed: 560,
  maxReverse: 160,
  drag: 0.55,
  offTrackDrag: 2.6,
  offTrackMax: 190,
  steer: 2.9,
  grip: 7.5,
  driftGrip: 3.2,
};

// The ridge circuit, as control points the spline threads through: climbing S-bends, a
// hairpin, a long back straight and a fast downhill kink. A lap is about 2.4 km.
export const TRACK_POINTS = [
  [330, 1180], [520, 1300], [820, 1330], [1120, 1260], [1360, 1330], [1650, 1290],
  [1880, 1120], [1960, 880], [1850, 660], [1650, 560], [1450, 640], [1300, 520],
  [1180, 320], [950, 240], [700, 300], [520, 420], [380, 620], [300, 860],
  [280, 1030],
];

// The four cars on the grid. The player is always ember orange.
export const CAR_COLORS = ['#ff5a1f', '#2f7bff', '#f2c200', '#22c55e'];
export const DRIVER_NAMES = ['You', 'Mira Vale', 'Juno Park', 'Theo Ash'];

// Countdown timing, in seconds.
export const COUNTDOWN = { lights: 3, hold: 0.55 };

// Best-lap persistence key.
export const BEST_KEY = 'ember-ridge-gp-best';
