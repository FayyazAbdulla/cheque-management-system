/** Short sounds made by the phone itself, so there are no files to load. They must never get in the way of a tap. */
const KEYS = { buttons: 'cheque-diary-sound', results: 'cheque-diary-sound-results' } as const;
export type SoundGroup = keyof typeof KEYS;
let ctx: AudioContext | null = null;

export function soundOn(group: SoundGroup): boolean {
  // The first version had one switch for everything, so an old "off" still counts.
  try { return (localStorage.getItem(KEYS[group]) ?? localStorage.getItem(KEYS.buttons)) !== 'off'; } catch { return true; }
}
export function setSound(group: SoundGroup, on: boolean) {
  try {
    localStorage.setItem(KEYS.results, soundOn('results') ? 'on' : 'off');
    localStorage.setItem(KEYS[group], on ? 'on' : 'off');
  } catch { /* private browsing: stays on */ }
}

/** Each note: pitch, start and length in seconds, loudness. */
const SOUNDS: Record<'tap' | 'done' | 'submitted' | 'bad', [number, number, number, number][]> = {
  tap: [[720, 0, 0.05, 0.12]],
  done: [[660, 0.06, 0.12, 0.18], [990, 0.17, 0.22, 0.18]],
  // Its own tune, longer and louder, so he knows the cheque went in without looking.
  submitted: [[523, 0.08, 0.16, 0.3], [659, 0.2, 0.16, 0.3], [784, 0.32, 0.16, 0.3], [1047, 0.44, 0.5, 0.34]],
  bad: [[260, 0, 0.16, 0.2], [190, 0.17, 0.24, 0.2]],
};
export function play(name: keyof typeof SOUNDS) {
  if (!soundOn(name === 'tap' ? 'buttons' : 'results')) return;
  try {
    ctx ??= new AudioContext();
    // The phone pauses sound when the app has been in the background.
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    for (const [pitch, at, long, loud] of SOUNDS[name]) {
      const start = ctx.currentTime + at;
      const note = ctx.createOscillator();
      const volume = ctx.createGain();
      note.frequency.value = pitch;
      volume.gain.setValueAtTime(loud, start);
      volume.gain.exponentialRampToValueAtTime(0.001, start + long);
      note.connect(volume).connect(ctx.destination);
      note.start(start);
      note.stop(start + long);
    }
  } catch { /* no sound on this phone */ }
}

/** One listener for every button, so no screen has to remember it. */
export function tapSounds(): () => void {
  const tap = (e: MouseEvent) => {
    if (e.target instanceof Element && e.target.closest('button, summary, .datechip')) play('tap');
  };
  document.addEventListener('click', tap, true);
  return () => document.removeEventListener('click', tap, true);
}
