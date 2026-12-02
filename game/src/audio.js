// All sound is synthesised with WebAudio — no audio files, no network. A sawtooth
// engine hum whose pitch follows the player's speed, a filtered-noise skid when the car
// drifts, short beeps for the countdown lights, and a little fanfare at the finish.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;

  /** Browsers only let audio start after a gesture: call this on the first key press. */
  function unlock() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return;
    }
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    context = new AudioContext();
    engineOsc = context.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(context.destination);
    engineOsc.start();

    // Skid: looped white noise through a bandpass, silent until a drift opens it.
    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    skidSource = context.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    skidFilter = context.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1100;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(context.destination);
    skidSource.start();
  }

  function beep(frequency, duration, when = 0, type = 'sine', volume = 0.18) {
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = context.createGain();
    const start = context.currentTime + when;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  return {
    unlock,
    /** The engine follows the car: pitch with speed, louder under throttle. */
    engine(speed, throttle, racing) {
      if (!context || !engineOsc || !engineGain) return;
      const target = racing ? 0.05 + Math.min(1, Math.abs(speed) / 560) * 0.09 + throttle * 0.02 : 0;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + Math.min(1, Math.abs(speed) / 560) * 165, context.currentTime, 0.06);
    },
    /** The skid opens while the car drifts, louder the harder the slide. */
    skid(amount) {
      if (!context || !skidGain) return;
      skidGain.gain.setTargetAtTime(Math.min(0.12, amount), context.currentTime, 0.05);
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 'square', final ? 0.22 : 0.15);
    },
    lapBeep() {
      beep(660, 0.12, 0, 'sine', 0.2);
      beep(990, 0.18, 0.12, 'sine', 0.2);
    },
    scrape() {
      beep(180, 0.12, 0, 'sawtooth', 0.1);
    },
    fanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((note, i) => beep(note, 0.35, i * 0.14, 'triangle', 0.22));
    },
  };
}
