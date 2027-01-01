/** The game's sounds, made here from filtered noise, so there are no sound files. */
export function createSound() {
  let audio: AudioContext | undefined;
  let noise: AudioBuffer;
  let water: GainNode;

  /** Browsers allow sound only after a key press or a click. */
  function start(): void {
    if (audio) {
      if (audio.state === 'suspended') void audio.resume();
      return;
    }
    audio = new AudioContext();
    noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    // The water plays all the time, silently until the dragon spits.
    water = audio.createGain();
    water.gain.value = 0;
    water.connect(audio.destination);
    const stream = play(water, 'bandpass', 1100, 0.7);
    stream.loop = true;
    stream.start();
    // A wobbling filter gives the stream its gurgle.
    const gurgle = audio.createGain();
    gurgle.gain.value = 0.35;
    gurgle.connect(water);
    const bubbles = play(gurgle, 'bandpass', 500, 6);
    bubbles.loop = true;
    bubbles.start(0, 0.7);
    const wobble = audio.createOscillator();
    wobble.frequency.value = 11;
    const depth = audio.createGain();
    depth.gain.value = 220;
    wobble.connect(depth).connect(filters[1]!.frequency);
    wobble.start();
  }

  const filters: BiquadFilterNode[] = [];
  function play(to: AudioNode, type: BiquadFilterType, frequency: number, sharpness: number): AudioBufferSourceNode {
    const source = audio!.createBufferSource();
    source.buffer = noise;
    const filter = audio!.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = sharpness;
    filters.push(filter);
    source.connect(filter).connect(to);
    return source;
  }

  window.addEventListener('keydown', start);
  window.addEventListener('pointerdown', start);

  let spitting = false;

  return {
    /** A soft pop with a small bright ring, for a press of the mouse. */
    click(): void {
      start(); // the very first press is also what allows sound
      if (!audio) return;
      const now = audio.currentTime;
      for (const [delay, from, to, loud, long] of [
        [0, 520, 180, 0.35, 0.09],
        [0.015, 1320, 1320, 0.12, 0.18],
      ] as const) {
        const volume = audio.createGain();
        volume.gain.setValueAtTime(0.001, now + delay);
        volume.gain.exponentialRampToValueAtTime(loud, now + delay + 0.008);
        volume.gain.exponentialRampToValueAtTime(0.001, now + delay + long);
        volume.connect(audio.destination);
        const tone = audio.createOscillator();
        tone.frequency.setValueAtTime(from, now + delay);
        tone.frequency.exponentialRampToValueAtTime(to, now + delay + long);
        tone.connect(volume);
        tone.start(now + delay);
        tone.stop(now + delay + long);
      }
    },

    /** The monster's roar: a deep, rough voice that rises and falls. */
    roar(): void {
      if (!audio) return;
      const now = audio.currentTime;
      const volume = audio.createGain();
      volume.gain.setValueAtTime(0.001, now);
      volume.gain.exponentialRampToValueAtTime(0.7, now + 0.25);
      volume.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      volume.connect(audio.destination);
      const throat = audio.createBiquadFilter();
      throat.type = 'lowpass';
      throat.frequency.setValueAtTime(300, now);
      throat.frequency.linearRampToValueAtTime(900, now + 0.4);
      throat.frequency.linearRampToValueAtTime(250, now + 1.4);
      throat.connect(volume);
      for (const pitch of [62, 93]) {
        const voice = audio.createOscillator();
        voice.type = 'sawtooth';
        voice.frequency.setValueAtTime(pitch, now);
        voice.frequency.linearRampToValueAtTime(pitch * 1.5, now + 0.35);
        voice.frequency.linearRampToValueAtTime(pitch * 0.7, now + 1.4);
        voice.connect(throat);
        voice.start(now);
        voice.stop(now + 1.4);
      }
    },

    /** Four sad notes going down: the game is lost. */
    lose(): void {
      if (!audio) return;
      const now = audio.currentTime;
      [392, 330, 262, 196].forEach((pitch, i) => {
        const start = now + i * 0.32;
        const long = i === 3 ? 1.2 : 0.3; // the last one lingers
        const volume = audio!.createGain();
        volume.gain.setValueAtTime(0.001, start);
        volume.gain.exponentialRampToValueAtTime(0.35, start + 0.03);
        volume.gain.exponentialRampToValueAtTime(0.001, start + long);
        volume.connect(audio!.destination);
        const tone = audio!.createOscillator();
        tone.type = 'triangle';
        tone.frequency.setValueAtTime(pitch, start);
        tone.frequency.linearRampToValueAtTime(pitch * 0.94, start + long);
        tone.connect(volume);
        tone.start(start);
        tone.stop(start + long);
      });
    },

    /** A long, bubbly, falling buzz. */
    fart(): void {
      if (!audio) return;
      const now = audio.currentTime;
      const volume = audio.createGain();
      volume.gain.setValueAtTime(0.001, now);
      volume.gain.exponentialRampToValueAtTime(0.6, now + 0.03);
      volume.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      volume.connect(audio.destination);
      // A fast flutter cuts the tone into little puffs.
      const flutter = audio.createGain();
      flutter.gain.value = 0.55;
      flutter.connect(volume);
      const shake = audio.createOscillator();
      shake.type = 'square';
      shake.frequency.setValueAtTime(34, now);
      shake.frequency.linearRampToValueAtTime(17, now + 0.75);
      const depth = audio.createGain();
      depth.gain.value = 0.45;
      shake.connect(depth).connect(flutter.gain);
      const tone = audio.createOscillator();
      tone.type = 'sawtooth';
      tone.frequency.setValueAtTime(120, now);
      tone.frequency.linearRampToValueAtTime(65, now + 0.75);
      const muffle = audio.createBiquadFilter();
      muffle.type = 'lowpass';
      muffle.frequency.value = 450;
      tone.connect(muffle).connect(flutter);
      for (const source of [shake, tone]) {
        source.start(now);
        source.stop(now + 0.75);
      }
    },

    /** Two quick crunches. */
    bite(): void {
      if (!audio) return;
      for (const [delay, pitch] of [[0, 1800], [0.16, 1300]] as const) {
        const when = audio.currentTime + delay;
        const volume = audio.createGain();
        volume.gain.setValueAtTime(0.9, when);
        volume.gain.exponentialRampToValueAtTime(0.001, when + 0.11);
        volume.connect(audio.destination);
        const crunch = play(volume, 'bandpass', pitch, 1.2);
        filters.pop(); // only the water's filters are needed later
        crunch.start(when, Math.random(), 0.12);
      }
    },

    /** A low, trembling roar. */
    growl(): void {
      if (!audio) return;
      const now = audio.currentTime;
      const volume = audio.createGain();
      volume.gain.setValueAtTime(0.001, now);
      volume.gain.exponentialRampToValueAtTime(0.5, now + 0.12);
      volume.gain.exponentialRampToValueAtTime(0.001, now + 1);
      volume.connect(audio.destination);

      const tremble = audio.createGain();
      tremble.gain.value = 0.7;
      tremble.connect(volume);
      const shake = audio.createOscillator();
      shake.frequency.value = 28;
      const depth = audio.createGain();
      depth.gain.value = 0.3;
      shake.connect(depth).connect(tremble.gain);

      const voice = audio.createOscillator();
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(140, now);
      voice.frequency.exponentialRampToValueAtTime(70, now + 1);
      const throat = audio.createBiquadFilter();
      throat.type = 'lowpass';
      throat.frequency.value = 500;
      voice.connect(throat).connect(tremble);
      const breath = play(tremble, 'lowpass', 300, 1);
      filters.pop(); // only the water's filters are needed later

      for (const source of [shake, voice, breath]) {
        source.start(now);
        source.stop(now + 1);
      }
    },

    /** Turns the sound of the water on or off. */
    spit(on: boolean): void {
      if (!audio || on === spitting) return;
      spitting = on;
      water.gain.setTargetAtTime(on ? 0.35 : 0, audio.currentTime, 0.05);
    },
  };
}
