// Reusable building blocks: sky dome, distant ridges, drifting motes, petals, glow sprites.
import * as THREE from 'three';
import { GLSL_NOISE, fbm2 } from '../utils/noise.js';

// ---------- shader plumbing ----------
export const CHUNK_END = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/** ShaderMaterial with three's fog uniforms merged in (uses scene.fog). */
export function fogMaterial({ uniforms = {}, vertexShader, fragmentShader, ...rest }) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms },
    vertexShader, fragmentShader, fog: true, ...rest,
  });
}

let _soft = null;
/** Soft round glow texture shared by all sprites/points. */
export function softTexture() {
  if (_soft) return _soft;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  _soft = new THREE.CanvasTexture(c);
  _soft.colorSpace = THREE.SRGBColorSpace;
  _soft.userData.shared = true;
  _soft.dispose = () => {}; // shared for the whole session
  return _soft;
}

export function glowSprite(color = 0xffffff, size = 1, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: softTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const s = new THREE.Sprite(m); s.scale.setScalar(size);
  return s;
}

// ---------- Sky ----------
export function createSky(opts = {}) {
  const o = {
    top: '#20234a', mid: '#4a3f6e', horizon: '#f0a98a', below: '#2a2540',
    sunDir: new THREE.Vector3(0, 0.05, -1), sunColor: '#ffd9a0', sunSize: 0.0025, sunGlow: 1,
    stars: 0, milky: 0, cloud: 0, cloudColor: '#ffd6c0', cloudShade: '#6a5a80', cloudSpeed: 1, radius: 900, ...opts,
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(o.top) }, uMid: { value: new THREE.Color(o.mid) },
      uHorizon: { value: new THREE.Color(o.horizon) }, uBelow: { value: new THREE.Color(o.below) },
      uSunDir: { value: o.sunDir.clone().normalize() }, uSunColor: { value: new THREE.Color(o.sunColor) },
      uSunSize: { value: o.sunSize }, uSunGlow: { value: o.sunGlow },
      uStars: { value: o.stars }, uMilky: { value: o.milky }, uCloud: { value: o.cloud },
      uCloudColor: { value: new THREE.Color(o.cloudColor) }, uCloudShade: { value: new THREE.Color(o.cloudShade) },
      uCloudSpeed: { value: o.cloudSpeed },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_NOISE}
      uniform vec3 uTop,uMid,uHorizon,uBelow,uSunDir,uSunColor,uCloudColor,uCloudShade;
      uniform float uSunSize,uSunGlow,uStars,uMilky,uCloud,uTime,uCloudSpeed;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
        col = mix(col, uTop, smoothstep(0.18, 0.85, h));
        col = mix(col, uBelow, smoothstep(0.0, -0.12, h));
        vec3 sd = normalize(uSunDir);
        float s = max(dot(d, sd), 0.0);
        // wide atmospheric glow hugging the horizon around the sun
        float hz = exp(-abs(h - sd.y) * 9.0);
        col += uSunColor * uSunGlow * (pow(s, 5.0) * 0.28 + pow(s, 40.0) * 0.45 + hz * pow(s, 2.0) * 0.18);
        col += uSunColor * smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.55, s) * 3.0 * uSunGlow;

        if (uMilky > 0.0) {
          vec3 axis = normalize(vec3(0.35, 0.62, 0.7));
          float band = exp(-pow(dot(d, axis), 2.0) * 22.0);
          float n = fbm3(d * 4.0) * 0.5 + 0.5;
          col += vec3(0.42, 0.38, 0.62) * band * n * 0.22 * uMilky * smoothstep(0.0, 0.3, h);
          col += vec3(0.7, 0.6, 0.85) * band * pow(n, 4.0) * 0.12 * uMilky;
        }
        if (uStars > 0.0) {
          for (int k = 0; k < 2; k++) {
            float sc = k == 0 ? 220.0 : 420.0;
            vec3 sp = d * sc;
            vec3 cell = floor(sp);
            float r = hash13(cell + float(k) * 17.0);
            float thr = k == 0 ? 0.985 : 0.97;
            if (r > thr) {
              vec3 fp = fract(sp) - 0.5;
              float dd = length(fp);
              float tw = 0.55 + 0.45 * sin(uTime * (0.6 + r * 2.5) + r * 80.0);
              float b = smoothstep(0.32, 0.0, dd) * (r - thr) / (1.0 - thr);
              vec3 tint = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.9, 0.78), hash13(cell * 1.7));
              col += tint * b * tw * uStars * smoothstep(-0.02, 0.2, h) * (k == 0 ? 2.2 : 1.0);
            }
          }
        }
        if (uCloud > 0.0 && h > -0.02) {
          vec2 uv = d.xz / (h + 0.18);
          float t = uTime * 0.006 * uCloudSpeed;
          float n = fbm3(vec3(uv * 0.55 + vec2(t, t * 0.3), t * 0.6));
          float c = smoothstep(0.02, 0.55, n * 0.5 + 0.5 - (1.0 - uCloud) * 0.55);
          c *= smoothstep(-0.02, 0.1, h) * (1.0 - smoothstep(0.5, 0.95, h) * 0.6);
          vec3 cc = mix(uCloudShade, uCloudColor, smoothstep(-0.3, 0.7, n));
          cc += uSunColor * pow(s, 3.0) * 0.5 * uSunGlow;
          col = mix(col, cc, c * 0.8);
        }
        col += (hash12(gl_FragCoord.xy) - 0.5) / 180.0;
        gl_FragColor = vec4(col, 1.0);
        ${CHUNK_END}
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(o.radius, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.userData.update = t => { mat.uniforms.uTime.value = t; };
  return mesh;
}

// ---------- Distant ridges ----------
/**
 * A silhouette ridge on an arc around the viewer. Colour is pre-blended with
 * haze for atmospheric perspective; base fades into mist.
 */
export function createRidge({
  radius = 300, arc = [-1.3, 1.3], height = 40, base = -10, amp = 1, freq = 2.2, seed = 1,
  top = '#5b4a6e', bottom = '#8a7090', mist = '#c9a3a8', mistHeight = 0.35, segments = 220,
  sharp = 0.5, snow = 0, snowColor = '#e8eef8', rim = null, rimDir = null, center = new THREE.Vector3(),
} = {}) {
  const pos = [], tv = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const a = arc[0] + (arc[1] - arc[0]) * u;
    let n = fbm2(u * freq * 3, seed * 3.1, 5, seed) * 0.5 + 0.5;
    const ridged = 1 - Math.abs(fbm2(u * freq * 5 + 9, seed, 4, seed + 7));
    n = n * (1 - sharp) + ridged * sharp * n * 1.4;
    const edge = Math.min(1, Math.min(u, 1 - u) * 6);
    const h = base + height * amp * n * (0.5 + 0.5 * edge);
    const x = center.x + Math.sin(a) * radius, z = center.z - Math.cos(a) * radius;
    pos.push(x, base - height * 0.6, z, x, h, z);
    tv.push(0, 1);
    if (i < segments) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(tv, 1));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    fog: false, depthWrite: true,
    uniforms: {
      uTop: { value: new THREE.Color(top) }, uBottom: { value: new THREE.Color(bottom) }, uMist: { value: new THREE.Color(mist) },
      uMistH: { value: mistHeight }, uSnow: { value: snow }, uSnowColor: { value: new THREE.Color(snowColor) },
      uBase: { value: base }, uHeight: { value: height * amp },
      uRim: { value: new THREE.Color(rim || top) }, uRimAmt: { value: rim ? 1 : 0 },
    },
    vertexShader: /* glsl */`
      attribute float aT; varying float vT; varying vec3 vW;
      void main(){ vT = aT; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_NOISE}
      uniform vec3 uTop,uBottom,uMist,uSnowColor,uRim; uniform float uMistH,uSnow,uBase,uHeight,uRimAmt;
      varying float vT; varying vec3 vW;
      void main(){
        float y = (vW.y - uBase) / max(uHeight, 0.001);
        float n = snoise(vW * 0.035) * 0.5 + snoise(vW * 0.12) * 0.25;
        vec3 col = mix(uBottom, uTop, smoothstep(-0.2, 1.0, y + n * 0.15));
        if (uSnow > 0.0) {
          float s = smoothstep(0.45, 0.75, y + n * 0.35);
          col = mix(col, uSnowColor, s * uSnow);
        }
        col = mix(col, uRim, uRimAmt * smoothstep(0.75, 1.0, vT) * 0.0);
        float mist = 1.0 - smoothstep(-0.25, uMistH, y + n * 0.1);
        col = mix(col, uMist, mist);
        gl_FragColor = vec4(col, 1.0);
        ${CHUNK_END}
      }
    `,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  return m;
}

// ---------- Motes: GPU-animated drifting points (pollen, dust, plankton, sparks) ----------
export function createMotes({
  count = 400, box = [[-20, 0, -30], [20, 10, 5]], colors = ['#ffffff'], size = [0.05, 0.15],
  rise = 0.1, sway = 0.6, twinkle = 1, opacity = 1, blending = THREE.AdditiveBlending, seed = 1, sizeAtten = 300,
} = {}) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(count * 3), s = new Float32Array(count * 4), c = new Float32Array(count * 3);
  let r = seed * 9301 + 49297;
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    p[i * 3] = box[0][0] + rnd() * (box[1][0] - box[0][0]);
    p[i * 3 + 1] = box[0][1] + rnd() * (box[1][1] - box[0][1]);
    p[i * 3 + 2] = box[0][2] + rnd() * (box[1][2] - box[0][2]);
    s[i * 4] = rnd(); s[i * 4 + 1] = size[0] + rnd() * (size[1] - size[0]); s[i * 4 + 2] = rnd(); s[i * 4 + 3] = rnd();
    col.set(colors[Math.floor(rnd() * colors.length)]);
    c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
  g.setAttribute('aColor', new THREE.BufferAttribute(c, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending, fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 }, uRise: { value: rise }, uSway: { value: sway }, uTwinkle: { value: twinkle },
      uOpacity: { value: opacity }, uMap: { value: softTexture() },
      uMin: { value: new THREE.Vector3(...box[0]) }, uSize: { value: new THREE.Vector3(box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]) },
      uAtten: { value: sizeAtten }, uPixel: { value: Math.min(window.devicePixelRatio, 2) },
      uBoost: { value: 1 },
    },
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      attribute vec4 aSeed; attribute vec3 aColor;
      uniform float uTime,uRise,uSway,uTwinkle,uAtten,uPixel;
      uniform vec3 uMin,uSize;
      varying vec3 vColor; varying float vAlpha;
      void main(){
        vec3 p = position;
        float t = uTime * (0.5 + aSeed.x);
        p.y += uRise * t * (0.4 + aSeed.z);
        p.x += sin(t * 0.7 + aSeed.w * 40.0) * uSway + sin(t * 0.23 + aSeed.x * 17.0) * uSway * 0.6;
        p.z += cos(t * 0.5 + aSeed.z * 30.0) * uSway * 0.7;
        p = uMin + mod(p - uMin, uSize);
        vec3 e = min(p - uMin, uMin + uSize - p) / (uSize * 0.12);
        float edge = clamp(min(min(e.x, e.y), e.z), 0.0, 1.0);
        float tw = mix(1.0, 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.8 + aSeed.w * 2.2) + aSeed.x * 60.0), 2.0), uTwinkle);
        vAlpha = edge * tw;
        vColor = aColor;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSeed.y * uAtten * uPixel / max(-mvPosition.z, 0.1);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform sampler2D uMap; uniform float uOpacity, uBoost;
      varying vec3 vColor; varying float vAlpha;
      void main(){
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(vColor * uBoost, a * vAlpha * uOpacity);
        #include <fog_fragment>
        ${CHUNK_END}
      }
    `,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.userData.update = t => { mat.uniforms.uTime.value = t; };
  return pts;
}

// ---------- Drifting petals / leaves (instanced, GPU animated) ----------
export function petalGeometry(len = 1, wid = 0.62, notch = true) {
  // a softly cupped petal with a notch at the tip (cherry-blossom like)
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(wid * 0.6, len * 0.15, wid * 0.62, len * 0.7, notch ? wid * 0.22 : 0.05, len);
  if (notch) { shape.lineTo(0, len * 0.9); shape.lineTo(-wid * 0.22, len); }
  shape.bezierCurveTo(-wid * 0.62, len * 0.7, -wid * 0.6, len * 0.15, 0, 0);
  const g = new THREE.ShapeGeometry(shape, 6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, (x * x) * 0.9 + Math.sin((y / len) * Math.PI) * 0.06); // cup
  }
  g.translate(0, -len * 0.5, 0);
  g.computeVertexNormals();
  return g;
}

export function createDriftingPetals({
  count = 200, box = [[-20, 0, -30], [20, 12, 5]], wind = [0.8, 0, 0.2], fall = 0.35, scale = 0.08,
  colors = ['#ffd3dc', '#ffe6ea', '#f6b9c9'], light = new THREE.Vector3(0, 1, 0), lightColor = '#ffffff',
  ambient = '#7a6a80', seed = 3, opacity = 1,
} = {}) {
  const base = petalGeometry(1, 0.66, true);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.normal = base.attributes.normal;
  g.instanceCount = count;
  const seeds = new Float32Array(count * 4), cols = new Float32Array(count * 3);
  let r = seed * 7919;
  const rnd = () => { r = (r * 16807) % 2147483647; return (r - 1) / 2147483646; };
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    seeds.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    c.set(colors[Math.floor(rnd() * colors.length)]);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.setAttribute('aColor', new THREE.InstancedBufferAttribute(cols, 3));
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 }, uMin: { value: new THREE.Vector3(...box[0]) },
      uSize: { value: new THREE.Vector3(box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]) },
      uWind: { value: new THREE.Vector3(...wind) }, uFall: { value: fall }, uScale: { value: scale },
      uLight: { value: light.clone().normalize() }, uLightColor: { value: new THREE.Color(lightColor) },
      uAmbient: { value: new THREE.Color(ambient) }, uOpacity: { value: opacity }, uGust: { value: 0 },
    },
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      attribute vec4 aSeed; attribute vec3 aColor;
      uniform float uTime,uFall,uScale,uGust; uniform vec3 uMin,uSize,uWind;
      varying vec3 vColor; varying vec3 vN; varying float vAlpha;
      mat3 rotXY(float a, float b){ float ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
        return mat3(cb,0.0,-sb, 0.0,1.0,0.0, sb,0.0,cb) * mat3(1.0,0.0,0.0, 0.0,ca,sa, 0.0,-sa,ca); }
      void main(){
        float sp = 0.6 + aSeed.w * 0.8;
        float t = uTime * sp;
        vec3 p = uMin + aSeed.xyz * uSize;
        p += uWind * (t + uGust * aSeed.w * 4.0);
        p.y -= uFall * t;
        p.x += sin(t * 1.3 + aSeed.w * 20.0) * 0.7;
        p.z += cos(t * 0.9 + aSeed.x * 13.0) * 0.5;
        p.y += sin(t * 2.1 + aSeed.y * 9.0) * 0.15;
        p = uMin + mod(p - uMin, uSize);
        vec3 e = min(p - uMin, uMin + uSize - p) / (uSize * 0.1);
        vAlpha = clamp(min(min(e.x, e.y), e.z), 0.0, 1.0);
        mat3 R = rotXY(t * (1.2 + aSeed.y) + aSeed.z * 6.28, t * (0.7 + aSeed.x) + aSeed.w * 6.28);
        vec3 lp = R * (position * uScale * (0.6 + aSeed.y * 0.8));
        vN = normalize(R * normal);
        vColor = aColor;
        vec4 mvPosition = modelViewMatrix * vec4(p + lp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform vec3 uLight,uLightColor,uAmbient; uniform float uOpacity;
      varying vec3 vColor; varying vec3 vN; varying float vAlpha;
      void main(){
        float d = abs(dot(normalize(vN), uLight));
        vec3 col = vColor * (uAmbient + uLightColor * (0.35 + 0.65 * d));
        gl_FragColor = vec4(col, vAlpha * uOpacity);
        #include <fog_fragment>
        ${CHUNK_END}
      }
    `,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.userData.update = t => { mat.uniforms.uTime.value = t; };
  return m;
}

/** Large, very soft additive quad used for mist banks and light shafts. */
export function createMistPlane({ width = 200, height = 20, color = '#ffffff', opacity = 0.25, speed = 0.01, scale = 0.02, soft = 1 } = {}) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uTime: { value: 0 }, uSpeed: { value: speed }, uScale: { value: scale }, uSoft: { value: soft } },
    vertexShader: /* glsl */`varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
    fragmentShader: /* glsl */`
      ${GLSL_NOISE}
      uniform vec3 uColor; uniform float uOpacity,uTime,uSpeed,uScale,uSoft; varying vec2 vUv; varying vec3 vW;
      void main(){
        float n = fbm3(vec3(vW.xz * uScale + vec2(uTime * uSpeed, 0.0), uTime * uSpeed * 0.5)) * 0.5 + 0.5;
        float v = smoothstep(0.0, 0.5 * uSoft, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
        float h = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
        gl_FragColor = vec4(uColor, uOpacity * v * h * smoothstep(0.25, 0.8, n));
        ${CHUNK_END}
      }
    `,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  m.userData.update = t => { mat.uniforms.uTime.value = t; };
  m.renderOrder = 2;
  return m;
}

/** Calls userData.update(t) on anything in the scene that has one. */
export function collectUpdaters(root) {
  const list = [];
  root.traverse(o => { if (o.userData.update) list.push(o.userData.update); });
  return list;
}
