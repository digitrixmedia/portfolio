import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  createBasaltTextures,
  createCleavedShardGeometry,
  createExplosionRingMaterial,
  createMeteorStreakMaterial,
  createSparkSpriteTexture,
} from './obsidianMaterials';

const FALLBACK_METEOR_IMAGE =
  '/assets/aistudio/media_cc331a8dbf74f324f73c5330617a970c__1__cc331a8d.jpg';

interface MeteorBackdropVfxProps {
  accentColor?: string;
}

interface ShardActor {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  mat: THREE.MeshPhysicalMaterial;
  edgeMat: THREE.LineBasicMaterial;
  restPos: THREE.Vector3;
  restRot: THREE.Euler;
  blastDir: THREE.Vector3;
  offset: THREE.Vector3;
  vel: THREE.Vector3;
  spinOffset: THREE.Vector3;
  spinVel: THREE.Vector3;
  hoverEnergy: number;
  floatPhase: number;
  floatAmp: number;
  baseEdgeOpacity: number;
}

interface DebrisItem {
  angle: number;
  radius: number;
  y: number;
  z: number;
  speed: number;
  scale: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  blastPos: THREE.Vector3;
  blastVel: THREE.Vector3;
  dir: THREE.Vector3;
}

interface MeteorStreak {
  group: THREE.Group;
  trailMat: THREE.ShaderMaterial;
  headMat: THREE.SpriteMaterial;
  active: boolean;
  progress: number;
  duration: number;
  cooldown: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Photoreal dark-studio 3D obsidian shard monolith on the right half of the
 * split hero. Synchronized 4-map PBR basalt textures (albedo, Sobel normal,
 * roughness, metalness), restrained cinema bloom, magnetic hover illumination
 * & separation, and full-physics click explosion + spring reassembly.
 */
export const MeteorBackdropVfx: React.FC<MeteorBackdropVfxProps> = ({
  accentColor = '#C8FF00',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const accentColorRef = useRef<THREE.Color>(new THREE.Color(accentColor || '#C8FF00'));
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    try {
      accentColorRef.current.set(accentColor || '#C8FF00');
    } catch {
      accentColorRef.current.set('#C8FF00');
    }
  }, [accentColor]);

  useEffect(() => {
    const container = containerRef.current;
    const mount = mountRef.current;
    const heroSection = container?.closest('section#home') as HTMLElement | null;
    if (!container || !mount || !heroSection) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setUseFallback(true);
      return;
    }

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: true,
        stencil: false,
      });
    } catch {
      setUseFallback(true);
      return;
    }

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH);
    renderer.setClearColor(0x050506, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('aria-hidden', 'true');
    mount.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050506, 0.04);

    const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.1, 40);
    camera.position.set(0, 0.05, 6.6);

    // Subtle dark studio environment reflections (never washed out)
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.05);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const sharedAccent = accentColorRef.current;

    // Raking Cinema 4D / Octane style studio lighting rig for deep carved rock relief
    const hemiLight = new THREE.HemisphereLight(0x6d7d8c, 0x050506, 0.42);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xe4edf5, 3.15);
    keyLight.position.set(-5.2, 4.6, 3.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 16;
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    // Cool steel silhouette edge light carving the back ridges
    const coolEdgeLight = new THREE.DirectionalLight(0x88a0b8, 1.45);
    coolEdgeLight.position.set(5.4, 2.0, -3.2);
    scene.add(coolEdgeLight);

    // Subtle warm-neutral fill kissing lower basalt edges
    const bounceFill = new THREE.DirectionalLight(0x524b44, 0.52);
    bounceFill.position.set(2.0, -4.5, 2.8);
    scene.add(bounceFill);

    // Restrained dynamic cursor light (never blasts white)
    const hoverLight = new THREE.PointLight(sharedAccent, 0, 6.5, 1.8);
    hoverLight.position.set(0, 0, 2.2);
    scene.add(hoverLight);

    // Tight internal fracture core light (restrained at rest, dramatic only on open/explosion)
    const coreLight = new THREE.PointLight(sharedAccent, 6.5, 8.0, 1.8);
    coreLight.position.set(0, 0, 0);
    scene.add(coreLight);

    // Soft rear accent rim
    const rimBackLight = new THREE.PointLight(sharedAccent, 4.5, 10, 1.8);
    rimBackLight.position.set(2.2, -1.4, -2.1);
    scene.add(rimBackLight);

    // Synchronized 4-map photoreal volcanic basalt PBR texture stack
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const basalt = createBasaltTextures(maxAniso);
    const sparkTex = createSparkSpriteTexture();

    const monolithRoot = new THREE.Group();
    monolithRoot.rotation.set(0.16, -0.32, -0.2);
    scene.add(monolithRoot);

    const disposables: THREE.BufferGeometry[] = [];
    const innerCoreGeo = createCleavedShardGeometry({
      seed: 991,
      radius: 0.72,
      sx: 1.12,
      sy: 0.94,
      sz: 0.85,
      detail: 1,
      chisel: 0.34,
    });
    disposables.push(innerCoreGeo);
    const innerCoreMat = new THREE.MeshStandardMaterial({
      color: 0xd9f28a,
      emissive: sharedAccent,
      emissiveIntensity: 1.55,
      roughness: 0.25,
      metalness: 0.1,
    });
    const innerCoreMesh = new THREE.Mesh(innerCoreGeo, innerCoreMat);
    monolithRoot.add(innerCoreMesh);

    const innerHaloMat = new THREE.SpriteMaterial({
      map: sparkTex,
      color: sharedAccent,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerHalo = new THREE.Sprite(innerHaloMat);
    innerHalo.scale.set(2.9, 2.9, 1);
    monolithRoot.add(innerHalo);

    // 14 higher-detail sculpted obsidian shards with crisp architectural creases
    const shardSpecs: Array<{
      seed: number;
      radius: number;
      sx: number;
      sy: number;
      sz: number;
      pos: [number, number, number];
      rot: [number, number, number];
      matte: boolean;
      detail: number;
      amp: number;
    }> = [
      { seed: 101, radius: 0.82, sx: 1.46, sy: 0.82, sz: 0.88, pos: [0.06, 0.06, 0.05], rot: [0.24, 0.45, 0.54], matte: false, detail: 2, amp: 0.025 },
      { seed: 205, radius: 0.66, sx: 0.72, sy: 1.65, sz: 0.74, pos: [0.76, 0.82, -0.14], rot: [-0.28, 0.52, -0.62], matte: true, detail: 2, amp: 0.048 },
      { seed: 311, radius: 0.68, sx: 1.48, sy: 0.78, sz: 0.82, pos: [-0.76, -0.34, 0.18], rot: [0.42, -0.38, 0.48], matte: false, detail: 2, amp: 0.042 },
      { seed: 419, radius: 0.52, sx: 1.18, sy: 0.9, sz: 0.7, pos: [0.12, 0.82, 0.24], rot: [-0.52, 0.16, 0.34], matte: true, detail: 2, amp: 0.055 },
      { seed: 523, radius: 0.55, sx: 0.74, sy: 1.48, sz: 0.82, pos: [0.02, -0.88, -0.06], rot: [0.3, -0.45, -0.16], matte: false, detail: 2, amp: 0.052 },
      { seed: 631, radius: 0.5, sx: 1.16, sy: 0.88, sz: 0.68, pos: [0.72, -0.18, 0.32], rot: [0.14, 0.74, 0.26], matte: false, detail: 2, amp: 0.05 },
      { seed: 743, radius: 0.48, sx: 1.05, sy: 1.12, sz: 0.72, pos: [-0.56, 0.44, -0.34], rot: [-0.46, -0.62, 0.14], matte: true, detail: 1, amp: 0.054 },
      { seed: 809, radius: 0.44, sx: 1.24, sy: 0.76, sz: 0.66, pos: [0.58, -0.66, -0.22], rot: [0.38, 0.64, -0.42], matte: true, detail: 1, amp: 0.06 },
      { seed: 857, radius: 0.3, sx: 1.48, sy: 0.62, sz: 0.68, pos: [-0.98, 0.58, 0.56], rot: [0.58, -0.28, 0.72], matte: false, detail: 1, amp: 0.088 },
      { seed: 967, radius: 0.28, sx: 1.38, sy: 0.66, sz: 0.72, pos: [1.02, -0.78, 0.38], rot: [-0.36, 0.86, -0.44], matte: false, detail: 1, amp: 0.092 },
      { seed: 1031, radius: 0.25, sx: 0.82, sy: 1.56, sz: 0.7, pos: [1.18, 1.32, 0.08], rot: [-0.4, 0.45, -0.7], matte: true, detail: 1, amp: 0.095 },
      { seed: 1129, radius: 0.26, sx: 1.5, sy: 0.58, sz: 0.64, pos: [-1.32, -0.58, 0.12], rot: [0.22, -0.5, 0.55], matte: true, detail: 1, amp: 0.09 },
      { seed: 1237, radius: 0.27, sx: 1.15, sy: 0.92, sz: 0.65, pos: [-0.14, 0.18, 0.84], rot: [0.48, 0.22, -0.35], matte: false, detail: 1, amp: 0.08 },
      { seed: 1361, radius: 0.42, sx: 1.12, sy: 1.05, sz: 0.78, pos: [0.18, 0.1, -0.76], rot: [-0.25, 0.9, 0.38], matte: true, detail: 1, amp: 0.062 },
    ];

    const shards: ShardActor[] = [];
    const shardMeshes: THREE.Object3D[] = [];

    shardSpecs.forEach((spec, idx) => {
      const geo = createCleavedShardGeometry({
        seed: spec.seed,
        radius: spec.radius,
        sx: spec.sx,
        sy: spec.sy,
        sz: spec.sz,
        detail: spec.detail,
        chisel: 0.34,
      });
      // Higher crease threshold (28°) so only sculpted primary rock ridges glow — never noisy wireframe triangulation
      const edgeGeo = new THREE.EdgesGeometry(geo, 28);
      disposables.push(geo, edgeGeo);

      const mat = new THREE.MeshPhysicalMaterial({
        color: spec.matte ? 0x8d959b : 0xa5aeb5,
        map: basalt.map,
        normalMap: basalt.normalMap,
        normalScale: new THREE.Vector2(spec.matte ? 1.85 : 1.45, spec.matte ? 1.85 : 1.45),
        roughnessMap: basalt.roughnessMap,
        metalnessMap: basalt.metalnessMap,
        roughness: spec.matte ? 1.0 : 0.72,
        metalness: spec.matte ? 0.52 : 0.88,
        clearcoat: spec.matte ? 0.08 : 0.48,
        clearcoatRoughness: spec.matte ? 0.62 : 0.22,
        envMapIntensity: spec.matte ? 0.72 : 1.25,
        emissive: sharedAccent.clone(),
        emissiveIntensity: 0,
      });

      const baseEdgeOpacity = spec.matte ? 0.26 : 0.42;
      const edgeMat = new THREE.LineBasicMaterial({
        color: sharedAccent.clone(),
        transparent: true,
        opacity: baseEdgeOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const pivot = new THREE.Group();
      const restPos = new THREE.Vector3(...spec.pos);
      const restRot = new THREE.Euler(...spec.rot);
      pivot.position.copy(restPos);
      pivot.rotation.copy(restRot);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.shardIndex = idx;

      const edges = new THREE.LineSegments(edgeGeo, edgeMat);
      edges.scale.setScalar(1.005);

      pivot.add(mesh);
      pivot.add(edges);
      monolithRoot.add(pivot);

      const blastDir = restPos.clone().normalize();
      if (blastDir.lengthSq() < 0.001) blastDir.set(0, 1, 0.5).normalize();

      shards.push({
        pivot,
        mesh,
        mat,
        edgeMat,
        restPos,
        restRot,
        blastDir,
        offset: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        spinOffset: new THREE.Vector3(),
        spinVel: new THREE.Vector3(),
        hoverEnergy: 0,
        floatPhase: idx * 0.75 + 0.3,
        floatAmp: spec.amp,
        baseEdgeOpacity,
      });
      shardMeshes.push(mesh);
    });

    // 48 orbiting textured obsidian rock fragments
    const debrisCount = 48;
    const debrisGeo = createCleavedShardGeometry({
      seed: 5501,
      radius: 0.11,
      sx: 1.32,
      sy: 0.68,
      sz: 0.88,
      detail: 1,
      chisel: 0.36,
    });
    disposables.push(debrisGeo);

    const debrisMat = new THREE.MeshPhysicalMaterial({
      color: 0x9aa2a8,
      map: basalt.map,
      normalMap: basalt.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: basalt.roughnessMap,
      metalnessMap: basalt.metalnessMap,
      roughness: 0.82,
      metalness: 0.72,
      clearcoat: 0.25,
      envMapIntensity: 0.95,
      emissive: sharedAccent.clone(),
      emissiveIntensity: 0.0,
    });
    const debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisCount);
    debrisMesh.frustumCulled = false;
    const debrisItems: DebrisItem[] = [];
    const initDummy = new THREE.Object3D();
    const tint = new THREE.Color();

    for (let i = 0; i < debrisCount; i++) {
      const angle = (i / debrisCount) * Math.PI * 2 + Math.random() * 0.4;
      const radius = 1.68 + Math.random() * 1.9;
      const y = (Math.random() - 0.5) * 2.8;
      const z = (Math.random() - 0.5) * 1.8;
      const s = 0.45 + Math.random() * 1.2;
      const dir = new THREE.Vector3(Math.cos(angle), y * 0.45, z * 0.45).normalize();

      debrisItems.push({
        angle,
        radius,
        y,
        z,
        speed: (0.065 + Math.random() * 0.11) * (Math.random() > 0.5 ? 1 : -1),
        scale: new THREE.Vector3(s * (0.75 + Math.random() * 0.6), s * (0.55 + Math.random() * 0.5), s * 0.8),
        rot: new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 0.85, (Math.random() - 0.5) * 0.85, (Math.random() - 0.5) * 0.85),
        blastPos: new THREE.Vector3(),
        blastVel: new THREE.Vector3(),
        dir,
      });

      initDummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * 0.9 + z * 0.35);
      initDummy.scale.copy(debrisItems[i].scale);
      initDummy.updateMatrix();
      debrisMesh.setMatrixAt(i, initDummy.matrix);
      const shade = 0.58 + Math.random() * 0.45;
      tint.setRGB(shade, shade * 1.02, shade * 1.04);
      debrisMesh.setColorAt(i, tint);
    }
    debrisMesh.instanceMatrix.needsUpdate = true;
    if (debrisMesh.instanceColor) debrisMesh.instanceColor.needsUpdate = true;
    debrisMesh.computeBoundingSphere();
    scene.add(debrisMesh);

    // Fine pinpoint spark particle pool (refined crisp size, never giant blobs)
    const maxParticles = 220;
    const pPositions = new Float32Array(maxParticles * 3);
    for (let i = 0; i < maxParticles; i++) pPositions[i * 3 + 1] = -999;
    const pColors = new Float32Array(maxParticles * 3);
    const pVel = Array.from({ length: maxParticles }, () => new THREE.Vector3());
    const pLife = new Float32Array(maxParticles);
    const pMaxLife = new Float32Array(maxParticles);
    let pCursor = 0;

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    disposables.push(pGeo);

    const pMat = new THREE.PointsMaterial({
      map: sparkTex,
      size: 0.145,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const particlePoints = new THREE.Points(pGeo, pMat);
    particlePoints.frustumCulled = false;
    scene.add(particlePoints);

    // Restrained distant star dust
    const starCount = 130;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3 + 0] = (Math.random() - 0.5) * 11;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 10;
      starPos[i * 3 + 2] = -2.2 - Math.random() * 5.5;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    disposables.push(starGeo);
    const starMat = new THREE.PointsMaterial({
      map: sparkTex,
      color: 0xd0dce4,
      size: 0.065,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Dual hairline click shockwave rings
    const ringGeo = new THREE.PlaneGeometry(7.2, 7.2);
    disposables.push(ringGeo);
    const ringMatA = createExplosionRingMaterial(sharedAccent);
    const ringMatB = createExplosionRingMaterial(sharedAccent);
    const ringA = new THREE.Mesh(ringGeo, ringMatA);
    const ringB = new THREE.Mesh(ringGeo, ringMatB);
    ringA.visible = false;
    ringB.visible = false;
    scene.add(ringA);
    scene.add(ringB);

    // Pool of 3 razor-thin diagonal meteor streaks
    const meteorPlaneGeo = new THREE.PlaneGeometry(1, 1);
    disposables.push(meteorPlaneGeo);
    const meteors: MeteorStreak[] = Array.from({ length: 3 }, (_, i) => {
      const group = new THREE.Group();
      group.visible = false;
      const trailMat = createMeteorStreakMaterial(sharedAccent);
      const trail = new THREE.Mesh(meteorPlaneGeo, trailMat);
      trail.scale.set(2.3, 0.12, 1);
      trail.position.set(-1.15, 0, 0);
      group.add(trail);

      const headMat = new THREE.SpriteMaterial({
        map: sparkTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const head = new THREE.Sprite(headMat);
      head.scale.set(0.22, 0.22, 1);
      group.add(head);

      scene.add(group);
      return {
        group,
        trailMat,
        headMat,
        active: false,
        progress: 0,
        duration: 0.85,
        cooldown: i === 0 ? 0.75 : 2.6 + i * 1.8,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
      };
    });

    // Cinema-grade restrained HDR bloom (high threshold so rock stays crisp & dark!)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(dpr);
      composer.setSize(initW, initH);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.24, 0.3, 1.12);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Scratch math objects (zero GC per frame)
    const pointerNdc = new THREE.Vector2(0, 0);
    const pointerStage = new THREE.Vector2(0, 0);
    const smoothPointer = new THREE.Vector2(0, 0);
    const raycaster = new THREE.Raycaster();
    const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const cursorWorld = new THREE.Vector3(0, 0, 0);
    const tmpVec = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();
    const tmpColor = new THREE.Color();
    const whiteColor = new THREE.Color(0xf4ffe4);
    const xAxis = new THREE.Vector3(1, 0, 0);
    const tmpQuat = new THREE.Quaternion();
    const debrisDummy = new THREE.Object3D();

    let isHoveringStage = false;
    let hoverIntensity = 0;
    let hoveredShardIdx = -1;
    let hoverSparkAccum = 0;

    let ringAProgress = 1;
    let ringBProgress = 1;
    let blastFlash = 0;
    let shakeEnergy = 0;
    let elapsed = 0;
    let contextLost = false;
    let disposed = false;

    const emitParticle = (
      origin: THREE.Vector3,
      vx: number,
      vy: number,
      vz: number,
      maxLife: number,
      whiteHot: boolean
    ) => {
      const i = pCursor;
      pCursor = (pCursor + 1) % maxParticles;
      pPositions[i * 3 + 0] = origin.x;
      pPositions[i * 3 + 1] = origin.y;
      pPositions[i * 3 + 2] = origin.z;
      pVel[i].set(vx, vy, vz);
      pLife[i] = 0.001;
      pMaxLife[i] = maxLife;
      if (whiteHot) {
        tmpColor.copy(sharedAccent).lerp(whiteColor, 0.58);
      } else {
        tmpColor.copy(sharedAccent);
      }
      pColors[i * 3 + 0] = tmpColor.r * 1.0;
      pColors[i * 3 + 1] = tmpColor.g * 1.0;
      pColors[i * 3 + 2] = tmpColor.b * 1.0;
    };

    const launchMeteor = (m: MeteorStreak) => {
      const laneZ = -2.0 + Math.random() * 2.2;
      m.start.set(4.6 + Math.random() * 1.4, 2.8 + Math.random() * 1.4, laneZ);
      m.end.set(-4.6 - Math.random() * 1.0, -2.5 - Math.random() * 1.5, laneZ - 0.3);
      m.duration = 0.65 + Math.random() * 0.4;
      m.progress = 0;
      m.active = true;
      tmpDir.subVectors(m.end, m.start).normalize();
      tmpQuat.setFromUnitVectors(xAxis, tmpDir);
      m.group.quaternion.copy(tmpQuat);
      m.group.position.copy(m.start);
      m.group.visible = true;
    };

    const triggerExplosion = (origin: THREE.Vector3) => {
      blastFlash = 1.0;
      shakeEnergy = 0.55;

      ringA.position.set(origin.x, origin.y, origin.z + 0.4);
      ringB.position.set(origin.x, origin.y, origin.z + 0.4);
      ringAProgress = 0;
      ringBProgress = -0.14;
      ringA.visible = true;
      ringB.visible = true;

      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        s.pivot.getWorldPosition(tmpVec);
        tmpDir.subVectors(tmpVec, origin);
        if (tmpDir.lengthSq() < 0.04) tmpDir.copy(s.blastDir);
        else tmpDir.normalize();

        tmpDir.addScaledVector(s.blastDir, 0.78).normalize();
        const impulse = 5.2 + Math.random() * 4.6;
        s.vel.addScaledVector(tmpDir, impulse);
        s.vel.z += (Math.random() - 0.5) * 3.6;

        s.spinVel.set(
          (Math.random() - 0.5) * 11.0,
          (Math.random() - 0.5) * 11.0,
          (Math.random() - 0.5) * 11.0
        );
        s.hoverEnergy = 0.85;
      }

      for (let i = 0; i < debrisItems.length; i++) {
        const d = debrisItems[i];
        const power = 6.0 + Math.random() * 5.2;
        d.blastVel.addScaledVector(d.dir, power);
        d.blastVel.y += (Math.random() - 0.5) * 3.8;
        d.blastVel.z += (Math.random() - 0.5) * 3.0;
      }

      for (let i = 0; i < 140; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 2.4 + Math.pow(Math.random(), 0.72) * 7.6;
        const source = i < 95 ? origin : shards[i % shards.length].pivot.getWorldPosition(tmpVec);
        emitParticle(
          source,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed,
          0.65 + Math.random() * 0.95,
          Math.random() > 0.45
        );
      }
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.color.needsUpdate = true;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const heroRect = heroSection.getBoundingClientRect();
      if (heroRect.width <= 0 || heroRect.height <= 0) return;

      pointerStage.set(
        THREE.MathUtils.clamp(((e.clientX - heroRect.left) / heroRect.width) * 2 - 1, -1, 1),
        THREE.MathUtils.clamp(-(((e.clientY - heroRect.top) / heroRect.height) * 2 - 1), -1, 1)
      );

      if (rect.width > 0 && rect.height > 0) {
        const insideStage =
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom;
        isHoveringStage = insideStage;
        pointerNdc.set(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -(((e.clientY - rect.top) / rect.height) * 2 - 1)
        );
      }
    };

    const handlePointerLeave = () => {
      isHoveringStage = false;
      hoveredShardIdx = -1;
      pointerStage.set(0, 0);
    };

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, a, input, textarea, select')) return;

      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);

      const hits = raycaster.intersectObjects(shardMeshes, false);
      if (hits.length > 0) {
        triggerExplosion(hits[0].point.clone());
      } else if (raycaster.ray.intersectPlane(hitPlane, tmpVec)) {
        tmpVec.x = THREE.MathUtils.clamp(tmpVec.x, -2.5, 2.5);
        tmpVec.y = THREE.MathUtils.clamp(tmpVec.y, -2.2, 2.2);
        tmpVec.z = 0;
        triggerExplosion(tmpVec.clone());
      } else {
        triggerExplosion(new THREE.Vector3(0, 0, 0));
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setUseFallback(true);
    };
    const onContextRestored = () => {
      contextLost = false;
      setUseFallback(false);
    };

    heroSection.addEventListener('pointermove', handlePointerMove, { passive: true });
    heroSection.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    heroSection.addEventListener('click', handleClick);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.floor(entry.contentRect.width), 1);
      const h = Math.max(Math.floor(entry.contentRect.height), 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(w, h);
    });
    resizeObserver.observe(container);

    let rafId: number | null = null;
    let pollTimeoutId: number | null = null;
    let lastTs = performance.now();

    const scheduleNext = (cb: FrameRequestCallback) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(cb);
        return;
      }
      const gl = renderer.getContext();
      if (gl instanceof WebGL2RenderingContext && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const t0 = performance.now();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const done =
            !sync ||
            gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED ||
            performance.now() - t0 > 80;
          if (done) {
            if (sync) gl.deleteSync(sync);
            rafId = window.requestAnimationFrame(cb);
          } else {
            pollTimeoutId = window.setTimeout(poll, 16);
          }
        };
        pollTimeoutId = window.setTimeout(poll, 12);
      } else {
        pollTimeoutId = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(cb);
        }, 32);
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min((now - lastTs) * 0.001, 0.05);
      lastTs = now;

      if (!contextLost) {
        elapsed += dt;
        smoothPointer.x = THREE.MathUtils.damp(smoothPointer.x, pointerStage.x, 4.8, dt);
        smoothPointer.y = THREE.MathUtils.damp(smoothPointer.y, pointerStage.y, 4.8, dt);
        hoverIntensity = THREE.MathUtils.damp(hoverIntensity, isHoveringStage ? 1 : 0, 5.5, dt);
        blastFlash *= Math.exp(-3.6 * dt);
        shakeEnergy *= Math.exp(-8.0 * dt);

        const shakeX = Math.sin(elapsed * 65) * shakeEnergy * 0.12;
        const shakeY = Math.cos(elapsed * 58) * shakeEnergy * 0.1;
        camera.position.x = smoothPointer.x * 0.52 + shakeX;
        camera.position.y = 0.05 + smoothPointer.y * 0.36 + shakeY;
        camera.lookAt(0, 0, 0);

        hoveredShardIdx = -1;
        if (isHoveringStage) {
          raycaster.setFromCamera(pointerNdc, camera);
          if (raycaster.ray.intersectPlane(hitPlane, cursorWorld)) {
            hoverLight.position.set(cursorWorld.x, cursorWorld.y, 2.25);
          }
          const hits = raycaster.intersectObjects(shardMeshes, false);
          if (hits.length > 0) {
            hoveredShardIdx = hits[0].object.userData.shardIndex as number;
          }

          hoverSparkAccum += dt;
          if (hoverSparkAccum >= (hoveredShardIdx >= 0 ? 0.032 : 0.085)) {
            hoverSparkAccum = 0;
            emitParticle(
              cursorWorld,
              (Math.random() - 0.5) * 1.1,
              0.45 + Math.random() * 1.0,
              (Math.random() - 0.5) * 1.0,
              0.42 + Math.random() * 0.32,
              hoveredShardIdx >= 0
            );
          }
        }

        // Restrained cinema lighting (sculpted shadows > blinding glow!)
        hoverLight.color.copy(sharedAccent);
        coreLight.color.copy(sharedAccent);
        rimBackLight.color.copy(sharedAccent);
        innerCoreMat.emissive.copy(sharedAccent);
        innerHaloMat.color.copy(sharedAccent);

        hoverLight.intensity = hoverIntensity * (hoveredShardIdx >= 0 ? 14 : 7.5) + blastFlash * 10;
        coreLight.intensity = 6.5 + hoverIntensity * 6.0 + blastFlash * 24;
        rimBackLight.intensity = 4.5 + hoverIntensity * 4.0 + blastFlash * 12;
        innerCoreMat.emissiveIntensity = 1.5 + Math.sin(elapsed * 2.2) * 0.25 + hoverIntensity * 0.8 + blastFlash * 2.6;
        innerHaloMat.opacity = 0.1 + Math.sin(elapsed * 1.8) * 0.025 + hoverIntensity * 0.08 + blastFlash * 0.22;
        innerCoreMesh.scale.setScalar(0.92 + Math.sin(elapsed * 2.1) * 0.035 + hoverIntensity * 0.08 + blastFlash * 0.28);

        monolithRoot.rotation.x = 0.16 + Math.sin(elapsed * 0.4) * 0.055 - smoothPointer.y * 0.26;
        monolithRoot.rotation.y = -0.32 + elapsed * 0.12 + smoothPointer.x * 0.38;
        monolithRoot.rotation.z = -0.2 + Math.cos(elapsed * 0.34) * 0.045;
        monolithRoot.position.y = Math.sin(elapsed * 0.72) * 0.13;

        for (let i = 0; i < shards.length; i++) {
          const s = shards[i];
          s.pivot.getWorldPosition(tmpVec);

          let targetHover = 0;
          if (isHoveringStage) {
            const dist = tmpVec.distanceTo(cursorWorld);
            const prox = Math.max(0, 1 - dist / 2.1);
            targetHover = i === hoveredShardIdx ? 1.0 : prox * 0.78;
            if (prox > 0.01) {
              const force = (i === hoveredShardIdx ? 3.5 : 1.65) * prox * dt;
              s.vel.addScaledVector(s.blastDir, force);
            }
          }
          s.hoverEnergy = THREE.MathUtils.damp(s.hoverEnergy, targetHover, 6.5, dt);

          const kPos = 14.5;
          const dampPos = 3.8;
          s.vel.x += (-s.offset.x * kPos - s.vel.x * dampPos) * dt;
          s.vel.y += (-s.offset.y * kPos - s.vel.y * dampPos) * dt;
          s.vel.z += (-s.offset.z * kPos - s.vel.z * dampPos) * dt;
          s.offset.addScaledVector(s.vel, dt);

          const kRot = 12.0;
          const dampRot = 3.4;
          s.spinVel.x += (-s.spinOffset.x * kRot - s.spinVel.x * dampRot) * dt;
          s.spinVel.y += (-s.spinOffset.y * kRot - s.spinVel.y * dampRot) * dt;
          s.spinVel.z += (-s.spinOffset.z * kRot - s.spinVel.z * dampRot) * dt;
          s.spinOffset.addScaledVector(s.spinVel, dt);

          const breath = Math.sin(elapsed * 1.15 + s.floatPhase) * s.floatAmp + hoverIntensity * 0.06;
          s.pivot.position.copy(s.restPos).addScaledVector(s.blastDir, breath).add(s.offset);
          s.pivot.rotation.set(
            s.restRot.x + s.spinOffset.x + s.hoverEnergy * 0.13,
            s.restRot.y + s.spinOffset.y + Math.sin(elapsed * 0.6 + s.floatPhase) * 0.045,
            s.restRot.z + s.spinOffset.z - s.hoverEnergy * 0.09
          );

          // Keep obsidian rock authentically dark & tactile — only razor-sharp seams ignite cleanly
          const glowBoost = Math.min(1, s.hoverEnergy + blastFlash * 0.85);
          s.mat.emissive.copy(sharedAccent);
          s.mat.emissiveIntensity = glowBoost * 0.085;

          s.edgeMat.color.copy(sharedAccent).lerp(whiteColor, glowBoost * 0.34);
          s.edgeMat.opacity = Math.min(0.92, s.baseEdgeOpacity + glowBoost * 0.5);
        }

        for (let i = 0; i < debrisItems.length; i++) {
          const d = debrisItems[i];
          d.blastVel.x += (-d.blastPos.x * 9.5 - d.blastVel.x * 2.8) * dt;
          d.blastVel.y += (-d.blastPos.y * 9.5 - d.blastVel.y * 2.8) * dt;
          d.blastVel.z += (-d.blastPos.z * 9.5 - d.blastVel.z * 2.8) * dt;
          d.blastPos.addScaledVector(d.blastVel, dt);

          const ang = d.angle + elapsed * d.speed;
          const expand = 1 + hoverIntensity * 0.1;
          debrisDummy.position.set(
            Math.cos(ang) * d.radius * expand + d.blastPos.x,
            d.y + Math.sin(elapsed * 0.7 + i) * 0.12 + d.blastPos.y,
            Math.sin(ang) * 0.95 + d.z * 0.35 + d.blastPos.z
          );
          d.rot.x += d.rotVel.x * dt * (1 + blastFlash * 2.8);
          d.rot.y += d.rotVel.y * dt * (1 + blastFlash * 2.8);
          d.rot.z += d.rotVel.z * dt;
          debrisDummy.rotation.copy(d.rot);
          debrisDummy.scale.copy(d.scale);
          debrisDummy.updateMatrix();
          debrisMesh.setMatrixAt(i, debrisDummy.matrix);
        }
        debrisMesh.instanceMatrix.needsUpdate = true;
        debrisMat.emissive.copy(sharedAccent);
        debrisMat.emissiveIntensity = hoverIntensity * 0.04 + blastFlash * 0.14;

        let dirtyParticles = false;
        for (let i = 0; i < maxParticles; i++) {
          if (pLife[i] <= 0) continue;
          dirtyParticles = true;
          pLife[i] += dt;
          if (pLife[i] >= pMaxLife[i]) {
            pLife[i] = 0;
            pPositions[i * 3 + 1] = -999;
            continue;
          }
          const drag = Math.pow(0.28, dt);
          pVel[i].multiplyScalar(drag);
          pPositions[i * 3 + 0] += pVel[i].x * dt;
          pPositions[i * 3 + 1] += pVel[i].y * dt;
          pPositions[i * 3 + 2] += pVel[i].z * dt;

          const fade = Math.pow(0.95, dt * 60);
          pColors[i * 3 + 0] *= fade;
          pColors[i * 3 + 1] *= fade;
          pColors[i * 3 + 2] *= fade;
        }
        if (dirtyParticles) {
          pGeo.attributes.position.needsUpdate = true;
          pGeo.attributes.color.needsUpdate = true;
        }

        if (ringA.visible) {
          ringAProgress += dt * 1.35;
          if (ringAProgress >= 1) ringA.visible = false;
          else ringMatA.uniforms.uProgress.value = ringAProgress;
        }
        if (ringB.visible) {
          ringBProgress += dt * 1.25;
          if (ringBProgress >= 1) ringB.visible = false;
          else if (ringBProgress >= 0) ringMatB.uniforms.uProgress.value = ringBProgress;
        }

        for (let i = 0; i < meteors.length; i++) {
          const m = meteors[i];
          if (!m.active) {
            m.cooldown -= dt;
            if (m.cooldown <= 0) launchMeteor(m);
            continue;
          }
          m.progress += dt / m.duration;
          if (m.progress >= 1) {
            m.active = false;
            m.group.visible = false;
            m.cooldown = 2.6 + Math.random() * 3.4;
            continue;
          }
          tmpVec.lerpVectors(m.start, m.end, THREE.MathUtils.smoothstep(m.progress, 0, 1));
          m.group.position.copy(tmpVec);
          const alpha = Math.pow(Math.sin(m.progress * Math.PI), 0.65);
          m.trailMat.uniforms.uOpacity.value = alpha * 0.78;
          m.headMat.opacity = alpha * 0.9;
        }

        stars.rotation.y = elapsed * 0.014;

        if (composer) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
      }

      scheduleNext(tick);
    };

    scheduleNext(tick);

    return () => {
      disposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (pollTimeoutId !== null) window.clearTimeout(pollTimeoutId);
      resizeObserver.disconnect();
      heroSection.removeEventListener('pointermove', handlePointerMove);
      heroSection.removeEventListener('pointerleave', handlePointerLeave);
      heroSection.removeEventListener('click', handleClick);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      disposables.forEach((g) => g.dispose());
      shards.forEach((s) => {
        s.mat.dispose();
        s.edgeMat.dispose();
      });
      debrisMat.dispose();
      innerCoreMat.dispose();
      innerHaloMat.dispose();
      pMat.dispose();
      starMat.dispose();
      ringMatA.dispose();
      ringMatB.dispose();
      meteors.forEach((m) => {
        m.trailMat.dispose();
        m.headMat.dispose();
      });
      basalt.dispose();
      sparkTex.dispose();
      envTarget.dispose();
      if (composer) composer.dispose();
      renderer.dispose();
      if (canvas.parentElement === mount) {
        mount.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[360px] sm:h-[440px] lg:absolute lg:inset-y-0 lg:right-0 lg:w-[58%] lg:h-auto overflow-hidden select-none bg-[#050506]"
    >
      {/* Subtle dark cosmic smoke texture behind the sculpted 3D shards */}
      <img
        src={FALLBACK_METEOR_IMAGE}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`absolute inset-0 w-full h-full object-cover object-center pointer-events-none transition-opacity duration-500 ${
          useFallback
            ? 'opacity-85 brightness-[0.8] contrast-[1.18]'
            : 'opacity-[0.14] blur-[3px] scale-105 brightness-[0.55] saturate-[0.4]'
        }`}
      />

      <div
        ref={mountRef}
        className="absolute inset-0 cursor-crosshair"
        aria-hidden="true"
      />

      <div className="hidden lg:block absolute inset-y-0 left-0 w-[34%] bg-gradient-to-r from-[#050506] via-[#050506]/65 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#050506] to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#050506] to-transparent pointer-events-none" />
    </div>
  );
};
