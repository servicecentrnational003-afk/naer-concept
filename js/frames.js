// The frames scene is made of photographs: every part of one real-looking pair, cut out (tools/cut.py) and moved by itself.
// Parts live in the pixels of the photo; `lay` puts those pixels on the screen (x right, y down, 1 = screen height).
export const COLOURS = {          // which photo, then how the red one is redyed: dark, light, contrast, see-through
  towel: { photo: 'red' }, tortoise: { photo: 'tortoise' },
  mug: { photo: 'red', dark: [.60, .27, .0], light: [1, .77, .10], bend: .62 }, copper: { photo: 'red', dark: [.0, .13, .09], light: [.08, .66, .47], bend: .8 },
  ink: { photo: 'red', dark: [.012, .03, .075], light: [.09, .20, .42], bend: .95 }, crystal: { photo: 'red', dark: [.60, .66, .70], light: [1, 1, 1], bend: .5, thru: .85 },
};
const VS = COMMON => COMMON + `
layout(location=0) in vec2 a; uniform vec4 uBox, uAt; uniform mat3 uM; uniform vec3 uLay; out vec2 vT, vQ, vP;
void main(){ vec2 q = a*.5+.5; vec2 p = (uM*vec3(uBox.xy + q*uBox.zw, 1.)).xy; vP = uBox.xy + q*uBox.zw; vT = uAt.xy + q*uAt.zw; vQ = a;
  vec2 s = uLay.xy + p*uLay.z; gl_Position = vec4(s.x*uRes.y/uRes.x*2.-1., 1.-s.y*2., 0., 1.); }`;
const FS = COMMON => COMMON + `
in vec2 vT, vQ, vP; out vec4 o; uniform sampler2D tA, tB, tScene, tOut, tClear, tMap; uniform int uKind;
uniform vec4 uDarkA, uLightA, uDarkB, uLightB; uniform float uSteel, uWipe, uGlow, uFade, uLod, uSun, uShine, uSharp;
vec3 dye(vec4 t, vec4 dark, vec4 light, vec2 uv){
  vec3 c = t.rgb/max(t.a, .004); if (dark.w < 0. || uSteel > .5) return c;                       // the photo's own colour
  float s = min(c.r, min(c.g, c.b)), sat = (c.r - s)/(c.r + .03), v = pow(clamp((c.r - s)/.62, 0., 1.), dark.w);
  vec3 b = mix(dark.rgb, light.rgb, v); b = mix(b, pow(texture(tOut, uv).rgb, vec3(1./2.2))*mix(.62, 1.04, v), light.w) + s*mix(.85, .55, light.w);
  return mix(c, b, smoothstep(.04, .24, sat));
}
vec3 look(vec2 at){
  vec3 c = textureLod(tScene, at, 0.).rgb; vec2 s = vec2(at.x*uRes.x/uRes.y, 1.-at.y), q = toPhoto(s); vec3 m = texture(tMap, q).rgb;
  if (uSun > 0.) { vec3 wet = pow(texture(tClear, q + uSway*(m.r-.25) + m.g*.0012*sin(q.yx*60. + uT*vec2(1.1,1.4))).rgb, vec3(2.2));
    c = mix(c, pow(mix(c, wet, smoothstep(0.,.02,m.r)), vec3(1.10))*vec3(.40,.345,.25), uSun); }
  return c;
}
void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  if (uKind == 0) {                                      // the sharp world inside a lens
    float d = length(vQ), px = fwidth(d); vec2 bend = vQ*pow(d, 5.)*.012*uSharp; float a = 1.-smoothstep(1.-px*1.5, 1., d); if (a <= 0.) discard;
    vec3 c = look(uv + bend*vec2(uRes.y/uRes.x, -1.));
    float band = vQ.x*.75 - vQ.y*.55 + uShine; c += vec3(.8,.92,1.)*(smoothstep(.0,.05,band)*smoothstep(.34,.26,band)*.085 + smoothstep(.42,.45,band)*smoothstep(.54,.50,band)*.05);
    o = vec4(pow(clamp(c,0.,1.), vec3(1./2.2)), 1.)*a*uFade;
  } else if (uKind == 1) {                               // a part
    vec4 A = texture(tA, vT, uLod), B = texture(tB, vT, uLod); float edge = vP.x*.9 + vP.y*.3 - uWipe, w = smoothstep(-30., 30., edge);      // the new colour runs across
    vec4 t = mix(B, A, w); if (t.a < .004) discard; vec3 c = mix(dye(B, uDarkB, uLightB, uv), dye(A, uDarkA, uLightA, uv), w);
    c += exp(-abs(edge)/60.)*uGlow*.7; o = vec4(clamp(c,0.,1.), 1.)*t.a*uFade;
  } else if (uKind == 2) {                               // edges and highlights of the loose glass
    float g = texture(tA, vT).r; o = vec4(vec3(.95,.98,1.)*min(g*1.5, 1.), g*.5)*uFade;
  } else {                                               // both lenses of the pair that is worn
    float a = texture(tA, vT, uLod*.8).r; if (a < .004) discard; o = vec4(pow(clamp(look(uv),0.,1.), vec3(1./2.2)), 1.)*a*uFade;
  }
}`;
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const LATE = { lens: 0, screw: .08, hinge: .16, temple: .20, core: .42, front: 0 }, DEEP = { lens: 2.4, front: .6, hinge: -.5, screw: -.3, temple: -1.5, core: -2.1 };

export function makeFrames(gl, { prog, COMMON, bind, quad }) {
  const P = prog(VS(COMMON), FS(COMMON)), T = {}; let D, busy, lay = [0, 0, 1], now;
  const tex = i => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const ready = () => busy ??= Promise.all(['frame-red', 'frame-tortoise', 'worn-red', 'worn-tortoise', 'worn-lens', 'glass'].map(async k => { const i = await load(`img/${k}.webp`); T[k] = tex(i); })).then(async () => { D = await (await fetch('img/frame.json')).json(); return true; });
  const kind = k => k.replace(/[LR]$/, '');
  // matrix of a part in photo pixels: from its place in the assembled pair to its place in the air
  function pose(k, g) {
    const e = ease((g.open * 1.42 - LATE[kind(k)])), b = D.parts[k]?.box, side = k.endsWith('L') ? 'L' : 'R', sw = (now.swing[0] * 34) * (DEEP[kind(k)] ?? 0) * (.35 + .65 * g.open), sh = (now.swing[1] * 22) * (DEEP[kind(k)] ?? 0) * (.35 + .65 * g.open);
    const n = 'LRfhstc'.indexOf(kind(k)[0]) + (side === 'L' ? 3 : 0), bob = e * Math.sin(now.t * .9 + n * 1.7) * 5; let m = [1, 0, 0, 1, 0, 0], a = 1;
    const about = (cx, cy, s, dx, dy) => [s, 0, 0, s, cx - s * cx + dx, cy - s * cy + dy];
    if (kind(k) === 'temple' || kind(k) === 'core') { const h = D.home['temple' + side], q = 1 - e; m = [1 + (h[0][0] - 1) * q, h[1][0] * q, h[0][1] * q, 1 + (h[1][1] - 1) * q, h[0][2] * q, h[1][2] * q];
      if (kind(k) === 'core') { const f = ease((g.open * 1.42 - .20)), t = pose('temple' + side, g).m, lift = 1 - e; m = [...t]; m[4] -= sw * 0; m[5] += lift * (side === 'L' ? 160 : 205); a = Math.min(1, f * 3) * Math.min(1, e * 6); } }
    if (kind(k) === 'hinge') { m = about(b[0] + b[2] / 2, b[1] + b[3] / 2, mix(.7, 1, e), (1 - e) * (side === 'L' ? -20 : -95), (1 - e) * (side === 'L' ? 95 : 18)); a = Math.min(1, e * 5); }
    if (kind(k) === 'screw') { const h = pose('hinge' + side, g).m; m = about(b[0] + b[2] / 2, b[1] + b[3] / 2, 1, (1 - e) * (side === 'L' ? -20 : -95), (1 - e) * (side === 'L' ? 190 : 130)); a = Math.min(1, e * 4); void h; }
    m[4] += sw; m[5] += sh + bob; return { m, a, e };
  }
  function lens(i, g) { const L = D.lens[i], e = ease(g.open * 1.42), s = mix(.935, 1, e), sw = now.swing[0] * 34 * mix(.6, DEEP.lens, e) * (.35 + .65 * g.open), sh = now.swing[1] * 22 * mix(.6, DEEP.lens, e) * (.35 + .65 * g.open); return { x: mix(L.home[0], L.c[0], e) + sw, y: mix(L.home[1], L.c[1], e) + sh + e * Math.sin(now.t * .9 + i * 2) * 5, s, e, L }; }
  function draw(g, set, common, t) {
    if (!D) { ready(); return; } now = g; lay = g.lay; const u = P.u; gl.useProgram(P.P); common(u); gl.viewport(0, 0, t.W, t.H);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.disableVertexAttribArray(1); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    bind(2, t.scene, u.tScene); bind(3, t.out, u.tOut); bind(4, set.tClear, u.tClear); bind(5, set.tMap, u.tMap);
    const [A, B] = [COLOURS[g.old], COLOURS[g.colour]]; for (const [c, k] of [[A, 'A'], [B, 'B']]) { gl.uniform4f(u['uDark' + k], ...(c.dark ?? [0, 0, 0]), c.dark ? c.bend : -1); gl.uniform4f(u['uLight' + k], ...(c.light ?? [0, 0, 0]), c.thru ?? 0); }
    gl.uniform1f(u.uGlow, g.glow); gl.uniform1f(u.uSun, g.sun); gl.uniform1f(u.uSharp, 1); gl.uniform1f(u.uShine, .15 + now.swing[0] * .9 - now.swing[1] * .3);
    const put = (kind, box, at, m, a, lod = 0) => { gl.uniform1i(u.uKind, kind); gl.uniform4fv(u.uBox, box); gl.uniform4fv(u.uAt, at); gl.uniformMatrix3fv(u.uM, false, [m[0], m[1], 0, m[2], m[3], 0, m[4], m[5], 1]); gl.uniform1f(u.uFade, a); gl.uniform1f(u.uLod, lod); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    if (g.hand) {
      gl.uniform3fv(u.uLay, lay); gl.uniform1f(u.uWipe, mix(150, 2800, g.wipe)); bind(0, T['frame-' + A.photo], u.tA); bind(1, T['frame-' + B.photo], u.tB);
      for (const i of [0, 1]) { const l = lens(i, g), r = l.L.turn * Math.PI / 180, C = Math.cos(r), S = Math.sin(r), [w, h] = l.L.axes; put(0, [-w / 2, -h / 2, w, h], [0, 0, 1, 1], [C * l.s, S * l.s, -S * l.s, C * l.s, l.x, l.y], 1); }
      const part = k => { const q = D.parts[k], p = pose(k, g); gl.uniform1f(u.uSteel, /core|screw|hinge/.test(k) ? 1 : 0); if (p.a > 0) put(1, q.box, [q.at[0] / D.atlas[0], q.at[1] / D.atlas[1], q.at[2] / D.atlas[0], q.at[3] / D.atlas[1]], p.m, p.a, g.near ?? 0); };
      ['coreL', 'coreR', 'screwL', 'screwR', 'hingeL', 'hingeR', 'templeL', 'templeR', 'front'].forEach(part);
      const e = ease(g.open * 1.42); if (e > .02) { const l = [lens(0, g), lens(1, g)], G = D.glass; bind(0, T.glass, u.tA); for (const [i, x0, x1] of [[0, 130, 706], [1, 706, 1390]]) put(2, [x0, G[1], x1 - x0, G[3]], [(x0 - G[0]) / G[2], 0, (x1 - x0) / G[2], 1], [1, 0, 0, 1, l[i].x - l[i].L.c[0], l[i].y - l[i].L.c[1]], Math.min(1, e * 1.5)); }
    }
    if (g.face) {
      const F = [0, 0, D.w, D.h], I = [1, 0, 0, 1, 0, 0]; gl.uniform1f(u.uSteel, 0); gl.uniform3fv(u.uLay, g.face.lay); gl.uniform1f(u.uWipe, 9e3); bind(0, T['worn-lens'], u.tA); put(3, F, [0, 0, 1, 1], I, 1, g.face.lod); bind(0, T['worn-' + B.photo], u.tA); bind(1, T['worn-' + B.photo], u.tB); gl.uniform1f(u.uGlow, 0); put(1, F, [0, 0, 1, 1], I, 1, g.face.lod);
    }
    gl.disable(gl.BLEND);
  }
  const SPOT = { lensL: g => { const l = lens(1, g); return [l.x - 60, l.y - 300]; }, front: () => [905, 640], screwR: () => [1825, 612], hingeL: () => [425, 440], coreR: () => [2330, 372], templeL: () => [1492, 392] };
  function spot(k) { let p = SPOT[k](now); if (k !== 'lensL') { const m = pose(k, now).m; p = [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]; } return [lay[0] + p[0] * lay[2], lay[1] + p[1] * lay[2]]; }
  return { draw, spot, ready, get loaded() { return !!D; } };
}
