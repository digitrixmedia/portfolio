import * as THREE from 'three';

function seededRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Fast tileable 2D value noise for procedural volcanic basalt heightfield
function makeTileableNoise(gridSize: number, seed: number) {
  const rng = seededRng(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();

  return (u: number, v: number): number => {
    const x = ((u % 1) + 1) % 1 * gridSize;
    const y = ((v % 1) + 1) % 1 * gridSize;
    const x0 = Math.floor(x) % gridSize;
    const y0 = Math.floor(y) % gridSize;
    const x1 = (x0 + 1) % gridSize;
    const y1 = (y0 + 1) % gridSize;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);

    const a = grid[y0 * gridSize + x0];
    const b = grid[y0 * gridSize + x1];
    const c = grid[y1 * gridSize + x0];
    const d = grid[y1 * gridSize + x1];
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  };
}

/**
 * Generates a photoreal, pixel-aligned volcanic obsidian PBR texture stack from a
 * single multi-octave ridged & pitted heightfield:
 * - map (albedo with crevice AO + mineral edge wear)
 * - normalMap (Sobel tangent-space rock relief)
 * - roughnessMap (glassy cleaved faces vs matte dusty basalt cavities)
 * - metalnessMap (subtle volcanic glass mineral glint)
 */
export function createBasaltTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 512;
  const heightField = new Float32Array(size * size);

  const n1 = makeTileableNoise(8, 1031);
  const n2 = makeTileableNoise(16, 2089);
  const n3 = makeTileableNoise(32, 3163);
  const n4 = makeTileableNoise(64, 4219);
  const n5 = makeTileableNoise(128, 5347);
  const pitNoise = makeTileableNoise(48, 6571);
  const warpX = makeTileableNoise(10, 7717);
  const warpY = makeTileableNoise(10, 8821);

  // 1) Synthesize rich multi-octave ridged basalt heightfield
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Subtle domain warp for organic geological rock cleavage
      const wu = u + (warpX(u, v) - 0.5) * 0.08;
      const wv = v + (warpY(u, v) - 0.5) * 0.08;

      // Layered strata + sharp ridged fracture folds
      const f1 = 1 - Math.abs(n1(wu, wv) * 2 - 1);
      const f2 = 1 - Math.abs(n2(wu, wv) * 2 - 1);
      const f3 = n3(wu, wv);
      const f4 = n4(u, v);
      const f5 = n5(u, v);

      let h = f1 * 0.42 + f2 * 0.28 + f3 * 0.14 + f4 * 0.1 + f5 * 0.06;

      // Deep sharp hairline crack carving where ridged folds cross low valleys
      const crackVal = Math.abs(n2(wu * 1.1 + 0.17, wv * 1.1 - 0.23) * 2 - 1);
      if (crackVal < 0.085) {
        const t = crackVal / 0.085;
        h -= (1 - t * t) * 0.26;
      }

      // Fine porous volcanic micro-pitting
      const pit = pitNoise(u, v);
      if (pit < 0.22) {
        h -= (0.22 - pit) * 0.45;
      }

      heightField[y * size + x] = Math.max(0, Math.min(1, h));
    }
  }

  // Create canvases & pixel buffers
  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  };
  const aCanvas = makeCanvas();
  const nCanvas = makeCanvas();
  const rCanvas = makeCanvas();
  const mCanvas = makeCanvas();

  const aCtx = aCanvas.getContext('2d')!;
  const nCtx = nCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;
  const mCtx = mCanvas.getContext('2d')!;

  const aImg = aCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const mImg = mCtx.createImageData(size, size);

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightField[wy * size + wx];
  };

  const normalStrength = 4.6;

  // 2) Derive synchronized Albedo, Normal, Roughness & Metalness maps
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;
      const h = heightField[idx];

      // Sobel tangent-space gradient for crisp sculpted rock normal map
      const hL = sampleH(x - 1, y);
      const hR = sampleH(x + 1, y);
      const hU = sampleH(x, y - 1);
      const hD = sampleH(x, y + 1);
      const hLU = sampleH(x - 1, y - 1);
      const hRU = sampleH(x + 1, y - 1);
      const hLD = sampleH(x - 1, y + 1);
      const hRD = sampleH(x + 1, y + 1);

      const dx = (hRU + 2 * hR + hRD - (hLU + 2 * hL + hLD)) * normalStrength;
      const dy = (hLD + 2 * hD + hRD - (hLU + 2 * hU + hRU)) * normalStrength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      nImg.data[p + 0] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;

      // Local curvature approximates cavity AO & chiseled edge wear
      const avgNeighbor = (hL + hR + hU + hD) * 0.25;
      const edgeWear = Math.max(0, (h - avgNeighbor) * 14.0);
      const cavity = Math.max(0, (avgNeighbor - h) * 12.0);
      const ao = Math.max(0.28, Math.min(1.0, h * 1.15 - cavity * 0.55));

      // Albedo: deep obsidian charcoal base + cool slate raised mineral sheen + edge chalk
      const baseTone = 18 + Math.pow(h, 1.35) * 56;
      const rCol = Math.min(255, Math.max(8, (baseTone + edgeWear * 38) * ao + cavity * 5));
      const gCol = Math.min(255, Math.max(10, (baseTone + 3 + edgeWear * 42) * ao + cavity * 3));
      const bCol = Math.min(255, Math.max(12, (baseTone + 7 + edgeWear * 46) * ao + cavity * 2));

      aImg.data[p + 0] = Math.round(rCol);
      aImg.data[p + 1] = Math.round(gCol);
      aImg.data[p + 2] = Math.round(bCol);
      aImg.data[p + 3] = 255;

      // Roughness: smooth glassy obsidian on flat raised plates, chalky matte in cracks & pits
      const rough = Math.max(
        0.18,
        Math.min(0.95, 0.78 - Math.pow(h, 1.6) * 0.52 + cavity * 0.45 - edgeWear * 0.14)
      );
      const rVal = Math.round(rough * 255);
      rImg.data[p + 0] = rVal;
      rImg.data[p + 1] = rVal;
      rImg.data[p + 2] = rVal;
      rImg.data[p + 3] = 255;

      // Metalness: subtle volcanic mineral shimmer on exposed sheared edges
      const metal = Math.max(0.08, Math.min(0.68, 0.14 + Math.pow(h, 2.0) * 0.34 + edgeWear * 0.28 - cavity * 0.2));
      const mVal = Math.round(metal * 255);
      mImg.data[p + 0] = mVal;
      mImg.data[p + 1] = mVal;
      mImg.data[p + 2] = mVal;
      mImg.data[p + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);

  const finish = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.2, 2.2);
    tex.anisotropy = maxAnisotropy;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const map = finish(aCanvas, true);
  const normalMap = finish(nCanvas, false);
  const roughnessMap = finish(rCanvas, false);
  const metalnessMap = finish(mCanvas, false);

  return {
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
    },
  };
}

/**
 * Generates a tight pinpoint glow sprite texture for restrained sparks and glints.
 */
export function createSparkSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.1, 'rgba(240, 255, 210, 0.85)');
  grad.addColorStop(0.28, 'rgba(200, 255, 0, 0.25)');
  grad.addColorStop(0.6, 'rgba(120, 180, 0, 0.04)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a richly faceted, planar-cleaved volcanic obsidian shard with crisp
 * stepped rock ledges and flat triangle normals.
 */
export function createCleavedShardGeometry(options: {
  seed: number;
  radius: number;
  sx?: number;
  sy?: number;
  sz?: number;
  detail?: number;
  chisel?: number;
}): THREE.BufferGeometry {
  const {
    seed,
    radius,
    sx = 1,
    sy = 1,
    sz = 1,
    detail = 2,
    chisel = 0.3,
  } = options;

  const rng = seededRng(seed);
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  const planes: Array<{ normal: THREE.Vector3; dist: number }> = [];
  for (let i = 0; i < 8; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const normal = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta)
    ).normalize();
    planes.push({ normal, dist: radius * (0.54 + rng() * 0.36) });
  }

  const v = new THREE.Vector3();
  const pA = rng() * 14;
  const pB = rng() * 14;
  const pC = rng() * 14;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    const n1 = Math.sin(v.x * 2.6 + pA) * Math.cos(v.y * 2.3 + pB);
    const n2 = Math.sin(v.z * 3.1 + pC) * Math.cos(v.x * 1.9 - pA);
    const n3 = Math.sin((v.x + v.y + v.z) * 5.2 + pB) * 0.25;
    const ridge = 1.0 - Math.abs(n1 * 0.58 + n2 * 0.32 + n3 * 0.1);
    v.multiplyScalar(1.0 + (ridge - 0.52) * chisel * 1.38);

    for (let p = 0; p < planes.length; p++) {
      const plane = planes[p];
      const dot = v.dot(plane.normal);
      if (dot > plane.dist) {
        v.addScaledVector(plane.normal, (plane.dist - dot) * 0.82);
      }
    }

    v.set(v.x * sx, v.y * sy, v.z * sz);
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  const flat = geo.index ? geo.toNonIndexed() : geo;
  if (flat !== geo) geo.dispose();
  flat.computeVertexNormals();
  return flat;
}

/**
 * Crisp hairline expanding shockwave ring shader triggered on click explosions.
 */
export function createExplosionRingMaterial(accentColor: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 1 },
      uAccentColor: { value: accentColor },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      uniform vec3 uAccentColor;
      varying vec2 vUv;

      void main() {
        vec2 c = vUv - 0.5;
        float d = length(c) * 2.0;
        float r = mix(0.05, 0.96, uProgress);
        float w = mix(0.042, 0.014, uProgress);

        float ring = exp(-pow((d - r) / w, 2.0));
        float outer = exp(-pow((d - (r + 0.045)) / 0.009, 2.0)) * 0.35;
        float fade = pow(1.0 - uProgress, 1.65);
        float alpha = (ring * 0.95 + outer) * fade;

        vec3 col = mix(uAccentColor, vec3(0.92, 0.98, 0.84), clamp(ring * 0.45, 0.0, 1.0));
        gl_FragColor = vec4(col * 1.15, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Razor-thin silver-to-lime meteor streak shader (restrained cinema halation).
 */
export function createMeteorStreakMaterial(accentColor: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0 },
      uAccentColor: { value: accentColor },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uAccentColor;
      varying vec2 vUv;

      void main() {
        float along = vUv.x;
        float across = abs(vUv.y - 0.5) * 2.0;
        float taper = mix(0.14, 1.0, pow(along, 0.9));
        float glow = exp(-pow(across / max(0.03, taper), 2.0) * 6.5);
        float core = exp(-pow(across / max(0.015, taper * 0.28), 2.0) * 16.0);
        float fade = pow(smoothstep(0.0, 1.0, along), 1.9) * smoothstep(1.0, 0.94, along);

        vec3 col = mix(uAccentColor, vec3(0.96, 0.99, 0.92), clamp(core * 0.72 + pow(along, 3.8) * 0.65, 0.0, 1.0));
        float alpha = (glow * 0.36 + core * 0.92) * fade * uOpacity;
        gl_FragColor = vec4(col * 1.15, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
