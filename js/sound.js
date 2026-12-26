import * as music from './music.js';
// All sounds are made here, there are no audio files.
let ctx, out, on = true, last = 0;
export function wake() { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = on ? .5 : 0; out.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); music.begin(ctx); }
export function toggle() { on = !on; wake(); out.gain.setTargetAtTime(on ? .5 : 0, ctx.currentTime, .02); music.set(on); return on; }
function ping(f, t, len, vol, type = 'sine') { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); }
export function tick(big) { if (!ctx || ctx.state !== 'running' || performance.now() - last < 28) return; last = performance.now(); const t = ctx.currentTime; ping(big ? 2100 : 3100, t, .035, big ? .10 : .05, 'square'); ping(big ? 420 : 640, t, .05, .12); }
export function found() { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; [523.25, 783.99, 1046.5, 1318.5].forEach((f, i) => ping(f, t + i * .075, 1.6, .11)); }
export function glass() { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; ping(1760, t, .7, .06); ping(2637, t + .03, .5, .035); }
export function whoosh(up) { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime, n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.Q.value = .9; f.frequency.setValueAtTime(up ? 300 : 1600, t); f.frequency.exponentialRampToValueAtTime(up ? 1900 : 260, t + .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .25); g.gain.exponentialRampToValueAtTime(.0001, t + .95); n.buffer = b; n.connect(f).connect(g).connect(out); n.start(t); n.stop(t + 1); }
export function parts() { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; [0, .10, .18, .26, .40].forEach((d, i) => { ping(1500 + i * 260, t + d, .05, .07, 'triangle'); ping(3000 + i * 300, t + d + .01, .09, .03); }); }
