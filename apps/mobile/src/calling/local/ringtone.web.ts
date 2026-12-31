/** A soft two-note bell made in the browser. Stays silent if the browser blocks sound. */
let ctx: AudioContext | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

const bell = (at: number, frequency: number) => {
  if (!ctx) return;
  for (const [multiple, volume] of [[1, 0.09], [2.01, 0.025]] as const) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = frequency * multiple;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 1.2);
  }
};
const chime = () => {
  if (ctx?.state !== 'running') return;
  bell(ctx.currentTime, 587.33);
  bell(ctx.currentTime + 0.22, 440);
};

export const startRingtone = (): void => {
  stopRingtone();
  try {
    ctx ??= new AudioContext();
    ctx.resume().catch(() => undefined);
  } catch {
    return;
  }
  chime();
  timer = setInterval(chime, 1600);
};
export const stopRingtone = (): void => {
  if (timer) clearInterval(timer);
  timer = null;
};
