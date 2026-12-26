// Three tracks, one tempo: 104 beats a minute, 120 seconds, all starting on the first beat. Each scene has its own,
// and a change of scene keeps the place in the bar. The sound is as sharp as the view: muffled in the blur, open in focus.
const FILES = { harbour: ['audio/harbour.mp3', 1], bells: ['audio/bells.mp3', 1.25], guitar: ['audio/guitar.mp3', .92] }, BAR = 240 / 104;
let ac, filter, gain, on = true, loud = 1, sharp = 0, want = 'harbour', cur; const urls = {};
const get = k => urls[k] ??= fetch(FILES[k][0]).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); }).then(b => URL.createObjectURL(b));      // a whole file can be entered at any second
const tone = x => 260 * Math.pow(19000 / 260, x), level = () => (.30 + .14 * sharp) * loud;
const ramp = (p, to, s) => { const t = ac.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(to, t + s); };
export function begin(ctx) {
  if (ac) return; ac = ctx; filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.Q.value = .4; filter.frequency.value = tone(sharp); gain = ac.createGain(); gain.gain.value = on ? level() : 0; filter.connect(gain).connect(ac.destination);
  go(want, 0, 1.5); for (const k in FILES) get(k).catch(() => {});
}
async function go(name, at, melt) {
  let url; try { url = await get(name); } catch { return; } if (name !== want) return;
  const el = new Audio(url), g = ac.createGain(), old = cur, asked = performance.now(); g.gain.value = 0; ac.createMediaElementSource(el).connect(g).connect(filter); const me = cur = { el, g, name };
  const place = () => typeof at === 'function' ? at() : at; el.currentTime = place(); if (!document.hidden) await el.play().catch(() => {});
  if (typeof at === 'function') { const late = place() - el.currentTime; if (Math.abs(late) > .03 && Math.abs(late) < 5) el.currentTime = place() + .02; }
  ramp(g.gain, FILES[name][1], melt); if (old) { ramp(old.g.gain, 0, melt); setTimeout(() => { old.el.pause(); old.g.disconnect(); }, melt * 1000 + 200); }
  el.addEventListener('timeupdate', () => { const left = el.duration - el.currentTime; if (cur === me && !me.next && left < BAR + .6) { me.next = true; setTimeout(() => { if (cur === me) go(want, 0, BAR); }, Math.max(0, left - BAR) * 1000); } });   // the last bar melts into the first
}
export function scene(name) { if (name === want) return; want = name; if (!ac) return; const c = cur; go(name, c ? () => c.el.currentTime : 0, 1.4); }
export function set(v) { on = v; if (ac) gain.gain.setTargetAtTime(on ? level() : 0, ac.currentTime, .15); }
export function volume(v) { loud = 1.8 * v * v; if (ac && on) gain.gain.setTargetAtTime(level(), ac.currentTime, .04); }      // 0 to 1; .75 is the mix as it was made, the top stays under clipping
export function clear(x) { if (Math.abs(x - sharp) < .004) return; sharp = x; if (!ac) return; filter.frequency.setTargetAtTime(tone(x), ac.currentTime, .06); if (on) gain.gain.setTargetAtTime(level(), ac.currentTime, .2); }
document.addEventListener('visibilitychange', () => { if (!cur) return; document.hidden ? cur.el.pause() : cur.el.play().catch(() => {}); });
export const state = () => cur && { name: cur.name, hz: Math.round(filter.frequency.value), gain: +gain.gain.value.toFixed(2), track: +cur.g.gain.value.toFixed(2), at: +cur.el.currentTime.toFixed(2) };
