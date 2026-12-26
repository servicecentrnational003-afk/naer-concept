import { makeFrames } from './frames.js';
// The view: harbour photo -> scene (word in the sky, moving water) -> eye (blur, lens, ring) -> sun glints as bokeh.
const VS = `#version 300 es
in vec2 a; out vec2 p; void main(){ p = a*.5+.5; gl_Position = vec4(a,0.,1.); }`;

// Everything below works in screen units: x to the right, y down, 1 = canvas height.
export const COMMON = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes; uniform vec4 uFit; uniform vec2 uSway; uniform float uT;
const float TAU = 6.2831853;
vec2 toPhoto(vec2 s){ return uFit.xy + s*uFit.zw; }`;

const SCENE = COMMON + `
in vec2 p; out vec4 o;
uniform sampler2D tPhoto, tMap, tWord; uniform vec4 uWord; uniform float uWave, uDay;
void main(){
  vec2 s = vec2(p.x*uRes.x/uRes.y, 1.-p.y), uv = toPhoto(s);
  float near = texture(tMap, uv).r;
  uv += uSway*(near - .25);
  vec3 m = texture(tMap, uv).rgb;                       // near, water, sky
  float amp = m.g*uWave*(.0004 + .0022*m.r);
  float f = mix(260., 46., m.r);
  uv += amp*vec2(sin(uv.y*f*2.3 + uT*1.3) + .6*sin(uv.x*f*.9 - uT*.9), .8*sin(uv.x*f*.8 + uv.y*f*1.7 - uT*1.6));
  vec3 c = pow(texture(tPhoto, uv).rgb, vec3(2.2));
  vec2 w = (uv - uWord.xy)/uWord.zw;
  vec2 k = (w.x>0. && w.x<1. && w.y>0. && w.y<1.) ? texture(tWord, w).rg : vec2(0.);
  float sky = m.b;
  c = mix(c, mix(vec3(1.), c, .02 + .10*w.y), k.r*sky);
  if (uDay != 0.) {                                     // the hour that is being booked: cool morning, low evening sun
    float e = max(uDay, 0.), low = smoothstep(.05, .42, uv.y);
    c *= mix(vec3(1.), vec3(.84,.97,1.12), max(-uDay, 0.)); c *= mix(vec3(1.), mix(vec3(1.14,.72,.44), vec3(.86,.62,.66), m.g), e*(1. - .55*sky)); c = mix(c, c*vec3(1.35,.62,.50) + vec3(.42,.13,.03)*low, e*sky*.85);
    c += vec3(.30,.11,.02)*e*(1. - sky)*smoothstep(.0,.6,uv.x)*.16;
  }
  float l = min(c.r, min(c.g, c.b));
  c *= 1. + 1.6*smoothstep(.72, .95, l)*(1. - sky);   // light sources bloom when out of focus
  o = vec4(c, m.r);
}`;

const BLUR = COMMON + `
in vec2 p; out vec4 o; uniform sampler2D tScene; uniform float uR;
void main(){
  float r = uR*(1. - .5*textureLod(tScene, p, 0.).a), px = r*uRes.y, lod = max(0., log2(px*2.2/sqrt(56.))), a = 0.; vec3 c = vec3(0.);
  for (int i=0;i<56;i++){ float q = sqrt((float(i)+.5)/56.); a += 2.3999632; c += textureLod(tScene, p + q*r*vec2(cos(a)*uRes.y/uRes.x, sin(a)), lod).rgb; }
  o = vec4(c/56., 1.);
}`;

const EYE = COMMON + `
in vec2 p; out vec4 o;
uniform sampler2D tScene, tClear, tMap, tStrip, tOut, tIn;
uniform vec4 uLens;       // centre x, y, radius, 1 = ring is drawn
uniform vec4 uBlur;       // outside, inside (screen units), minify, polariser on
uniform float uTurn, uPol, uFlash; uniform vec3 uEnamel;
uniform vec2 uFlip;       // the lens turning over: squeeze across its axis, 1 = flat towards you
vec2 flipped(vec2 q){ vec2 h = vec2(.7071,-.7071); return q + h*dot(q,h)*(1./max(uFlip.x,.02) - 1.); }
vec2 uvOf(vec2 s){ return vec2(s.x*uRes.y/uRes.x, 1.-s.y); }
vec3 outside(vec2 s){ return uBlur.x*uRes.y < .6 ? textureLod(tScene, uvOf(s), 0.).rgb : texture(tOut, uvOf(s)).rgb; }
vec3 scene(vec2 s, float r){
  vec2 uv = uvOf(s); vec4 t = textureLod(tScene, uv, 0.); float px = r*uRes.y;
  if (px < .6) return t.rgb;
  float lo = smoothstep(7., 11., px); if (lo == 1.) return texture(tIn, uv).rgb;
  r *= 1. - .5*t.a; float lod = max(0., log2(r*uRes.y*2.2/sqrt(22.))), a = 0.; vec3 c = vec3(0.);
  for (int i=0;i<22;i++){ float q = sqrt((float(i)+.5)/22.); a += 2.3999632; c += textureLod(tScene, uv + q*r*vec2(cos(a)*uRes.y/uRes.x, sin(a)), lod).rgb; }
  return mix(c/22., texture(tIn, uv).rgb, lo);
}
vec3 env(vec2 d){ return textureLod(tScene, clamp(vec2(.5) + d*vec2(.42,-.46), .02, .98), 6.).rgb; }
float ss(float a, float b, float x){ return smoothstep(a,b,x); }
void main(){
  vec2 s = vec2(p.x*uRes.x/uRes.y, 1.-p.y);
  vec2 flat_ = (s - uLens.xy)/uLens.z, q = uFlip.x < 1. ? flipped(flat_) : flat_; float d = length(q), px = 1.3/(uLens.z*uRes.y*max(uFlip.x, .1));
  vec2 n = d > 0. ? q/d : vec2(0.);
  vec3 c;
  float inside = uLens.w*(1. - ss(1.-px, 1.+px, d));
  if (inside > 0.){
    float e = d*d*d*d*d*d, k = uBlur.z*(1. + 1.6*e) + .10*e*e;
    vec2 at = uLens.xy + flat_*uLens.z*(1. + k);
    float r = uBlur.y;
    if (d > .8){ float z = (d-.8)*.05*uLens.z;            // colour fringe towards the edge
      c = vec3(scene(at + n*z, r).r, scene(at, r).g, scene(at - n*z, r).b); }
    else c = scene(at, r);
    if (uBlur.w > 0.){
      vec2 uv = toPhoto(at); vec3 m = texture(tMap, uv).rgb;
      vec3 wet = pow(texture(tClear, uv + uSway*(m.r-.25) + m.g*.0012*sin(uv.yx*60. + uT*vec2(1.1,1.4))).rgb, vec3(2.2));
      float water = ss(uFit.x*0. + .0, .02, m.r);
      vec3 pol = mix(c, wet, water);
      pol = mix(pol, pow(pol, vec3(1.18))*.96, m.b);      // a polariser also deepens the sky
      c = mix(c, mix(c, pol, uPol)*mix(vec3(1.), vec3(.93,.98,.95), uBlur.w), uBlur.w);
    }
    c *= mix(1., .72, ss(.86, 1., d));
    float g = ss(.22, 0., abs(dot(q, normalize(vec2(.8,1.))) + .62))*ss(1., .75, d);
    c += env(vec2(-.5,-.9))*.10*g + vec3(1.)*.10*ss(.03,0.,abs(d-.955))*ss(-.2,.9,dot(n,normalize(vec2(-.6,-.8))));
  }
  if (inside < 1.){
    vec3 b = outside(s);
    if (uLens.w > 0.){
      float sh = length(q - vec2(.03,.075));               // the ring's shadow
      b *= 1. - .42*uLens.w*ss(1.52, 1.12, sh);
      float th = atan(n.x, -n.y) - uTurn;                   // clockwise from the top, turning with the ring
      vec2 light = normalize(vec2(-.55,-.83)); float lit = dot(n, light);
      vec3 ring = vec3(0.);
      if (d < 1.045){ float h = (d-1.)/.045; float z = cos(h*3.1416);
        ring = env(-n*z*.9)*.9 + pow(max(-lit*z,0.),12.)*1.6; ring = mix(ring, vec3(dot(ring,vec3(.33))), .55)*.85; }
      else if (d < 1.185){ float v = (d-1.045)/.14;
        float e = ss(.0,.10,v)*ss(1.,.90,v);
        vec3 base = pow(uEnamel, vec3(2.2))*(.62 + .38*lit);
        float ink = textureGrad(tStrip, vec2(fract(th/TAU), v), vec2(dFdx(q.x), dFdx(q.y))*.16, vec2(dFdy(q.x), dFdy(q.y))*.16).r;
        base = mix(base, vec3(.96), ink);
        ring = base*(.45+.55*e) + env(n*(.35 + .5*(v-.5)))*.07 + pow(max(lit,0.),26.)*.55*ss(.25,.6,v)*ss(.95,.6,v); }
      else { float v = (d-1.185)/.075, z = (v-.5)*2.;      // knurled grip
        float ridge = sin(th*132.); vec2 t = vec2(-n.y, n.x);
        vec2 nn = n*z*.95 + t*ridge*.75*(1.-z*z);
        float sp = pow(max(dot(nn, light),0.), 5.);
        ring = env(nn*.95); ring = mix(ring, vec3(dot(ring,vec3(.33))), .6)*(.55+.45*(1.-abs(z))) + sp*.9; ring *= .72 + .28*ss(-1.,.2,ridge); }
      ring *= 1. + uFlash*1.4*pow(max(0., cos(atan(n.x,-n.y) - uFlash*9.)), 24.);
      float a = uLens.w*(1. - ss(1.26-px, 1.26+px, d));
      b = mix(b, ring, a);
      vec2 tr = q - vec2(0.,-1.315); float tri = max(abs(tr.x)*.87 + tr.y*.5, -tr.y) - .042;   // index mark
      b = mix(b, vec3(1.,.565,.01), uLens.w*(1.-ss(-px,px,tri)));
    }
    c = mix(b, c, inside);
  }
  c = pow(clamp(c,0.,1.), vec3(1./2.2));
  o = vec4(c + (fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/255., 1.);
}`;

const GLINT_VS = COMMON + `
in vec2 a; in vec3 g; uniform vec4 uLens, uBlur; uniform float uIn; out vec2 q; out vec2 s; out float r; out float v;
float h(float x){ return fract(sin(x*127.1)*43758.5); }
void main(){
  float near = clamp((g.y-.5)*2.,0.,1.);
  s = (g.xy - uSway*(near-.25) - uFit.xy)/uFit.zw;
  if (uIn > .5) s = uLens.xy + (s - uLens.xy)/(1. + uBlur.z);
  float b = (uIn > .5 ? uBlur.y : uBlur.x)*(1. - .5*near), id = float(gl_InstanceID);
  float tw = .5 + .5*sin(uT*(1.6 + 3.*h(id)) + 40.*h(id+7.)); tw = .15 + tw*tw*tw;
  r = max(b, (5. + 11.*g.z)/1000.*(.4+tw));
  v = tw*(.35 + g.z)*(uIn > .5 ? 1. - uBlur.w : 1.);
  q = a; vec2 at = s + a*r;
  gl_Position = vec4(at.x*uRes.y/uRes.x*2.-1., 1.-at.y*2., 0., 1.); s = at;
}`;
const GLINT_FS = COMMON + `
in vec2 q; in vec2 s; in float r; in float v; out vec4 o; uniform vec4 uLens; uniform float uIn;
uniform vec2 uFlip;       // the lens turning over: squeeze across its axis, 1 = flat towards you
vec2 flipped(vec2 q){ vec2 h = vec2(.7071,-.7071); return q + h*dot(q,h)*(1./max(uFlip.x,.02) - 1.); }
void main(){
  float d = length(q), l = length(flipped(s - uLens.xy))/uLens.z;
  if (uLens.w > 0. && (uIn > .5 ? l > .995 : l < 1.262)) discard;
  float px = 1.5/(r*uRes.y), big = smoothstep(.006, .016, r);
  float disc = (1. - smoothstep(1.-px*2., 1., d))*(.62 + .5*d*d*d*d);
  float star = exp(-d*d*26.) + .55*(exp(-abs(q.x)*34.)*exp(-q.y*q.y*7.) + exp(-abs(q.y)*34.)*exp(-q.x*q.x*7.));
  star *= 1. - smoothstep(.7, 1., d);
  float a = mix(star*1.1, disc*min(.5, .00007/(r*r) + .055), big)*v;
  o = vec4(vec3(1.,.97,.90)*a, 0.);
}`;

const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

function drawWord() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 640;
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 640); x.fillStyle = '#fff'; x.letterSpacing = '-14px';
  x.font = '700 800px "Familjen Grotesk", sans-serif'; const m = x.measureText('Nær'), k = Math.min(1990 / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft), 600 / m.actualBoundingBoxAscent);
  x.translate(1024, 622); x.scale(k * 1.0, k); x.fillText('Nær', -(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, 0);
  return c;
}

function drawStrip(labels, minor) {
  const c = document.createElement('canvas'); c.width = 4096; c.height = 160;
  const x = c.getContext('2d'), n = labels.length; x.fillStyle = '#000'; x.fillRect(0, 0, 4096, 160); x.fillStyle = '#fff';
  x.font = '700 88px "Familjen Grotesk", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const u = ((n - i) % n) / n * 4096;                                   // clockwise turn brings the next one up
    for (const s of [0, 4096]) {
      // the strip is read from the inside out, so it is drawn upside down
      x.save(); x.translate(u + s, 88); x.scale(.56, -1); x.fillText(labels[i], 0, 0); x.restore();
      x.fillRect(u + s - 2.5, 10, 5, 34);
      for (let k = 1; k < minor; k++) x.fillRect(u + s - k / minor * 4096 / n - 1.5, 10, 3, 18);
    }
  }
  return c;
}

export async function makeWorld(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const prog = (vs, fs) => {
    const P = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(P, h); }
    gl.bindAttribLocation(P, 0, 'a'); gl.bindAttribLocation(P, 1, 'g'); gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P));
    const u = {}, n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(P, i); u[a.name] = gl.getUniformLocation(P, a.name); }
    return { P, u };
  };
  const pScene = prog(VS, SCENE), pBlur = prog(VS, BLUR), pEye = prog(VS, EYE), pGlint = prog(GLINT_VS, GLINT_FS);
  const tex = (src, wrap = gl.CLAMP_TO_EDGE) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  };
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const glintBuf = gl.createBuffer();

  await document.fonts.load('700 74px "Familjen Grotesk"', '0.25°');
  const tWord = tex(drawWord());
  const strips = [
    tex(drawStrip(Array.from({ length: 16 }, (_, i) => i ? (i / 4).toFixed(2) : '0'), 5), gl.REPEAT),
    tex(drawStrip(Array.from({ length: 12 }, (_, i) => i * 30 + '°'), 6), gl.REPEAT)];

  const SETS = {
    wide: { photo: 'harbour', w: 1672, h: 1131, focus: [.5, .24], word: [.215, .097, .60, .60 * 1672 / 1131 * 640 / 2048] },
    tall: { photo: 'tall', w: 941, h: 1672, focus: [.8, .5], word: [.195, .285, .72, .72 * 941 / 1672 * 640 / 2048] },
  };
  const ready = {}, busy = {};
  const fetchSet = k => busy[k] ??= (async () => {
    const s = SETS[k], [a, b, m, g] = await Promise.all([load(`img/${s.photo}.webp`), load(`img/${s.photo}-clear.webp`), load(`img/${s.photo}-map.webp`), fetch(`img/${s.photo}-glints.json`).then(r => r.json())]);
    ready[k] = { ...s, tPhoto: tex(a), tClear: tex(b), tMap: tex(m), glints: new Float32Array(g.flat()), count: g.length };
  })();

  const small = [0, 1].map(() => ({})); let w3, h3;
  const bind = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); };
  const glasses = makeFrames(gl, { prog, COMMON, bind, quad });
  let W = 0, H = 0, scale = Math.min(devicePixelRatio || 1, 1.5), rt, fb, set, last;
  function size() {
    const w = Math.max(2, Math.round(canvas.clientWidth * scale)), h = Math.max(2, Math.round(canvas.clientHeight * scale));
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h;
    gl.deleteTexture(rt); gl.deleteFramebuffer(fb); rt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, rt);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rt, 0);
    w3 = Math.max(2, Math.round(w / h * 340)); h3 = 340; if (h < 340) { w3 = w; h3 = h; }
    for (const q of small) { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); q.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, q.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w3, h3);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      q.f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.t, 0); }
  }
  const which = () => canvas.clientWidth / canvas.clientHeight < .8 ? 'tall' : 'wide';
  let tilt = 0;
  function fit() {                       // screen units -> photo coordinates, like object-fit: cover
    const A = W / H, B = set.w / set.h, z = 1.02;
    const w = (A > B ? 1 : A / B) / z, h = (A > B ? B / A : 1) / z;
    const y = (1 - h) * set.focus[1], down = set.h > set.w ? .22 : Math.max(y, .917 - h);   // after the reveal the view tilts down to the water
    return [(1 - w) * set.focus[0], y + (down - y) * tilt, w / A, h];
  }

  function draw(s) {
    size(); const k = which(); if (!ready[k]) { fetchSet(k); if (!set) return; } else set = ready[k];
    tilt = s.tilt; const f = fit(), sway = [s.sway[0] * .006, s.sway[1] * .006];
    const common = u => { gl.uniform2f(u.uRes, W, H); gl.uniform4fv(u.uFit, f); gl.uniform2fv(u.uSway, sway); gl.uniform1f(u.uT, s.t); };
    gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.disableVertexAttribArray(1);
    gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.useProgram(pScene.P); let u = pScene.u; common(u);
    bind(0, set.tPhoto, u.tPhoto); bind(1, set.tMap, u.tMap); bind(2, tWord, u.tWord); gl.uniform4fv(u.uWord, set.word); gl.uniform1f(u.uWave, s.wave); gl.uniform1f(u.uDay, s.day ?? 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rt); gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(pBlur.P); common(pBlur.u); bind(0, rt, pBlur.u.tScene); gl.viewport(0, 0, w3, h3);
    [s.out, s.in].forEach((v, i) => { if (v * H < (i ? 6 : .6)) return; gl.bindFramebuffer(gl.FRAMEBUFFER, small[i].f); gl.uniform1f(pBlur.u.uR, v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); });
    gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pEye.P); u = pEye.u; common(u);
    bind(0, rt, u.tScene); bind(1, set.tClear, u.tClear); bind(2, set.tMap, u.tMap); bind(3, strips[s.strip], u.tStrip); bind(4, small[0].t, u.tOut); bind(5, small[1].t, u.tIn);
    const lens = [s.x, s.y, s.r, s.ring], blur = [s.out, s.in, s.minify, s.polar];
    gl.uniform4fv(u.uLens, lens); gl.uniform4fv(u.uBlur, blur); gl.uniform1f(u.uTurn, s.turn); gl.uniform1f(u.uPol, s.cut); gl.uniform1f(u.uFlash, s.flash); gl.uniform3fv(u.uEnamel, s.enamel); gl.uniform2f(u.uFlip, s.flip ?? 1, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // glints
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(pGlint.P); u = pGlint.u; common(u);
    gl.bindBuffer(gl.ARRAY_BUFFER, glintBuf); if (last !== set) { gl.bufferData(gl.ARRAY_BUFFER, set.glints, gl.STATIC_DRAW); last = set; }
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    gl.uniform4fv(u.uLens, lens); gl.uniform4fv(u.uBlur, [blur[0], blur[1], blur[2], s.polar * s.cut]); gl.uniform2f(u.uFlip, s.flip ?? 1, 0);
    for (const i of s.ring > 0 ? [0, 1] : [0]) { gl.uniform1f(u.uIn, i); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, set.count); }
    gl.vertexAttribDivisor(1, 0); gl.disable(gl.BLEND);
    if (s.glasses) glasses.draw(s.glasses, set, common, { W, H, scene: rt, out: s.out * H < .6 ? rt : small[0].t });
  }
  // where a point of the photo is on the screen, in screen units
  const place = (x, y) => { const f = fit(); return [(x - f[0]) / f[2], (y - f[1]) / f[3]]; };
  await fetchSet(which()); set = ready[which()]; size();
  return { draw, glasses, place, which, slower() { if (scale > .8) { scale = Math.max(.8, scale * .85); W = 0; return true; } }, get scale() { return scale; } };
}
