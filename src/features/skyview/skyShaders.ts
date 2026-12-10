/**
 * The night sky's shaders (skyview.md §3.6). Everything sits on a sphere of radius SKY_R around the camera (the group
 * follows the camera, so the sky has no parallax), and every vertex shader puts its point on the far plane
 * (`gl_Position.z = gl_Position.w`, Sky.tsx's trick). The materials are transparent with depth test on and depth write
 * off, so they draw only where nothing opaque has (the sky), after the world.
 *
 * Colours arrive as linear uniforms (THREE.Color does the sRGB conversion); the composer's chain tone-maps after bloom,
 * so stars brighter than 1 bloom into a soft halo.
 */

/** The sky sphere's radius: anything past the near plane (1.0 at the telescope) and inside the far one. */
export const SKY_R = 100
/** Line groups the shader has windows for; later groups share the last one. */
export const MAX_GROUPS = 12

const FAR = /* glsl */ `
  gl_Position.z = gl_Position.w; // always at the far plane
`

// ---- the night dome --------------------------------------------------------------------------------------------------

export const domeVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  ${FAR}
}`

export const domeFrag = /* glsl */ `
uniform float uNight;
uniform float uMilky;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uWarm;
uniform vec3 uMilkyCol;
uniform vec3 uMilkyN;
varying vec3 vDir;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), f.x), f.y);
  float b = mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), f.x), f.y);
  return mix(a, b, f.z);
}
float fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.875;
}

void main() {
  vec3 d = normalize(vDir);
  float el = asin(clamp(d.y, -1.0, 1.0));
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.5));
  // airglow: a faint green-blue band low on the sky
  float ag = smoothstep(0.03, 0.07, el) * (1.0 - smoothstep(0.14, 0.24, el));
  col += vec3(0.0, 0.016, 0.012) * ag;
  // the tree's lights warming the eastern horizon, within ±25° of east
  float east = max(0.0, d.x / max(1e-4, length(d.xz)));
  col += uWarm * smoothstep(0.906, 1.0, east) * (1.0 - smoothstep(0.0, 0.24, el)) * 0.5;
  // the Milky Way: a Gaussian band 8° wide, clumped, with a dark rift down it
  float dist = asin(clamp(dot(d, uMilkyN), -1.0, 1.0));
  float band = exp(-dist * dist / 0.039);
  if (band > 0.02 && uMilky > 0.0) {
    float clumps = fbm3(d * 7.0);
    float rift = smoothstep(0.55, 0.72, fbm3(d * 11.0 + 7.3)) * smoothstep(0.35, 0.8, band);
    col += uMilkyCol * band * (0.35 + 0.95 * clumps) * (1.0 - 0.75 * rift) * uMilky * smoothstep(0.0, 0.17, el);
  }
  // a little dither against banding in the dark gradient
  col += (hash13(vec3(gl_FragCoord.xy, 3.7)) - 0.5) * (1.5 / 255.0);
  gl_FragColor = vec4(max(col, vec3(0.0)), uNight);
  #include <colorspace_fragment>
}`

// ---- stars (the field and the portrait) ------------------------------------------------------------------------------

export const starVert = /* glsl */ `
attribute vec4 aProps; // intensity, size px, reveal zoom, reveal rank
attribute vec3 aCol;
attribute vec2 aHash;
#ifdef WINK
attribute vec4 aWink;  // the star's direction with the lid closed (its own off the lid), and 1 on the eye's centre star
uniform float uWink;   // 0 open, 1 closed
#endif
uniform float uTime;
uniform float uZoom;
uniform float uPx;      // CSS px to device px, times the sprite's margin
uniform float uReveal;  // 0..1.15: ranks below it are lit
uniform float uNight;
uniform float uTwinkle;
varying vec3 vCol;
varying float vI;
void main() {
  vec3 d = normalize(position);
  #ifdef WINK
  d = normalize(mix(d, aWink.xyz, uWink));
  #endif
  float el = asin(clamp(d.y, -1.0, 1.0));
  float tw = 1.0 + uTwinkle * sin(uTime * (2.1 + 3.7 * aHash.x) + 6.2832 * aHash.y) * (0.4 + 0.6 * (1.0 - max(el, 0.0) / 1.5708));
  float ext = smoothstep(0.0, 0.2094, el);
  float zr = aProps.z;
  float vis = zr <= 1.001 ? 1.0 : smoothstep(zr, zr * 1.25, uZoom);
  float rev = smoothstep(aProps.w, aProps.w + 0.15, uReveal);
  vI = aProps.x * tw * ext * vis * rev * uNight;
  #ifdef WINK
  vI *= 1.0 - 0.7 * uWink * aWink.w; // the eye's own star dims to 30% as it closes
  #endif
  vCol = aCol;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(d * ${SKY_R.toFixed(1)}, 1.0);
  ${FAR}
  gl_PointSize = vI < 0.004 ? 0.0 : aProps.y * uPx * pow(uZoom, 0.35);
}`

export const starFrag = /* glsl */ `
varying vec3 vCol;
varying float vI;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  // a tight core and a soft skirt
  float k = exp(-r2 * 7.0) + 0.12 * (1.0 - r2);
  gl_FragColor = vec4(vCol * vI * k, 1.0);
  #include <colorspace_fragment>
}`

// ---- the constellation lines: quads widened in screen space ------------------------------------------------------------

export const lineVert = /* glsl */ `
attribute vec3 aB;      // the far end's direction (position is the near end's)
attribute vec2 aCorner; // along 0..1, side −1..1
attribute vec3 aSeg;    // group index, start within the group (0..1), length within the group (0..1)
uniform vec2 uRes;      // drawing-buffer px
uniform float uHalf;    // half the quad's width, device px (the line plus its soft edge)
uniform float uT;
uniform vec2 uWin[${MAX_GROUPS}];
#ifdef WINK
attribute vec3 aWa;     // both ends with the lid closed (their own off the lid)
attribute vec3 aWb;
uniform float uWink;
#endif
varying float vAlong;
varying float vSide;
varying float vProg;
varying float vFresh;
void main() {
  int g = int(min(aSeg.x + 0.5, ${(MAX_GROUPS - 1).toFixed(1)}));
  vec2 w = uWin[g];
  float start = w.x + aSeg.y * (w.y - w.x);
  float dur = max(aSeg.z * (w.y - w.x), 1e-3);
  vProg = clamp((uT - start) / dur, 0.0, 1.0);
  vFresh = 1.0 - clamp((uT - start - dur) / 0.6, 0.0, 1.0);
  vec3 pa = position;
  vec3 pb = aB;
  #ifdef WINK
  pa = mix(pa, aWa, uWink);
  pb = mix(pb, aWb, uWink);
  #endif
  vec4 ca = projectionMatrix * modelViewMatrix * vec4(normalize(pa) * ${SKY_R.toFixed(1)}, 1.0);
  vec4 cb = projectionMatrix * modelViewMatrix * vec4(normalize(pb) * ${SKY_R.toFixed(1)}, 1.0);
  vec2 sa = ca.xy / ca.w * uRes;
  vec2 sb = cb.xy / cb.w * uRes;
  vec2 dir = sb - sa;
  dir = dot(dir, dir) > 1e-8 ? normalize(dir) : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  vec4 c = mix(ca, cb, aCorner.x);
  c.xy += nrm * aCorner.y * uHalf * 2.0 / uRes * c.w;
  c.z = c.w;
  // an end behind the camera: drop the quad (outside the clip volume)
  if (ca.w <= 0.0 || cb.w <= 0.0) c = vec4(0.0, 0.0, 2.0, 1.0);
  gl_Position = c;
  vAlong = aCorner.x;
  vSide = aCorner.y;
}`

export const lineFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uBoost;
uniform float uEdge;    // where the soft edge begins, 0..1 across the half-width
uniform float uNight;
varying float vAlong;
varying float vSide;
varying float vProg;
varying float vFresh;
void main() {
  if (vAlong > vProg || vProg <= 0.0) discard;
  float edge = 1.0 - smoothstep(uEdge, 1.0, abs(vSide));
  float a = mix(uAlpha, uBoost, vFresh) * edge * uNight;
  gl_FragColor = vec4(uColor * a, 1.0);
  #include <colorspace_fragment>
}`

// ---- shooting stars: two tapered quads whose ends come from uniforms (a pool of 2) --------------------------------------

export const meteorVert = /* glsl */ `
attribute vec3 aQ;      // which meteor (0 or 1), along (0 tail, 1 head), side (−1..1)
uniform vec3 uHead[2];
uniform vec3 uTail[2];
uniform float uI[2];
uniform vec2 uRes;      // drawing-buffer px
uniform float uPx;      // the head's half-width, device px
varying float vAlong;
varying float vSide;
varying float vI;
void main() {
  int m = int(aQ.x + 0.5);
  vI = uI[m];
  vec4 ct = projectionMatrix * modelViewMatrix * vec4(uTail[m] * ${SKY_R.toFixed(1)}, 1.0);
  vec4 ch = projectionMatrix * modelViewMatrix * vec4(uHead[m] * ${SKY_R.toFixed(1)}, 1.0);
  vec2 st = ct.xy / ct.w * uRes;
  vec2 sh = ch.xy / ch.w * uRes;
  vec2 dir = sh - st;
  dir = dot(dir, dir) > 1e-8 ? normalize(dir) : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  // thin at the tail, full at the head; the head end reaches a little past the head, so it ends in the soft edge
  float hw = uPx * mix(0.3, 1.0, aQ.y) + 1.0;
  vec4 c = mix(ct, ch, aQ.y);
  c.xy += (nrm * aQ.z + dir * aQ.y) * hw * 2.0 / uRes * c.w;
  c.z = c.w;
  // dark or behind the camera: drop the quad (outside the clip volume)
  if (vI <= 0.0 || ct.w <= 0.0 || ch.w <= 0.0) c = vec4(0.0, 0.0, 2.0, 1.0);
  gl_Position = c;
  vAlong = aQ.y;
  vSide = aQ.z;
}`

export const meteorFrag = /* glsl */ `
uniform vec3 uHeadCol;  // brighter than 1, so the head blooms
uniform vec3 uTailCol;
uniform float uNight;
varying float vAlong;
varying float vSide;
varying float vI;
void main() {
  float edge = 1.0 - smoothstep(0.3, 1.0, abs(vSide));
  // under MSAA a pixel the quad only partly covers is shaded at a centre outside it, where vAlong dips below 0, and pow
  // of a negative is NaN (a black-hole texel at the tail on ANGLE Metal)
  float a = pow(max(vAlong, 0.0), 1.8) * edge * vI * uNight;
  vec3 col = mix(uTailCol, uHeadCol, smoothstep(0.6, 1.0, vAlong));
  gl_FragColor = vec4(col * a, 1.0);
  #include <colorspace_fragment>
}`
