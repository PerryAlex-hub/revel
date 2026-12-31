let context: AudioContext | undefined;
let muted = load();

function load(): boolean {
  try {
    return localStorage.getItem("muted") === "yes";
  } catch {
    return false;
  }
}

export const isMuted = () => muted;

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem("muted", value ? "yes" : "no");
  } catch {}
}

export function knock(strength: number, pitch = 1) {
  if (muted) return;
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  const now = context.currentTime;
  const length = 0.09;
  const buffer = context.createBuffer(1, context.sampleRate * length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 6;
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = (900 + Math.random() * 500) * pitch;
  filter.Q.value = 3.2;
  const volume = context.createGain();
  volume.gain.setValueAtTime(strength * 0.9, now);
  source.connect(filter).connect(volume).connect(context.destination);
  source.start(now);
}
