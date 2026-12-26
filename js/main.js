import { makeWorld } from './world.js';
import * as sound from './sound.js';
import * as music from './music.js';

const $ = id => document.getElementById(id), body = document.body, canvas = $('view'), ring = $('ring');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NEED = 2.25, MOST = 3.75, D = .0158;                  // the eye's need, the strongest lens, blur per dioptre
const RED = [.80, .09, .12], GREEN = [.03, .50, .38];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

let world, state = 'loading', since = 0, now = 0;
let v = 0, seen = 0, step = 0, touched = false, idleAt = 0, held = false;      // lens power
let pol = 0, polSeen = 0, lens = null, aim = null, tilt = 0, flash = 0;        // polarised lens
const sway = [0, 0], swayTo = [0, 0];

const minus = x => x < .005 ? '0.00' : '\u2212' + x.toFixed(2);
function go(s) {
  state = s; since = now; body.dataset.state = s === 'open' ? 'blur' : s === 'polar' ? 'clear' : s;
  const blur = s === 'blur', panel = body.dataset.state === 'blur' && !blur ? '' : body.dataset.state;
  for (const p of document.querySelectorAll('.panel')) p.inert = p.dataset.for !== panel;
  if (s === 'clear') { $('say').textContent = 'The view is sharp. A polarised lens is ready: the arrow keys turn it.'; if (document.activeElement === $('skip') || document.activeElement === body) $('found').focus({ preventScroll: true }); }
  if (blur) $('say').textContent = '';
  music.scene(s === 'blur' || s === 'open' ? 'harbour' : s === 'frames' || s === 'worn' || s === 'test' ? 'guitar' : s === 'book' || s === 'booked' ? 'harbour' : 'bells');
  label();
}
function label() {
  if (state === 'polar' || state === 'clear') {
    const deg = Math.round(pol * 180 / Math.PI) % 180;
    ring.setAttribute('aria-label', 'Angle of the polarised lens'); ring.setAttribute('aria-valuemax', 180); ring.setAttribute('aria-valuenow', deg);
    ring.setAttribute('aria-valuetext', `${deg} degrees, ${Math.round(Math.cos(pol) ** 2 * 100)}% of the glare removed`);
  } else {
    ring.setAttribute('aria-label', 'Lens power'); ring.setAttribute('aria-valuemax', MOST); ring.setAttribute('aria-valuenow', v.toFixed(2));
    ring.setAttribute('aria-valuetext', v < .01 ? 'No lens power' : `Minus ${v.toFixed(2)} dioptres, ${Math.abs(v - NEED) < .13 ? 'sharp' : Math.abs(v - NEED) < .6 ? 'nearly sharp' : v < NEED ? 'too weak' : 'too strong'}`);
  }
}
function power(x) {
  const was = v; v = clamp(x, 0, MOST); touched = true; idleAt = now;
  const s = Math.round(v / .25); if (s !== step) { sound.tick(s === 9); step = s; }
  if (was !== v) label();
}

// --- turning ---
const box = () => canvas.getBoundingClientRect();
const angle = e => { const b = box(); return Math.atan2(e.clientX - b.left - now_.x * b.height, -(e.clientY - b.top - now_.y * b.height)); };
let now_ = { x: .5, y: .5, r: .3 }, from = 0;
const surface = document.querySelector('.look');
surface.addEventListener('pointerdown', e => {
  if (e.target.closest('.slip, .audio')) return; sound.wake();
  if (state === 'blur') { held = true; from = angle(e); ring.setPointerCapture(e.pointerId); e.preventDefault(); ring.focus({ preventScroll: true, focusVisible: false }); }
  if (state === 'polar') move(e);
});
surface.addEventListener('pointermove', e => {
  const b = box(); swayTo[0] = (e.clientX - b.left) / b.width * 2 - 1; swayTo[1] = (e.clientY - b.top) / b.height * 2 - 1;
  if (held && state === 'blur') { const a = angle(e); let d = a - from; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; from = a; power(v + d / (Math.PI / 2)); }
  else if (state === 'polar' && !e.target.closest('.slip, .audio')) move(e);
});
for (const n of ['pointerup', 'pointercancel']) surface.addEventListener(n, () => { held = false; idleAt = now; });
function move(e) { const b = box(); aim = [(e.clientX - b.left) / b.height, (e.clientY - b.top) / b.height - (e.pointerType === 'touch' ? .06 : 0)]; }
function turnPol(d) { const a = Math.floor(pol / (Math.PI / 12)); pol += d; if (Math.floor(pol / (Math.PI / 12)) !== a) sound.tick(); label(); }
surface.addEventListener('wheel', e => {
  if (e.target.closest('.vol')) { e.preventDefault(); volume(+$('volume').value - Math.sign(e.deltaY) * 5, true); return; }
  e.preventDefault(); const d = clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120);
  if (state === 'blur') power(v + d * .0022); else if (state === 'polar') turnPol(d * .0035); else if (state === 'frames') { g.openTo = clamp(g.openTo + d * .0022, 0, 1); parted(); }
}, { passive: false });
ring.addEventListener('keydown', e => {
  const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 4, PageDown: -4 }[e.key];
  const end = { Home: 0, End: MOST }[e.key]; if (d === undefined && end === undefined) return; e.preventDefault(); sound.wake();
  if (state === 'blur') power(end ?? Math.round((v + d * .25) * 4) / 4); else if (state === 'polar' && d) turnPol(d * Math.PI / 18);
});
$('skip').onclick = () => { sound.wake(); touched = true; auto = { a: v, t: now }; };
$('turn').onclick = () => { sound.wake(); sound.glass(); const q = Math.PI / 2; pol = (Math.floor(pol / q + .01) + 1) * q; label(); };
$('again').onclick = () => { sound.wake(); v = seen = 0; step = 0; auto = null; touched = false; tilt = 0; lens = aim = null; pol = polSeen = 0; go('blur'); };
$('sound').onclick = () => { const on = sound.toggle(); $('sound').textContent = on ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', on); };
function volume(x, byHand) {      // music only, the clicks of the ring keep their own level
  x = clamp(Math.round(x), 0, 100); const i = $('volume'); i.value = x; i.style.setProperty('--v', x + '%'); i.setAttribute('aria-valuetext', x ? x + '%' : 'Silent'); music.volume(x / 100);
  if (byHand) { sound.wake(); if (x && $('sound').getAttribute('aria-pressed') === 'false') $('sound').click(); try { localStorage.setItem('naer-music', x); } catch {} }
}
$('volume').oninput = e => volume(+e.target.value, true);
{ let x = null; try { x = localStorage.getItem('naer-music'); } catch {} volume(x === null || isNaN(x) ? 75 : +x); }
let auto = null;

// --- the frames ---
const g = { open: 0, openTo: 0, wear: 0, rise: 0, lift: 0, colour: 'towel', old: 'towel', wipe: 1, sun: 0, sunTo: 0 };
const NAMES = { towel: 'Towel red', mug: 'Mug yellow', copper: 'Copper roof green', ink: 'Harbour ink', tortoise: 'Tortoise', crystal: 'Clear crystal' };
const tags = [...document.querySelectorAll('#tags li')];
function parted() { const on = g.openTo > .5; if (on !== ($('apart').getAttribute('aria-pressed') === 'true')) { sound.parts(); $('apart').setAttribute('aria-pressed', on); $('apart').textContent = on ? 'Put together' : 'Take apart'; } }
$('toframes').onclick = async () => { sound.wake(); $('toframes').setAttribute('aria-busy', true); try { await world.glasses.ready(); } finally { $('toframes').removeAttribute('aria-busy'); } if (state !== 'polar' && state !== 'clear') return; sound.whoosh(true); Object.assign(g, { open: 0, openTo: 0, wear: 0, rise: 0, lift: 0 }); parted(); go('frames'); $('frameshead').focus({ preventScroll: true }); };
$('back').onclick = () => { sound.wake(); sound.whoosh(false); go('polar'); $('found').focus({ preventScroll: true }); };
$('apart').onclick = () => { sound.wake(); g.openTo = g.openTo > .5 ? 0 : 1; parted(); };
$('wear').onclick = () => { sound.wake(); sound.whoosh(true); g.openTo = 0; parted(); go('worn'); $('off').focus({ preventScroll: true }); };
$('off').onclick = () => { sound.wake(); sound.whoosh(false); go('frames'); $('wear').focus({ preventScroll: true }); };
$('colours').onchange = e => { sound.wake(); sound.glass(); g.old = g.colour; g.colour = e.target.value; g.wipe = 0; $('colourname').textContent = ': ' + NAMES[g.colour]; };
for (const id of ['colours', 'lenses']) for (const i of $(id).querySelectorAll('input')) i.checked = i.defaultChecked;      // a reload starts from the same pair
$('lenses').onchange = e => { sound.wake(); sound.glass(); g.sunTo = e.target.value === 'sun' ? 1 : 0; $('price').textContent = g.sunTo ? '2,700 kr' : '2,100 kr'; };
let slipWide = 400; new ResizeObserver(() => { if (body.dataset.state === 'frames') slipWide = $('slip').offsetWidth; }).observe($('slip'));
function glassesFrame(dt, A, tall, s) {
  const f = r => calm ? 1 : 1 - Math.exp(-dt * r);
  g.wear = clamp(g.wear + (state === 'worn' ? 1 : state === 'frames' ? -1 : 0) * dt / (calm ? .01 : 1.9), 0, 1); g.lift = clamp(g.lift + (state === 'worn' || state === 'frames' ? -1 : 1) * dt / (calm ? .01 : 1.2), 0, 1); g.rise = clamp(g.rise + dt / (calm ? .01 : 1.3), 0, 1);
  g.open += clamp(g.openTo - g.open, -dt / (calm ? .01 : 1.5), dt / (calm ? .01 : 1.5)); g.sun = mix(g.sun, g.sunTo, f(6)); g.wipe = Math.min(1, g.wipe + dt / (calm ? .01 : .9)); if (g.wipe === 1) g.old = g.colour;
  // in the hand: the pair hangs in the free part of the screen, beside or above the yellow slip
  const left = tall ? 0 : Math.min(slipWide / canvas.clientWidth, .6) * A, free = A - left, e = ease(g.open), floor = tall ? 1 - $('slip').offsetHeight / canvas.clientHeight : 1;
  const k = Math.min(free * mix(.90, .93, e) / mix(2330, 2560, e), floor * mix(.62, .80, e) / mix(960, 1330, e)), up = 1 - (1 - g.rise) ** 3, down = clamp(g.wear / .5, 0, 1) ** 2.2, big = k * (1 + .22 * down);
  const cx = left + free / 2, cy = floor * (tall ? .56 : .5) + (1 - up) * 1.15 + down * 1.25; s.glasses = Object.assign(g, { t: s.t, swing: sway, hand: g.wear < .5, lay: [cx - mix(1370, 1365, e) * big, cy - mix(790, 775, e) * big, big], glow: g.wipe < 1 ? Math.sin(g.wipe * Math.PI) : 0, near: down * 3 });
  // on the face: the same pair comes up from below, too close to be sharp at first, and settles in front of the eyes
  const w = clamp((g.wear - .36) / .64, 0, 1), settle = 1 - (1 - w) ** 3, over = Math.sin(Math.min(1, w * 1.02) * Math.PI) * -.035, eye = tall ? [2026, 780] : [1376, 780], fk = tall ? A / 930 : Math.min(A / 2290, .00103), fz = fk * mix(1.35, 1, settle);
  g.face = g.wear > .36 ? { lay: [A / 2 - eye[0] * fz + sway[0] * .012, (tall ? .43 : .49) + (1 - settle) * 1.25 + over * (1 - w) - eye[1] * fz + sway[1] * .008, fz], lod: (1 - settle) * 5 } : null;
  if (g.lift) { const up = ease(g.lift) * 1.6; g.lay[1] -= up; if (g.face) g.face.lay[1] -= up; }      // pushed up and off for the eye test
  s.out = mix(0, tall ? .017 : .021, up); s.tilt = tilt = mix(tilt, .35, f(2.5)); s.polar = 0; s.ring = 0; return settle * (g.face ? 1 : 0);
}
function placeTags(b) {
  const a = clamp((g.open - .55) / .35, 0, 1) * (state === 'frames' ? 1 : 0), box_ = $('tags'); box_.hidden = a === 0; if (!a) return;
  const left = world.which() === 'tall' ? 4 : $('slip').offsetWidth + 8;
  const put = [], all = tags.filter(li => li.offsetWidth).map(li => ({ li, p: world.glasses.spot(li.dataset.part), w: li.offsetWidth, h: li.offsetHeight })).sort((m, n) => n.p[1] - m.p[1]);
  for (const { li, p, w, h } of all) {          // a label that would cover another one stands on a longer stem
    const x = clamp(p[0] * b.height, left, b.width - w - 4), foot = p[1] * b.height; let y = foot - h - 24;
    for (let i = 0; i < 6; i++) { const o = put.find(q => x < q.x + q.w + 6 && x + w + 6 > q.x && y < q.y + q.h + 4 && y + h + 4 > q.y); if (!o) break; y = o.y - h - 5; }
    put.push({ x, y, w, h }); li.style.opacity = a; li.style.setProperty('--stem', foot - y - h + 'px'); li.style.transform = `translate(${x}px, ${y}px)`;
  }
}

// --- "1 or 2?" ---
// The lens an optician flips in front of the eye to look for astigmatism. The eye in this story needs CYL; each answer moves the lens half a step closer or further.
const CYL = [-.40, .30], STEPS = [[.25, 0], [0, .25], [.125, 0], [0, .125]], INK = [.05, .16, .34];
const T = { c: [0, 0], n: 0, sign: 1, show: 1, from: 1, flip: 1, right: 0, auto: true, next: 0, seen: 0, day: 0, dayTo: 0, out: 0 };
const left = k => [0, 1].map(i => CYL[i] - T.c[i] - (k === 1 ? 1 : -1) * T.sign * STEPS[Math.min(T.n, 3)][i]);
function show(k) { if (k === T.show) return; T.from = T.show; T.show = k; T.flip = 0; T.next = now + 1.9; sound.tick(); for (const b of $('pick').children) b.toggleAttribute('data-now', +b.dataset.k === k); }
function round() { T.sign = Math.random() < .5 ? 1 : -1; T.auto = !calm; T.next = now + 2.1; $('round').textContent = `Look ${T.n + 1} of 4`; $('how').textContent = calm ? 'Flip the lens over and pick the side that looks sharper.' : 'The lens keeps flipping over. Pick the side that looks sharper.'; }
function startTest() { sound.wake(); sound.whoosh(false); Object.assign(T, { c: [0, 0], n: 0, right: 0, flip: 1 }); T.show = 2; show(1); T.flip = 1; T.out = NEED * D; round(); go('test'); $('testhead').focus({ preventScroll: true }); }
function answer(k) {
  if (state !== 'test') return; sound.wake(); const a = Math.hypot(...left(1)), b = Math.hypot(...left(2)); if (k && (k === 1) === (a < b)) T.right++;
  if (k) for (const i of [0, 1]) T.c[i] += (k === 1 ? 1 : -1) * T.sign * STEPS[T.n][i];
  if (++T.n < 4) { sound.glass(); round(); show(3 - T.show); $('say').textContent = $('round').textContent; return; }
  const cyl = Math.round(Math.hypot(...T.c) * 4) / 4, axis = Math.round(((Math.atan2(T.c[1], T.c[0]) * 90 / Math.PI) + 180) % 180) || 180;
  $('score').textContent = ['You never picked the sharper lens.', 'You picked the sharper lens once out of four.', 'You picked the sharper lens twice out of four.', 'You picked the sharper lens three times out of four.', 'You picked the sharper lens every time.'][T.right];
  $('script').textContent = cyl ? `\u22122.25 / ${minus(cyl)} \u00d7 ${axis}` : '\u22122.25'; $('meaning').textContent = cyl ? 'The second number is astigmatism, the third is its angle.' : 'No astigmatism found.';
  sound.found(); go('result'); $('script').focus({ preventScroll: true });
}
$('totest').onclick = $('retest').onclick = startTest;
for (const b of $('pick').children) { b.onclick = () => answer(+b.dataset.k); const look = () => { if (state === 'test') { T.auto = false; show(+b.dataset.k); } }; b.onfocus = () => { if (b.matches(':focus-visible')) look(); }; b.onpointerenter = e => { if (e.pointerType === 'mouse') look(); }; }
$('same').onclick = () => answer(0); $('flip').onclick = () => { sound.wake(); T.auto = false; show(3 - T.show); };
addEventListener('keydown', e => { if (state === 'test' && (e.key === '1' || e.key === '2') && !e.ctrlKey && !e.metaKey && !e.altKey) answer(+e.key); });

// --- the booking: the harbour takes the light of the hour you pick ---
const HOURS = { '09:30': -1, '11:00': -.3, '13:30': 0, '15:00': .25, '17:30': .65, '19:00': 1 };
const say = (d, o) => new Intl.DateTimeFormat('en-GB', o).format(d), days = []; let day = 0, hour = '13:30';
for (let d = new Date(), i = 0; days.length < 6; i++) { d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); if (d.getDay() !== 0) days.push(d); }
const choice = (name, value, text, on) => { const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'); Object.assign(i, { type: 'radio', name, value, defaultChecked: on, checked: on }); s.append(...text); l.append(i, s); return l; };
$('days').append(...days.map((d, i) => { const n = document.createElement('b'); n.textContent = d.getDate(); return choice('day', i, [say(d, { weekday: 'short' }), n], i === 0); }));
$('hours').append(...Object.keys(HOURS).map(h => choice('hour', h, [h], h === hour)));
function slot() {      // Saturdays end at four
  const sat = days[day].getDay() === 6; for (const i of $('hours').querySelectorAll('input')) { i.disabled = sat && HOURS[i.value] > .5; if (i.disabled && i.checked) { $('hours').querySelector('[value="15:00"]').checked = true; hour = '15:00'; } }
  T.dayTo = HOURS[hour]; $('dobook').textContent = `Book ${say(days[day], { weekday: 'short', day: 'numeric', month: 'short' })}, ${hour}`;
}
$('days').onchange = e => { sound.wake(); sound.tick(); day = +e.target.value; slot(); }; $('hours').onchange = e => { sound.wake(); sound.tick(); hour = e.target.value; slot(); }; slot();
function toBook() { sound.wake(); sound.whoosh(true); T.out = state === 'frames' ? NEED * D : 0; g.openTo = 0; parted(); go('book'); $('bookhead').focus({ preventScroll: true }); }
$('tobook').onclick = $('tobook2').onclick = toBook;
$('dobook').onclick = () => { sound.wake(); sound.found(); $('when').textContent = `${say(days[day], { weekday: 'long', day: 'numeric', month: 'long' })} at ${hour}.`; $('bookedhead').textContent = `See you ${say(days[day], { weekday: 'long' })}.`; go('booked'); $('bookedhead').focus({ preventScroll: true }); };
$('rebook').onclick = () => { sound.wake(); go('book'); $('bookhead').focus({ preventScroll: true }); };
$('restart').onclick = () => $('again').onclick();
$('bookback').onclick = () => { sound.wake(); sound.whoosh(false); if (!world.glasses.loaded) return; Object.assign(g, { wear: 0, open: 0, rise: 1, lift: 1 }); go('frames'); $('frameshead').focus({ preventScroll: true }); };

function testFrame(dt, A, tall, s, t, home, R) {
  const f = r => calm ? 1 : 1 - Math.exp(-dt * r), blur = tall ? .017 : .021, seen = tilt;
  if (!tall) home.x = Math.max(home.x, $('slip').offsetWidth / canvas.clientHeight + R * 1.34);      // the slip never covers the lens
  if (g.lift < 1) { glassesFrame(dt, A, tall, s); tilt = seen; }
  s.tilt = tilt = mix(tilt, 0, f(2.2)); s.enamel = INK; s.strip = 1; s.polar = 0; s.cut = 0; s.day = T.day = mix(T.day, state === 'book' || state === 'booked' ? T.dayTo : 0, f(2.6)); s.ring = 0; s.minify = .085;
  if (state === 'test') {
    if (T.auto && now > T.next) show(3 - T.show);
    T.flip = Math.min(1, T.flip + dt / (calm ? .01 : .5)); const a = ease(T.flip); s.flip = Math.max(.02, Math.abs(Math.cos(a * Math.PI)));
    const r = Math.hypot(...left(a < .5 ? T.from : T.show)); T.seen = r; s.in = r * D * .9; s.out = T.out = mix(T.out, blur, f(3));
    const come = 1 - (1 - clamp((t - .35) / (calm ? .01 : 1), 0, 1)) ** 3; s.r = R; s.ring = come > 0 ? 1 : 0; s.x = home.x + (1 - come) * (A - home.x + R * 1.5); s.turn = T.show === 1 ? 0 : Math.PI / 2; if (a < .5) s.turn = Math.PI / 2 - s.turn;
    return clamp(1 - s.in / (.7 * D), .35, .95);
  }
  if (state === 'result' && t < (calm ? .1 : 1.9)) {      // the lens opens over the whole view, as at the start
    const q = clamp(t / (calm ? .1 : 1.9), 0, 1), e = q < .22 ? -.035 * Math.sin(q / .22 * Math.PI) : ((q - .22) / .78) ** 2.4; s.ring = 1; s.out = T.out; s.in = T.seen * D * .9 * Math.max(0, 1 - q * 4); s.minify = .085 * (1 - q);
    s.r = R + e * (Math.hypot(Math.max(home.x, A - home.x), Math.max(home.y, 1 - home.y)) * 1.12 - R); s.turn = Math.max(0, e) * 2; if (q >= .98) T.out = 0; return 1;
  }
  if (state === 'result') T.out = 0; s.out = T.out = T.out < .0004 ? 0 : mix(T.out, 0, f(2.4)); return 1;
}

// --- one frame ---
let slow = 0, frames = 0, prev = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (ms - prev) / 1000 || .016); if (frames++ > 40 && ms - prev < 400) { slow = mix(slow || 16, Math.min(50, ms - prev), .03); if (slow > 19.5) { world.slower(); slow = 16; frames = 0; } } prev = ms; now += dt;
  const b = box(), A = b.width / b.height, tall = world.which() === 'tall', t = now - since, k = 1 - Math.exp(-dt * 14);
  for (const i of [0, 1]) sway[i] = mix(sway[i], calm ? 0 : swayTo[i], 1 - Math.exp(-dt * 4));
  let clearness = 1; const R = tall ? Math.min(.18, A / 2 / 1.33) : Math.min(.315, A * .17), home = { x: world.place(.537, .5)[0], y: tall ? .385 : .47 };
  if (tall) home.x = A / 2;
  const s = { t: calm ? 0 : now, wave: calm ? 0 : 1, sway, out: NEED * D, in: 0, minify: 0, polar: 0, cut: 0, strip: 0, enamel: RED, flash: 0, tilt, ring: 1, turn: 0, ...home, r: R };

  if (state === 'blur') {
    if (auto) { const q = clamp((now - auto.t) / (calm ? .01 : 1.5), 0, 1), to = mix(auto.a, NEED, ease(q)); power(to); if (q === 1) { auto = null; idleAt = now - 1; } }
    if (!held && touched && !auto && now - idleAt > .16) { const near = Math.round(v / .25) * .25; v = mix(v, near, k); if (Math.abs(v - near) < .004 && v !== near) { v = near; label(); } }
    seen = mix(seen, v, 1 - Math.exp(-dt * 26));
    let nudge = 0; if (!touched && !calm) { const p = (t % 4.2) - 1.4; if (p > 0 && p < 1.5) nudge = Math.sin(p / 1.5 * Math.PI) ** 2 * .22; }
    const x = seen + nudge; s.in = Math.abs(NEED - x) * D; s.minify = .085 * x / NEED; s.turn = x * Math.PI / 2;
    $('power').textContent = minus(Math.abs(x - v) < .004 || !touched ? v : x);
    if (touched && !auto && Math.abs(v - NEED) < .055 && Math.abs(seen - NEED) < .06 && now - idleAt > (held ? .5 : .28)) { v = seen = NEED; $('power').textContent = minus(NEED); sound.found(); held = false; go('open'); }
  } else if (state === 'open') {
    const q = clamp(t / (calm ? .4 : 2.1), 0, 1), e = q < .22 ? -.035 * Math.sin(q / .22 * Math.PI) : ((q - .22) / .78) ** 2.4;
    s.r = R + e * (Math.hypot(Math.max(home.x, A - home.x), Math.max(home.y, 1 - home.y)) * 1.12 - R); s.minify = .085 * (1 - q); s.turn = NEED * Math.PI / 2 + Math.max(0, e) * 2.4; s.flash = q < .5 ? Math.sin(q * 2 * Math.PI) : 0;
    if (q === 1) { go('clear'); }
  } else if (state === 'frames' || state === 'worn') {
    const w = glassesFrame(dt, A, tall, s); clearness = mix(.72, 1, w);
  } else if (state === 'test' || state === 'result' || state === 'book' || state === 'booked') {
    clearness = testFrame(dt, A, tall, s, t, home, R);
  } else {
    s.out = 0; s.in = 0; s.ring = 0; s.polar = 1; s.strip = 1; s.enamel = GREEN;
    const wait = calm ? 0 : 1.1; if (state === 'clear' && t > wait) { tilt = calm ? 1 : ease(clamp((t - wait) / 1.7, 0, 1)); }
    if (state === 'polar') tilt = mix(tilt, aim ? clamp((aim[1] - .22) / .33, 0, 1) : 1, calm ? 1 : 1 - Math.exp(-dt * 3.2));      // look up, look down
    s.tilt = tilt; const show = state === 'polar' ? 1 : clamp((t - wait - .9) / .8, 0, 1);
    if (state === 'clear' && show === 1 && tilt === 1) { go('polar'); world.glasses.ready().catch(() => {}); }
    const rest = world.place(...(tall ? [.79, .70] : [.786, .772])); const to = aim ?? rest; rest[0] = clamp(rest[0], 0, A - (tall ? .16 : .22)); if (!tall) rest[1] = Math.min(rest[1], .775); lens ??= [...rest]; if (!aim) lens = [...rest];
    const g = calm ? 1 : 1 - Math.exp(-dt * 11); lens[0] = mix(lens[0], to[0], g); lens[1] = mix(lens[1], to[1], g);
    polSeen = mix(polSeen, pol, calm ? 1 : 1 - Math.exp(-dt * 6)); s.x = lens[0]; s.y = lens[1]; s.turn = polSeen; s.cut = Math.cos(polSeen) ** 2;
    const back = 1 + 1.7 * (show - 1) ** 3 + .7 * (show - 1) ** 2; s.r = (tall ? .125 : .16) * Math.max(.001, back); s.ring = show > 0 ? 1 : 0; if (!show) s.polar = 0;
  }
  now_ = s; music.clear(state === 'blur' ? clamp(1 - s.in / (NEED * D), 0, 1) : clearness); world.draw(s); if (g.lift < 1 && (state === 'frames' || state === 'worn') && world.glasses.loaded) placeTags(b); else $('tags').hidden = true;
  const o = s.r * 1.26 * b.height, st = ring.style; if (state !== 'open') { st.width = st.height = 2 * o + 'px'; st.transform = `translate(${s.x * b.height - o}px, ${s.y * b.height - o}px)`; }
}

try { world = await makeWorld(canvas); } catch (e) { console.error('naer', e); }
if (world) { go('blur'); requestAnimationFrame(frame); window.naer = { g, test: T, better: () => Math.hypot(...left(1)) < Math.hypot(...left(2)) ? 1 : 2, music: music.state, power: x => { power(x); idleAt = now - 1; }, get state() { return state; }, get ms() { return slow; }, get scale() { return world.scale; }, get v() { return v; } }; }
else { go('plain'); }
