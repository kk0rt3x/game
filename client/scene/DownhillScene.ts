import * as THREE from 'three';
import { VEHICLES } from '../../shared/config.js';
import { getBaseSlopeY, getObstaclePos, getSurfaceY, getTrackCenterX, getTrackSlopeX } from '../../shared/trackMath.js';
import { getTrackById } from '../../shared/tracks/index.js';
import type {
  BiomeId,
  BuildSlotId,
  GameEvent,
  GameSnapshot,
  PartSlot,
  RacerState,
  TrackDef,
  UpgradeId,
  VehicleBuild,
} from '../../shared/types.js';
import {
  buildBuildModuleMesh,
  buildCloud,
  buildDetailedChassis,
  buildDetailedWheel,
  buildFlagGarland,
  buildFloatingIsland,
  buildGrandstand,
  buildHotAirBalloon,
  buildLeafyTree,
  buildWoodenFenceSegment,
  createBarrelTexture,
  createBoostTexture,
  createBuildingTexture,
  createCheckerTexture,
  createChevronSignTexture,
  createCrateTexture,
  createRampTexture,
  createRoadTexture,
  createRoundedBoxGeo,
  createShadowTexture,
  createSkyShaderMaterial,
  createWallTexture,
  enableShadows,
} from './ProceduralAssets.js';

interface VehicleVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  shadow: THREE.Mesh;
  scarf: THREE.Mesh;
  parts: Record<PartSlot, THREE.Object3D>;
  upgrades: Partial<Record<UpgradeId, THREE.Object3D>>;
  nitroFlame: THREE.Mesh;
  sideGlow: THREE.Group;
  shield: THREE.Mesh;
  labelEl: HTMLDivElement;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  life: number;
  maxLife: number;
  gravity: number;
  scale0: number;
}

interface BiomePalette {
  fog: number;
  stripe: number;
  sceneryA: number;
  sceneryB: number;
  abyss: number | null;
}

const BIOMES: Record<BiomeId, BiomePalette> = {
  alpine: { fog: 0x5cc5ff, stripe: 0xf4e8c1, sceneryA: 0x3ec957, sceneryB: 0x6c757d, abyss: null },
  rooftops: { fog: 0x2a1d4d, stripe: 0xffd15c, sceneryA: 0x23253a, sceneryB: 0xff5ca8, abyss: null },
  canyon: { fog: 0xe8a47c, stripe: 0xf5d7a1, sceneryA: 0xa84a28, sceneryB: 0xc96b3b, abyss: null },
  ice: { fog: 0x234570, stripe: 0xe8fbff, sceneryA: 0x9be7ff, sceneryB: 0x4ea8de, abyss: null },
  volcano: { fog: 0x45140e, stripe: 0xff7b29, sceneryA: 0x1e191c, sceneryB: 0xff4500, abyss: 0xff3b00 },
};

// 3D-рендер «Смертельного спуска» на Three.js с процедурными текстурами и детализированными тачками
export class DownhillScene {
  private container: HTMLElement;
  private overlayEl: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private skyDome!: THREE.Mesh;

  private trackGroup = new THREE.Group();
  private garageGroup = new THREE.Group();
  private garageCarGroup = new THREE.Group();
  private garageYaw = 0.65;
  private currentTrackId = '';
  private sweeperMeshes = new Map<string, THREE.Object3D>();
  private crateMeshes = new Map<string, THREE.Object3D>();
  private wallMeshes = new Map<string, THREE.Object3D>();
  private floatingAnimItems: Array<{ obj: THREE.Object3D; baseY: number; phase: number; amp: number }> = [];
  private vehicleVisuals = new Map<string, VehicleVisual>();
  private projectileMeshes = new Map<number, THREE.Object3D>();
  private mineMeshes = new Map<number, THREE.Object3D>();
  private laserMeshes = new Map<number, { ring: THREE.Mesh; beam: THREE.Mesh }>();
  private harpoonLines = new Map<number, THREE.Line>();

  private boostTex = createBoostTexture();
  private rampTex = createRampTexture();
  private wallTex = createWallTexture();
  private barrelTex = createBarrelTexture();
  private crateTex = createCrateTexture();
  private checkerTex = createCheckerTexture();
  private shadowTex = createShadowTexture();
  private buildingTex = createBuildingTexture();

  private particles: Particle[] = [];
  private unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private unitSphereGeo = new THREE.DodecahedronGeometry(0.6, 0);

  private clock = 0;
  private shakeIntensity = 0;
  private camPos = new THREE.Vector3(0, 12, -16);
  private camLook = new THREE.Vector3(0, 0, 20);
  private camRoll = 0;
  private processedEventIds = new Set<number>();

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(BIOMES.alpine.fog, 0.0036);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.2, 520);
    this.camera.position.copy(this.camPos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    container.appendChild(this.renderer.domElement);

    this.overlayEl = document.createElement('div');
    this.overlayEl.className = 'stage-overlay';
    container.appendChild(this.overlayEl);

    this.setupLightsAndSky();
    this.scene.add(this.trackGroup);
    this.setupGarageStage();
    this.buildTrack(getTrackById('track1'));

    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private setupLightsAndSky(): void {
    // Максимально выразительный свет и 4K мягкие тени (PCFSoftShadowMap 4096x4096)
    const hemi = new THREE.HemisphereLight(0xffffff, 0x6cb8ff, 0.78);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff5db, 2.0);
    this.sunLight.position.set(36, 62, 20);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(4096, 4096);
    this.sunLight.shadow.radius = 2.5;
    this.sunLight.shadow.camera.left = -36;
    this.sunLight.shadow.camera.right = 36;
    this.sunLight.shadow.camera.top = 48;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.camera.near = 12;
    this.sunLight.shadow.camera.far = 175;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);

    const rim = new THREE.DirectionalLight(0x6ecbff, 0.45);
    rim.position.set(-45, 35, -35);
    this.scene.add(rim);

    // GLSL-шейдер купола неба с сочным градиентом, диском солнца и перистыми облаками
    const skyGeo = new THREE.SphereGeometry(460, 32, 24);
    const skyMat = createSkyShaderMaterial('alpine');
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);
  }

  private buildTrack(track: TrackDef): void {
    this.currentTrackId = track.id;
    this.trackGroup.clear();
    this.sweeperMeshes.clear();
    this.crateMeshes.clear();
    this.wallMeshes.clear();
    this.floatingAnimItems = [];

    const pal = BIOMES[track.biome];
    // Чистая, очень лёгкая небесная дымка, чтобы сочный голубой цвет неба и облака не бледнели
    this.scene.fog = new THREE.FogExp2(pal.fog, track.biome === 'alpine' ? 0.00095 : 0.0026);
    const oldSkyMat = this.skyDome.material as THREE.Material;
    oldSkyMat.dispose();
    this.skyDome.material = createSkyShaderMaterial(track.biome);

    const slopeAngle = Math.atan(track.slope);
    const roadTex = createRoadTexture(track.biome);
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 });
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xa6ecff,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.85,
    });
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x8d6748, roughness: 0.8 });

    // Сегменты извилистой дороги с UV-текстурой асфальта и поребриков
    const sortedGaps = [...track.gaps].sort((a, b) => a.zStart - b.zStart);
    const segments: Array<{ z0: number; z1: number }> = [];
    let cursor = -30;
    for (const g of sortedGaps) {
      if (g.zStart > cursor) segments.push({ z0: cursor, z1: g.zStart });
      cursor = g.zEnd;
    }
    segments.push({ z0: cursor, z1: track.length + 120 });

    const width = track.halfWidth * 2;
    const skirtMat = new THREE.MeshStandardMaterial({
      color: track.biome === 'alpine' ? 0x6dd957 : 0x3b4054,
      roughness: 0.7,
    });
    const curbGeo = createRoundedBoxGeo(1.05, 0.36, 5.8, 0.08, 3);
    const curbRedMat = new THREE.MeshStandardMaterial({ color: 0xff4757, roughness: 0.45 });
    const curbWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfafcff, roughness: 0.45 });

    for (const seg of segments) {
      this.addCurvedRibbon(track, seg.z0, seg.z1, width, 0, 0, roadMat, true, 24);
      // Объёмные боковые стенки полотна (зелёная травяная кромка на небесных трассах!)
      this.addRoadSideSkirts(track, seg.z0, seg.z1, track.halfWidth, 2.2, skirtMat);

      // Объёмные скруглённые 3D красно-белые поребрики по краям дороги!
      let curbIdx = 0;
      for (let z = Math.ceil(seg.z0 / 6) * 6; z < seg.z1 - 3; z += 6) {
        const midZ = z + 3;
        const cx = getTrackCenterX(track, midZ);
        const y = getBaseSlopeY(track, midZ);
        const yaw = Math.atan(getTrackSlopeX(track, midZ));
        const mat = curbIdx++ % 2 === 0 ? curbRedMat : curbWhiteMat;
        for (const side of [-1, 1]) {
          const curb = new THREE.Mesh(curbGeo, mat);
          curb.position.set(cx + side * (track.halfWidth - 0.35), y + 0.14, midZ);
          curb.rotation.set(slopeAngle, yaw, 0);
          curb.castShadow = true;
          curb.receiveShadow = true;
          this.trackGroup.add(curb);
        }
      }

      if (track.hasGuardrails) {
        // Зелёные травяные обочины вдоль ограждений (как в Mario Kart 8)
        if (track.biome === 'alpine') {
          const grassStripMat = new THREE.MeshStandardMaterial({ color: 0x62d94e, roughness: 0.72 });
          for (const side of [-1, 1]) {
            this.addCurvedRibbon(
              track,
              seg.z0,
              seg.z1,
              4.6,
              side * (track.halfWidth + 2.25),
              -0.14,
              grassStripMat,
              true,
              24,
            );
          }
        }
        // Тёплые скруглённые деревянные заборчики вдоль обочины как на референсе!
        for (const side of [-1, 1]) {
          for (let z = Math.ceil(seg.z0 / 16) * 16; z < seg.z1 - 8; z += 16) {
            const fence = buildWoodenFenceSegment(14.5);
            const midZ = z + 7.25;
            fence.position.set(
              getTrackCenterX(track, midZ) + side * (track.halfWidth + 0.55),
              getBaseSlopeY(track, midZ),
              midZ,
            );
            fence.rotation.set(slopeAngle, Math.atan(getTrackSlopeX(track, midZ)), 0);
            this.trackGroup.add(fence);
          }
        }
      }
    }

    // Щиты-стрелки поворотов (как в Mario Kart 8) и гирлянды флажков на крутых виражах!
    if (track.curves) {
      const signLeftMat = new THREE.MeshStandardMaterial({ map: createChevronSignTexture(1), roughness: 0.4 });
      const signRightMat = new THREE.MeshStandardMaterial({ map: createChevronSignTexture(-1), roughness: 0.4 });
      const signGeo = createRoundedBoxGeo(6.4, 2.2, 0.42, 0.08, 3);
      for (const c of track.curves) {
        const dir: 1 | -1 = c.amp > 0 ? 1 : -1;
        const outerSide = -dir; // внешняя сторона виража
        const mat = dir === 1 ? signLeftMat : signRightMat;
        for (const frac of [0.22, 0.42, 0.62]) {
          const z = c.zStart + (c.zEnd - c.zStart) * frac;
          const cx = getTrackCenterX(track, z);
          const y = getBaseSlopeY(track, z);
          const sign = new THREE.Mesh(signGeo, mat);
          sign.position.set(cx + outerSide * (track.halfWidth + 2.2), y + 2.3, z);
          sign.rotation.y = Math.atan(getTrackSlopeX(track, z)) + outerSide * 0.42;
          sign.castShadow = true;
          this.trackGroup.add(sign);
        }
        // Праздничная гирлянда флажков при входе в вираж
        const gz = c.zStart + 20;
        const garland = buildFlagGarland(width + 4);
        garland.position.set(getTrackCenterX(track, gz), getBaseSlopeY(track, gz), gz);
        this.trackGroup.add(garland);
      }
    }

    // Золотые скоростные шорткаты
    const shortcutMat = new THREE.MeshStandardMaterial({
      map: this.boostTex,
      emissive: 0x154430,
      roughness: 0.35,
    });
    if (track.shortcuts) {
      for (const sc of track.shortcuts) {
        this.addCurvedRibbon(track, sc.zStart, sc.zEnd, sc.width, sc.xOffset, 0.16, shortcutMat, false, 14);
      }
    }

    // Разрушаемые кирпичные стены с предупреждающей лентой
    const wallMat = new THREE.MeshStandardMaterial({ map: this.wallTex, roughness: 0.7 });
    if (track.walls) {
      for (const w of track.walls) {
        const g = new THREE.Group();
        const block = new THREE.Mesh(new THREE.BoxGeometry(w.width, 3.6, 1.3), wallMat);
        block.position.y = 1.8;
        block.castShadow = true;
        block.receiveShadow = true;
        g.add(block);
        g.position.set(getTrackCenterX(track, w.z) + w.x, getBaseSlopeY(track, w.z), w.z);
        this.trackGroup.add(g);
        this.wallMeshes.set(w.id, g);
      }
    }

    // Мосты через пропасти
    for (const g of track.gaps) {
      if (g.bridgeX !== undefined && g.bridgeWidth !== undefined) {
        this.addCurvedRibbon(track, g.zStart - 1, g.zEnd + 1, g.bridgeWidth, g.bridgeX, -0.05, bridgeMat, true, 16);
      }
    }

    // Ледяные зоны
    for (const iz of track.iceZones) {
      this.addCurvedRibbon(track, iz.zStart, iz.zEnd, width - 0.8, 0, 0.08, iceMat, true, 20);
    }

    // Трамплины с контрастными стрелками-шевронами (верхняя грань точно совпадает с физической поверхностью!)
    const rampMat = new THREE.MeshStandardMaterial({ map: this.rampTex, roughness: 0.4 });
    for (const r of track.ramps) {
      const midZ = r.z + r.length * 0.5;
      const cx = getTrackCenterX(track, midZ);
      const baseMidY = getBaseSlopeY(track, midZ);
      const rampThickness = 0.72;
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(r.width, rampThickness, r.length), rampMat);
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      const rampPitch = Math.atan2(r.height, r.length);
      wedge.position.set(cx + r.x, baseMidY + r.height * 0.5 - rampThickness * 0.5, midZ);
      wedge.rotation.set(slopeAngle - rampPitch, Math.atan(getTrackSlopeX(track, midZ)), 0);
      this.trackGroup.add(wedge);
    }

    // Ускорительные плиты (анимированные бегущие стрелки!)
    const boostMat = new THREE.MeshBasicMaterial({ map: this.boostTex });
    for (const b of track.boostPads) {
      this.addCurvedRibbon(track, b.z, b.z + b.length, b.width, b.x, 0.12, boostMat, false, 10);
    }

    // Препятствия (TNT-бочки, гранёные скалы, полосатые маятники)
    const barrelMat = new THREE.MeshStandardMaterial({ map: this.barrelTex, roughness: 0.45 });
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.9, flatShading: true });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.55 });
    const sweeperMat = new THREE.MeshStandardMaterial({ color: 0xffbe0b, metalness: 0.5, roughness: 0.35 });

    for (const obs of track.obstacles) {
      const cx = getTrackCenterX(track, obs.z);
      const y = getBaseSlopeY(track, obs.z);
      if (obs.kind === 'barrel') {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius * 0.72, obs.radius * 0.72, 2.7, 12), barrelMat);
        mesh.position.set(cx + obs.x, y + 1.35, obs.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.trackGroup.add(mesh);
      } else if (obs.kind === 'boulder') {
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(obs.radius, 1), boulderMat);
        mesh.position.set(cx + obs.x, y + obs.radius * 0.72, obs.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.trackGroup.add(mesh);
      } else if (obs.kind === 'pillar') {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius * 0.7, obs.radius * 0.8, 6.5, 8), pillarMat);
        mesh.position.set(cx + obs.x, y + 3.25, obs.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.trackGroup.add(mesh);
      } else if (obs.kind === 'sweeper') {
        const g = new THREE.Group();
        const head = new THREE.Mesh(new THREE.OctahedronGeometry(obs.radius, 0), sweeperMat);
        head.position.y = 1.9;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 13, 8), pillarMat);
        pole.position.y = 8;
        g.add(head, pole);
        enableShadows(g, true, true);
        g.position.set(cx + obs.x, y, obs.z);
        this.trackGroup.add(g);
        this.sweeperMeshes.set(obs.id, g);
      }
    }

    // Ящики с боевыми гаджетами «?»
    const crateGeo = new THREE.BoxGeometry(2.2, 2.2, 2.2);
    const crateMat = new THREE.MeshStandardMaterial({
      map: this.crateTex,
      emissive: 0x442b00,
      roughness: 0.25,
    });
    for (const c of track.crates) {
      const mesh = new THREE.Mesh(crateGeo, crateMat);
      mesh.position.set(getTrackCenterX(track, c.z) + c.x, getBaseSlopeY(track, c.z) + 1.35, c.z);
      mesh.castShadow = true;
      this.trackGroup.add(mesh);
      this.crateMeshes.set(c.id, mesh);
    }

    // Финишные ворота с шашечкой и двумя наклонными флагами по бокам!
    const finCx = getTrackCenterX(track, track.length);
    const finY = getBaseSlopeY(track, track.length);
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x62708f, roughness: 0.5 });
    const bannerMat = new THREE.MeshBasicMaterial({ map: this.checkerTex, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 14.5, 8), gateMat);
      post.position.set(finCx + side * (track.halfWidth + 1.2), finY + 7.2, track.length);
      post.castShadow = true;
      this.trackGroup.add(post);

      // Наклонный финишный флаг с шашечкой
      const flagGroup = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 9, 6), gateMat);
      pole.position.y = 4.5;
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.8, 0.1), bannerMat);
      cloth.position.set(side * 2.2, 7.4, 0);
      flagGroup.add(pole, cloth);
      enableShadows(flagGroup, true, false);
      flagGroup.position.set(finCx + side * (track.halfWidth + 2.4), finY + 4.5, track.length - 1);
      flagGroup.rotation.z = -side * 0.35;
      this.trackGroup.add(flagGroup);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 4.2, 3.6, 1.2), bannerMat);
    topBar.position.set(finCx, finY + 13.4, track.length);
    topBar.castShadow = true;
    this.trackGroup.add(topBar);

    this.buildScenery(track, pal);
  }

  private addCurvedRibbon(
    track: TrackDef,
    z0: number,
    z1: number,
    width: number,
    xOffset: number,
    yOffset: number,
    mat: THREE.Material,
    receiveShadow: boolean,
    tileLen: number,
  ): void {
    // Мелкий шаг 4 м — идеально точное повторение кривой без проваливания колёс в поворотах!
    const step = 4;
    const steps = Math.max(2, Math.ceil((z1 - z0) / step));
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const half = width * 0.5;

    for (let i = 0; i <= steps; i++) {
      const z = z0 + ((z1 - z0) * i) / steps;
      const cx = getTrackCenterX(track, z) + xOffset;
      const y = getBaseSlopeY(track, z) + yOffset;
      const v = (z - z0) / tileLen;
      positions.push(cx - half, y, z);
      positions.push(cx + half, y, z);
      uvs.push(0, v, 1, v);
      if (i < steps) {
        const base = i * 2;
        // Нормаль вверх (+Y), чтобы дорога была видна сверху и принимала свет/тени
        indices.push(base, base + 2, base + 1);
        indices.push(base + 1, base + 2, base + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = receiveShadow;
    this.trackGroup.add(mesh);
  }

  private addRoadSideSkirts(
    track: TrackDef,
    z0: number,
    z1: number,
    halfWidth: number,
    depth: number,
    mat: THREE.Material,
  ): void {
    const step = 4;
    const steps = Math.max(2, Math.ceil((z1 - z0) / step));
    for (const side of [-1, 1]) {
      const positions: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i <= steps; i++) {
        const z = z0 + ((z1 - z0) * i) / steps;
        const x = getTrackCenterX(track, z) + side * halfWidth;
        const y = getBaseSlopeY(track, z);
        positions.push(x, y, z, x, y - depth, z);
        if (i < steps) {
          const b = i * 2;
          if (side === -1) {
            indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          } else {
            indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      this.trackGroup.add(new THREE.Mesh(geo, mat));
    }
  }

  private buildScenery(track: TrackDef, pal: BiomePalette): void {
    const bldgMat = new THREE.MeshStandardMaterial({ map: this.buildingTex, roughness: 0.5 });
    const neonMat = new THREE.MeshBasicMaterial({ color: pal.sceneryB });
    const mesaMat = new THREE.MeshStandardMaterial({ color: pal.sceneryA, roughness: 0.85, flatShading: true });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x8be9ff,
      emissive: 0x165570,
      roughness: 0.15,
      metalness: 0.3,
    });
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x221b1e, roughness: 0.9, flatShading: true });

    const balloonPalettes: Array<[number, number]> = [
      [0xff4d6d, 0xffd166],
      [0x3a86ff, 0xffffff],
      [0xff9f1c, 0x2ec4b6],
      [0x8338ec, 0xffbe0b],
    ];
    const slopeAngle = Math.atan(track.slope);

    // Зрительские трибуны у старта и перед финишем (живая атмосфера гоночного шоу!)
    if (track.biome === 'alpine' || track.biome === 'canyon' || track.biome === 'rooftops') {
      for (const gz of [28, 66, track.length - 42]) {
        const gcx = getTrackCenterX(track, gz);
        const gy = getBaseSlopeY(track, gz);
        const gyaw = Math.atan(getTrackSlopeX(track, gz));
        for (const side of [-1, 1]) {
          const stand = buildGrandstand();
          stand.position.set(gcx + side * (track.halfWidth + 7.5), gy - 0.6, gz);
          stand.rotation.set(slopeAngle * 0.6, gyaw - side * (Math.PI / 2), 0);
          this.trackGroup.add(stand);
        }
      }
    }

    for (let z = 0; z <= track.length + 80; z += 44) {
      const cx = getTrackCenterX(track, z);
      const y = getBaseSlopeY(track, z);
      const stepIdx = Math.round(z / 44);
      for (const side of [-1, 1]) {
        const x = cx + side * (track.halfWidth + 18 + ((z * 7) % 16));
        if (track.biome === 'alpine') {
          // Парящие небесные острова с травой, ёлками, лиственными деревьями, водопадами и маяками!
          const isBig = stepIdx % 3 === 0 && side === 1;
          const island = buildFloatingIsland(isBig, isBig ? 1.28 : 0.85 + ((z * 3) % 3) * 0.14);
          const iy = y + (isBig ? 5 : -2 + ((z * 5) % 9));
          island.position.set(x + side * (isBig ? 10 : 4), iy, z);
          island.rotation.y = (z * 0.05 + side) % Math.PI;
          this.trackGroup.add(island);
          this.floatingAnimItems.push({ obj: island, baseY: iy, phase: z * 0.04 + side, amp: 1.1 });

          // Далёкие парящие островки выше в небе для глубины панорамы
          if (stepIdx % 2 === 0) {
            const farIsl = buildFloatingIsland(false, 0.58);
            const fy = y + 24;
            farIsl.position.set(cx + side * 66, fy, z + 20);
            this.trackGroup.add(farIsl);
            this.floatingAnimItems.push({ obj: farIsl, baseY: fy, phase: z * 0.07 - side, amp: 1.5 });
          }

          // Пышные лиственные деревья прямо на зелёной обочине за забором
          if (track.hasGuardrails && stepIdx % 2 === (side === 1 ? 0 : 1) && z > 85 && z < track.length - 65) {
            const tree = buildLeafyTree();
            tree.position.set(cx + side * (track.halfWidth + 3.4), y - 0.15, z + 10);
            tree.scale.setScalar(0.85 + ((z * 11) % 3) * 0.12);
            enableShadows(tree, true, true);
            this.trackGroup.add(tree);
          }
        } else if (track.biome === 'rooftops') {
          const h = 42 + ((z * 13) % 36);
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(13, h, 15), bldgMat);
          bldg.position.set(x + side * 6, y - h * 0.32, z);
          this.trackGroup.add(bldg);
          const neon = new THREE.Mesh(new THREE.BoxGeometry(13.3, 1.0, 15.3), neonMat);
          neon.position.set(x + side * 6, y + h * 0.18, z);
          this.trackGroup.add(neon);
        } else if (track.biome === 'canyon') {
          const mesa = new THREE.Mesh(new THREE.CylinderGeometry(5, 9, 30, 7), mesaMat);
          mesa.position.set(x + side * 5, y + 4, z);
          this.trackGroup.add(mesa);
        } else if (track.biome === 'ice') {
          const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(5.5, 0), crystalMat);
          crystal.scale.set(0.65, 2.3, 0.65);
          crystal.position.set(x, y + 6, z);
          this.trackGroup.add(crystal);
        } else {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(6, 22, 6), peakMat);
          spike.position.set(x, y + 7, z);
          this.trackGroup.add(spike);
        }
      }

      // Яркие воздушные шары (монгольфьеры) высоко в небе!
      if ((track.biome === 'alpine' || track.biome === 'canyon') && stepIdx % 4 === 1) {
        const [colA, colB] = balloonPalettes[stepIdx % balloonPalettes.length];
        const balloon = buildHotAirBalloon(colA, colB);
        const side = stepIdx % 8 === 1 ? -1 : 1;
        const by = y + 26 + ((z * 3) % 12);
        balloon.position.set(cx + side * (46 + ((z * 5) % 24)), by, z + 18);
        balloon.scale.setScalar(1.35);
        this.trackGroup.add(balloon);
        this.floatingAnimItems.push({ obj: balloon, baseY: by, phase: z * 0.03, amp: 2.2 });
      }

      // Плотное облачное море под трассой и пушистые облака по краям горизонта!
      if (track.biome === 'alpine' || track.biome === 'canyon') {
        const cloudHigh = buildCloud();
        cloudHigh.position.set(cx + (stepIdx % 2 === 0 ? -52 : 52), y + 28, z + 15);
        cloudHigh.scale.setScalar(1.45);
        const cloudMid = buildCloud();
        cloudMid.position.set(cx + (stepIdx % 2 === 0 ? 38 : -38), y - 16, z + 26);
        cloudMid.scale.setScalar(2.1);
        const cloudSea = buildCloud();
        cloudSea.position.set(cx + ((stepIdx % 3) - 1) * 26, y - 34, z + 10);
        cloudSea.scale.set(3.4, 1.8, 3.2);
        this.trackGroup.add(cloudHigh, cloudMid, cloudSea);
      }
    }

    // Лава внизу на вулкане; на Альпах — открытое облачное небо (парящие острова!)
    if (pal.abyss !== null) {
      const lavaMat = new THREE.MeshBasicMaterial({ color: pal.abyss });
      const lava = new THREE.Mesh(new THREE.PlaneGeometry(300, track.length + 340), lavaMat);
      lava.rotation.x = -Math.PI / 2 + Math.atan(track.slope);
      lava.position.set(0, getBaseSlopeY(track, track.length * 0.5) - 24, track.length * 0.5);
      this.trackGroup.add(lava);
    } else if (track.biome === 'ice' || track.biome === 'canyon') {
      const groundColor = track.biome === 'ice' ? 0x1b3b64 : 0x9c4a26;
      const groundMat = new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.95 });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(340, track.length + 340), groundMat);
      ground.rotation.x = -Math.PI / 2 + Math.atan(track.slope);
      ground.position.set(0, getBaseSlopeY(track, track.length * 0.5) - 2.3, track.length * 0.5);
      this.trackGroup.add(ground);
    }
  }

  private setupGarageStage(): void {
    // 3D-подиум конструктора на вершине склона
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.9, 0.55, 24),
      new THREE.MeshStandardMaterial({ color: 0x242731, metalness: 0.4, roughness: 0.5 }),
    );
    base.position.y = -0.28;
    base.receiveShadow = true;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.1, 4.38, 32),
      new THREE.MeshBasicMaterial({ color: 0xe84828, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;

    this.garageGroup.add(base, ring, this.garageCarGroup);
    // Декор за подиумом гаража: парящий остров, воздушный шар и пушистые облака на фоне голубого неба
    const gIsland = buildFloatingIsland(true, 0.72);
    gIsland.position.set(16, -2, -26);
    const gBalloon = buildHotAirBalloon(0xff4d6d, 0xffd166);
    gBalloon.position.set(-14, 6, -34);
    gBalloon.scale.setScalar(0.85);
    const gCloudA = buildCloud();
    gCloudA.position.set(-22, -4, -22);
    gCloudA.scale.setScalar(1.1);
    const gCloudB = buildCloud();
    gCloudB.position.set(24, 9, -40);
    gCloudB.scale.setScalar(1.25);
    this.garageGroup.add(gIsland, gBalloon, gCloudA, gCloudB);

    // Поднимаем подиум выше склона, чтобы машина стояла чисто на фоне неба и островов
    this.garageGroup.position.set(0, 18, -45);
    this.scene.add(this.garageGroup);
  }

  public setGaragePreview(build: VehicleBuild): void {
    this.garageCarGroup.clear();
    const vDef = VEHICLES[build.chassis];
    buildDetailedChassis(build.chassis, this.garageCarGroup, '#e84828', vDef.accentHex);

    const wy = build.wheels === 'wheels_monster' ? 0.84 : 0.6;
    for (const [x, z] of [
      [-1.2, 1.15],
      [1.2, 1.15],
      [-1.2, -1.15],
      [1.2, -1.15],
    ] as const) {
      const w = buildDetailedWheel(build.wheels);
      w.position.set(x, wy, z);
      this.garageCarGroup.add(w);
    }

    const slots: BuildSlotId[] = ['front', 'rear', 'top', 'sideL', 'sideR'];
    for (const sl of slots) {
      const mesh = buildBuildModuleMesh(sl, build[sl]);
      if (mesh) this.garageCarGroup.add(mesh);
    }
    enableShadows(this.garageCarGroup, true, true);
  }

  public rotateGarage(deltaX: number): void {
    this.garageYaw += deltaX * 0.01;
  }

  private getOrCreateVehicle(racer: RacerState): VehicleVisual {
    const existing = this.vehicleVisuals.get(racer.id);
    if (existing) return existing;

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const vDef = VEHICLES[racer.vehicle];
    const { roof, scarf } = buildDetailedChassis(racer.vehicle, bodyGroup, racer.colorHex, vDef.accentHex);

    // 4 колеса / лыжи / пружины / монстр-шины из сборки игрока!
    const wheelKind = racer.build?.wheels ?? 'wheels_std';
    const wy = wheelKind === 'wheels_monster' ? 0.84 : 0.6;
    const makeWheel = (x: number, z: number): THREE.Group => {
      const w = buildDetailedWheel(wheelKind);
      w.position.set(x, wy, z);
      bodyGroup.add(w);
      return w;
    };

    const parts: Record<PartSlot, THREE.Object3D> = {
      wheelFL: makeWheel(-1.2, 1.15),
      wheelFR: makeWheel(1.2, 1.15),
      wheelRL: makeWheel(-1.2, -1.15),
      wheelRR: makeWheel(1.2, -1.15),
      roof,
    };

    // Все модули, которые игрок сам поставил в конструкторе!
    if (racer.build) {
      const slots: BuildSlotId[] = ['front', 'rear', 'top', 'sideL', 'sideR'];
      for (const sl of slots) {
        const modMesh = buildBuildModuleMesh(sl, racer.build[sl]);
        if (modMesh) bodyGroup.add(modMesh);
      }
    }

    // Включаем реальные тени на всех деталях машины
    enableShadows(bodyGroup, true, true);

    // Мягкая контактная тень под тачкой
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 4.6),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.08;
    root.add(shadow);

    // Пламя нитро сзади
    const nitroFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.6, 2.8, 10),
      new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.88 }),
    );
    nitroFlame.rotation.x = -Math.PI / 2;
    nitroFlame.position.set(0, 0.9, -2.6);
    nitroFlame.visible = false;
    bodyGroup.add(nitroFlame);

    // Голубое неоновое свечение скорости по бокам тачки (как на референсе!)
    const sideGlow = new THREE.Group();
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0x4de8ff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const sx of [-1.45, 1.45]) {
      const streak = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.8, 8), glowMat);
      streak.rotation.x = -Math.PI / 2;
      streak.position.set(sx, 0.72, -0.6);
      sideGlow.add(streak);
    }
    sideGlow.visible = false;
    bodyGroup.add(sideGlow);

    // Плавный полупрозрачный энергощит при возрождении (вместо раздражающего мигания!)
    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(2.35, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0x4de8ff,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    );
    shield.position.y = 1.15;
    shield.visible = false;
    bodyGroup.add(shield);

    const upgrades = this.buildUpgradeAttachments(bodyGroup);
    this.scene.add(root);

    const labelEl = document.createElement('div');
    labelEl.className = 'racer-tag';
    labelEl.style.borderColor = racer.colorHex;
    this.overlayEl.appendChild(labelEl);

    const vis: VehicleVisual = {
      root,
      bodyGroup,
      shadow,
      scarf,
      parts,
      upgrades,
      nitroFlame,
      sideGlow,
      shield,
      labelEl,
    };
    this.vehicleVisuals.set(racer.id, vis);
    return vis;
  }

  private buildUpgradeAttachments(parent: THREE.Group): Partial<Record<UpgradeId, THREE.Object3D>> {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xffbe0b, metalness: 0.65, roughness: 0.25 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x00e5ff, roughness: 0.3 });
    const jetMat = new THREE.MeshStandardMaterial({ color: 0xff5252, metalness: 0.55, roughness: 0.35 });
    const cageMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.75, roughness: 0.25 });

    const ramPlow = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 0.65), steelMat);
    ramPlow.position.set(0, 0.75, 2.0);
    ramPlow.rotation.x = 0.32;
    ramPlow.visible = false;
    parent.add(ramPlow);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 1.35), wingMat);
    wings.position.set(0, 1.35, -0.1);
    wings.visible = false;
    parent.add(wings);

    const turbo = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 1.45, 10), jetMat);
    turbo.rotation.x = Math.PI / 2;
    turbo.position.set(0, 1.25, -1.95);
    turbo.visible = false;
    parent.add(turbo);

    const cage = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 1.55, 2.85),
      new THREE.MeshBasicMaterial({ color: 0x90e0ef, wireframe: true }),
    );
    cage.position.set(0, 1.35, 0);
    cage.visible = false;
    parent.add(cage);

    const spikes = new THREE.Group();
    for (const side of [-1, 1]) {
      for (const z of [-0.8, 0, 0.8]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 6), cageMat);
        sp.rotation.z = -side * (Math.PI / 2);
        sp.position.set(side * 1.42, 0.85, z);
        spikes.add(sp);
      }
    }
    spikes.visible = false;
    parent.add(spikes);

    return { ram_plow: ramPlow, glider_wings: wings, turbo_jet: turbo, steel_cage: cage, spike_bumpers: spikes };
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number,
    scale = 0.45,
  ): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 220) break;
      const mesh = new THREE.Mesh(this.unitSphereGeo, mat);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(scale);
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random() * 0.9) * speed;
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * sp,
        vy: (0.4 + Math.random() * 0.9) * speed,
        vz: Math.sin(ang) * sp,
        rotX: (Math.random() - 0.5) * 8,
        rotY: (Math.random() - 0.5) * 8,
        life: 0.65 + Math.random() * 0.45,
        maxLife: 1.1,
        gravity: 24,
        scale0: scale,
      });
    }
  }

  private spawnFlyingPart(x: number, y: number, z: number, colorHex: number): void {
    if (this.particles.length > 220) return;
    const mesh = new THREE.Mesh(
      this.unitBoxGeo,
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.6 }),
    );
    mesh.position.set(x, y, z);
    mesh.scale.set(0.75, 0.45, 0.85);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 18,
      vy: 10 + Math.random() * 9,
      vz: (Math.random() - 0.5) * 14,
      rotX: (Math.random() - 0.5) * 12,
      rotY: (Math.random() - 0.5) * 12,
      life: 1.6,
      maxLife: 1.6,
      gravity: 28,
      scale0: 0.8,
    });
  }

  public addShake(amount: number): void {
    this.shakeIntensity = Math.min(1.8, Math.max(this.shakeIntensity, amount));
  }

  public update(dt: number, snap: GameSnapshot | null, myRacerId: string, lookBack = false): void {
    this.clock += dt;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.2);
    // Анимируем бегущие вперёд стрелки ускорителей и плавное парение островов/шаров!
    this.boostTex.offset.y -= dt * 2.2;
    for (const item of this.floatingAnimItems) {
      item.obj.position.y = item.baseY + Math.sin(this.clock * 1.15 + item.phase) * item.amp;
    }

    if (!snap) {
      // Режим 3D-гаража: показываем подиум с собираемой тачкой правее левой панели!
      this.garageGroup.visible = true;
      this.garageYaw += dt * 0.35;
      this.garageCarGroup.rotation.y = this.garageYaw;
      const gp = this.garageGroup.position;
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(gp.x - 3.2, gp.y + 3.4, gp.z + 9.2);
      this.camera.lookAt(gp.x - 1.4, gp.y + 1.0, gp.z);
      this.skyDome.position.copy(this.camera.position);
      this.sunLight.position.set(gp.x + 12, gp.y + 22, gp.z + 15);
      this.sunLight.target.position.copy(gp);
      this.sunLight.target.updateMatrixWorld();
      this.updateParticles(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.garageGroup.visible = false;

    if (snap.trackId !== this.currentTrackId) {
      this.buildTrack(getTrackById(snap.trackId));
      this.clearDynamicVisuals();
    }

    const track = getTrackById(snap.trackId);

    for (const obs of track.obstacles) {
      if (obs.kind !== 'sweeper') continue;
      const mesh = this.sweeperMeshes.get(obs.id);
      if (mesh) {
        const pos = getObstaclePos(track, obs, snap.raceTime);
        mesh.position.set(pos.x, pos.y, pos.z);
        mesh.rotation.y = this.clock * 4;
      }
    }

    for (const c of snap.crates) {
      const mesh = this.crateMeshes.get(c.id);
      if (mesh) {
        mesh.visible = c.respawnTimer <= 0;
        mesh.rotation.y = this.clock * 2.2;
        mesh.position.y = c.y + Math.sin(this.clock * 3.5 + c.z) * 0.3;
      }
    }

    const brokenSet = new Set(snap.brokenWalls);
    for (const [id, wallMesh] of this.wallMeshes) {
      wallMesh.visible = !brokenSet.has(id);
    }

    this.processEvents(snap.events, myRacerId);

    const activeIds = new Set<string>();
    let focusRacer: RacerState | null = null;
    for (const r of snap.racers) {
      activeIds.add(r.id);
      if (r.id === myRacerId) focusRacer = r;
      this.syncRacerVisual(r, track, dt, r.id === myRacerId);
    }
    if (!focusRacer && snap.racers.length > 0) focusRacer = snap.racers[0];

    for (const [id, vis] of this.vehicleVisuals) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.root);
        vis.labelEl.remove();
        this.vehicleVisuals.delete(id);
      }
    }

    this.syncProjectiles(snap);
    this.syncMines(snap);
    this.syncLasers(snap);
    this.syncHarpoons(snap);

    if (focusRacer) {
      const speedRatio = Math.min(1, focusRacer.vz / 62);
      const targetFov = 58 + speedRatio * 18 + (focusRacer.nitroTimer > 0 ? 6 : 0);
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();

      const slopeX = getTrackSlopeX(track, focusRacer.z);
      const lookAheadCx = getTrackCenterX(track, focusRacer.z + 28);
      const desiredCam = lookBack
        ? new THREE.Vector3(focusRacer.x - slopeX * 4, focusRacer.y + 5.6, focusRacer.z + 13.5)
        : new THREE.Vector3(
            focusRacer.x * 0.86 + lookAheadCx * 0.14 - slopeX * 5.2,
            focusRacer.y + 6.5,
            focusRacer.z - 12.8,
          );
      const desiredLook = lookBack
        ? new THREE.Vector3(focusRacer.x, focusRacer.y + 1.2, focusRacer.z - 32)
        : new THREE.Vector3(
            focusRacer.x * 0.45 + lookAheadCx * 0.55,
            focusRacer.y + 0.8,
            focusRacer.z + 28,
          );

      if (lookBack) {
        this.camPos.copy(desiredCam);
        this.camLook.copy(desiredLook);
      } else {
        this.camPos.lerp(desiredCam, Math.min(1, dt * 9));
        this.camLook.lerp(desiredLook, Math.min(1, dt * 11));
      }

      const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 1.4;
      const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 1.4;
      this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
      this.camera.lookAt(this.camLook);

      // Динамический крен камеры в поворотах и при дрифте
      const targetRoll = -focusRacer.vx * 0.0032;
      this.camRoll += (targetRoll - this.camRoll) * Math.min(1, dt * 7);
      this.camera.rotateZ(this.camRoll);
      this.skyDome.position.copy(this.camera.position);

      // Снаппинг позиции солнца по сетке 2 м убирает мерцание 4K-теней при езде
      const sx = Math.round(focusRacer.x * 0.5) * 2;
      const sy = Math.round(focusRacer.y * 0.5) * 2;
      const sz = Math.round((focusRacer.z + 12) * 0.5) * 2;
      this.sunLight.position.set(sx + 34, sy + 56, sz + 14);
      this.sunLight.target.position.set(sx, sy, sz);
      this.sunLight.target.updateMatrixWorld();
    }

    this.updateParticles(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private syncRacerVisual(r: RacerState, track: TrackDef, dt: number, isMe: boolean): void {
    const vis = this.getOrCreateVehicle(r);
    vis.root.visible = r.respawnTimer <= 0 || r.tumbling;

    const lerpXZ = Math.min(1, dt * 20);
    // При телепорте/респауне (скачок > 8 м) не тянем машину под склон, а ставим сразу
    if (Math.hypot(r.x - vis.root.position.x, r.z - vis.root.position.z) > 8) {
      vis.root.position.set(r.x, r.y, r.z);
    } else {
      vis.root.position.x += (r.x - vis.root.position.x) * lerpXZ;
      vis.root.position.z += (r.z - vis.root.position.z) * lerpXZ;
    }

    // Вычисляем точную высоту дороги прямо под ТЕКУЩЕЙ визуальной позицией (x, z),
    // чтобы интерполяция на скорости и на трамплинах НИКОГДА не утапливала колёса в дорогу!
    const visSurfY = getSurfaceY(track, vis.root.position.x, vis.root.position.z);
    const rollLift = r.grounded && !r.tumbling ? Math.abs(r.roll) * 0.42 + 0.04 : 0;

    if (r.grounded && visSurfY !== null && !r.tumbling) {
      vis.root.position.y = visSurfY + rollLift;
    } else {
      const targetY = r.y + rollLift;
      vis.root.position.y += (targetY - vis.root.position.y) * Math.min(1, dt * 24);
      if (visSurfY !== null && vis.root.position.y < visSurfY + 0.04) {
        vis.root.position.y = visSurfY + 0.04;
      }
    }

    const trickSpin = r.doingTrick ? this.clock * 14 : 0;
    vis.bodyGroup.rotation.set(r.pitch, r.yaw, r.roll + trickSpin);
    vis.shadow.visible = r.grounded && !r.tumbling;
    vis.shadow.rotation.x = -Math.PI / 2 + Math.atan(track.slope);

    // Развевающийся шарфик водителя на ветру
    vis.scarf.rotation.y = Math.sin(this.clock * 18 + r.z * 0.2) * 0.35;
    vis.scarf.rotation.x = Math.cos(this.clock * 14) * 0.15;

    for (const slot of Object.keys(vis.parts) as PartSlot[]) {
      const intact = !r.brokenParts.includes(slot);
      vis.parts[slot].visible = intact;
      if (intact && slot !== 'roof') {
        vis.parts[slot].rotation.x += r.vz * dt * 0.9;
      }
    }

    if (r.respawnTimer <= 0 && !r.finished) {
      if (r.driftCharge >= 1.5 && Math.random() < 0.85) {
        this.spawnBurst(r.x, r.y + 0.35, r.z - 1.5, 0xff5e00, 2, 7, 0.3);
      } else if (r.driftCharge >= 0.7 && Math.random() < 0.7) {
        this.spawnBurst(r.x, r.y + 0.35, r.z - 1.5, 0x38e8ff, 2, 6, 0.26);
      } else if (r.grounded && Math.abs(r.vx) > 9 && Math.random() < 0.45) {
        this.spawnBurst(r.x, r.y + 0.3, r.z - 1.4, 0xffd15c, 1, 5, 0.22);
      }
      if (r.dashTimer > 0 && Math.random() < 0.85) {
        this.spawnBurst(r.x, r.y + 0.7, r.z - 1.5, 0xffd15c, 2, 9, 0.32);
      }
      if (r.hp < r.maxHp * 0.55 && Math.random() < 0.35) {
        this.spawnBurst(r.x, r.y + 1.4, r.z + 0.5, 0x3b3f4a, 1, 4, 0.38);
      }
    }

    for (const [upId, mesh] of Object.entries(vis.upgrades)) {
      if (mesh) mesh.visible = r.upgrades.includes(upId as UpgradeId);
    }

    const boosting = r.nitroTimer > 0 || r.boostTimer > 0;
    vis.nitroFlame.visible = boosting;
    if (boosting) {
      vis.nitroFlame.scale.set(1, 0.8 + Math.random() * 0.6, 1);
    }

    // Голубое свечение по бокам на высокой скорости или бусте
    const fastGlow = boosting || r.vz > 36 || r.dashTimer > 0;
    vis.sideGlow.visible = fastGlow && r.respawnTimer <= 0;
    if (fastGlow) {
      vis.sideGlow.scale.set(1, 1, 0.85 + Math.random() * 0.45);
    }

    // Никакого мигания — плавный энергощит при неуязвимости после возрождения!
    vis.bodyGroup.visible = true;
    vis.shield.visible = r.invulnTimer > 0 && r.respawnTimer <= 0;
    if (vis.shield.visible) {
      const mat = vis.shield.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.min(0.32, (r.invulnTimer / 2.0) * 0.32);
    }

    if (isMe || r.respawnTimer > 0) {
      vis.labelEl.classList.add('hidden');
    } else {
      const proj = new THREE.Vector3(vis.root.position.x, vis.root.position.y + 3.0, vis.root.position.z);
      proj.project(this.camera);
      if (proj.z < 1 && proj.z > -1) {
        const w = this.renderer.domElement.clientWidth;
        const h = this.renderer.domElement.clientHeight;
        vis.labelEl.textContent = `#${r.place} ${r.name}`;
        vis.labelEl.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
        vis.labelEl.style.top = `${(-proj.y * 0.5 + 0.5) * h - (r.place % 3) * 14}px`;
        vis.labelEl.classList.remove('hidden');
      } else {
        vis.labelEl.classList.add('hidden');
      }
    }
  }

  private syncProjectiles(snap: GameSnapshot): void {
    const alive = new Set<number>();
    for (const p of snap.projectiles) {
      alive.add(p.id);
      let mesh = this.projectileMeshes.get(p.id);
      if (!mesh) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.35, 2.2, 8),
          new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
        );
        body.rotation.x = Math.PI / 2;
        const tip = new THREE.Mesh(
          new THREE.ConeGeometry(0.32, 0.7, 8),
          new THREE.MeshBasicMaterial({ color: 0xffd15c }),
        );
        tip.rotation.x = Math.PI / 2;
        tip.position.z = 1.4;
        g.add(body, tip);
        this.scene.add(g);
        this.projectileMeshes.set(p.id, g);
        mesh = g;
      }
      mesh.position.set(p.x, p.y, p.z);
    }
    for (const [id, mesh] of this.projectileMeshes) {
      if (!alive.has(id)) {
        this.scene.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }
  }

  private syncMines(snap: GameSnapshot): void {
    const alive = new Set<number>();
    for (const m of snap.mines) {
      alive.add(m.id);
      let mesh = this.mineMeshes.get(m.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.9, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xff2a55 }),
        );
        this.scene.add(mesh);
        this.mineMeshes.set(m.id, mesh);
      }
      mesh.position.set(m.x, m.y, m.z);
      mesh.scale.setScalar(1 + Math.sin(this.clock * 12) * 0.2);
    }
    for (const [id, mesh] of this.mineMeshes) {
      if (!alive.has(id)) {
        this.scene.remove(mesh);
        this.mineMeshes.delete(id);
      }
    }
  }

  private syncLasers(snap: GameSnapshot): void {
    const alive = new Set<number>();
    for (const l of snap.lasers) {
      alive.add(l.id);
      let pair = this.laserMeshes.get(l.id);
      if (!pair) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(4.5, 6.2, 24),
          new THREE.MeshBasicMaterial({ color: 0xff2a55, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(2.8, 2.8, 160, 14),
          new THREE.MeshBasicMaterial({ color: 0x66f0ff, transparent: true, opacity: 0.82 }),
        );
        beam.visible = false;
        this.scene.add(ring, beam);
        pair = { ring, beam };
        this.laserMeshes.set(l.id, pair);
      }
      pair.ring.position.set(l.x, l.y + 0.3, l.z);
      pair.ring.scale.setScalar(0.8 + Math.sin(this.clock * 18) * 0.2);
      pair.beam.visible = l.fired;
      pair.beam.position.set(l.x, l.y + 80, l.z);
    }
    for (const [id, pair] of this.laserMeshes) {
      if (!alive.has(id)) {
        this.scene.remove(pair.ring, pair.beam);
        this.laserMeshes.delete(id);
      }
    }
  }

  private syncHarpoons(snap: GameSnapshot): void {
    const alive = new Set<number>();
    for (const h of snap.harpoons) {
      alive.add(h.id);
      const from = snap.racers.find((r) => r.id === h.fromId);
      const to = snap.racers.find((r) => r.id === h.toId);
      if (!from || !to) continue;

      let line = this.harpoonLines.get(h.id);
      const pts = [
        new THREE.Vector3(from.x, from.y + 1.2, from.z),
        new THREE.Vector3(to.x, to.y + 1.2, to.z),
      ];
      if (!line) {
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffd15c }));
        this.scene.add(line);
        this.harpoonLines.set(h.id, line);
      } else {
        line.geometry.setFromPoints(pts);
      }
    }
    for (const [id, line] of this.harpoonLines) {
      if (!alive.has(id)) {
        this.scene.remove(line);
        line.geometry.dispose();
        this.harpoonLines.delete(id);
      }
    }
  }

  private processEvents(events: GameEvent[], myRacerId: string): void {
    for (const ev of events) {
      if (this.processedEventIds.has(ev.id)) continue;
      this.processedEventIds.add(ev.id);

      if (ev.type === 'explosion') {
        this.spawnBurst(ev.x, ev.y, ev.z, 0xff6b00, 18, 18, 0.7);
        this.spawnBurst(ev.x, ev.y, ev.z, 0xffd15c, 10, 14, 0.45);
        this.spawnFlyingPart(ev.x, ev.y + 1.4, ev.z, 0x38e8ff);
        this.addShake(1.1);
      } else if (ev.type === 'wall_break') {
        for (let i = 0; i < 8; i++) {
          this.spawnFlyingPart(
            ev.x + (Math.random() - 0.5) * 4,
            ev.y + Math.random() * 2,
            ev.z,
            i % 2 === 0 ? 0xd94e34 : 0xffd15c,
          );
        }
        this.spawnBurst(ev.x, ev.y, ev.z, 0xffd15c, 14, 16, 0.5);
        this.addShake(0.85);
      } else if (ev.type === 'drift_boost') {
        this.spawnBurst(ev.x, ev.y, ev.z, 0x38e8ff, 14, 15, 0.45);
        this.spawnBurst(ev.x, ev.y, ev.z, 0xff6b00, 10, 13, 0.4);
      } else if (ev.type === 'dash') {
        this.spawnBurst(ev.x, ev.y, ev.z, 0xffd15c, 10, 14, 0.4);
        if (ev.racerId === myRacerId) this.addShake(0.35);
      } else if (ev.type === 'part_break') {
        this.spawnFlyingPart(ev.x, ev.y, ev.z, 0x333842);
        this.spawnBurst(ev.x, ev.y, ev.z, 0xffd15c, 6, 10, 0.3);
        if (ev.racerId === myRacerId) this.addShake(0.65);
      } else if (ev.type === 'shockwave') {
        this.spawnBurst(ev.x, ev.y, ev.z, 0x00f5ff, 20, 22, 0.55);
        this.addShake(0.8);
      } else if (ev.type === 'laser_fire') {
        this.spawnBurst(ev.x, ev.y + 1, ev.z, 0x66f0ff, 24, 24, 0.8);
        this.addShake(1.5);
      } else if (ev.type === 'ram') {
        this.spawnBurst(ev.x, ev.y + 1, ev.z, 0xffe066, 8, 12, 0.35);
        this.addShake(0.45);
      } else if (ev.type === 'finish') {
        this.spawnBurst(ev.x, ev.y + 3, ev.z, 0xffd15c, 22, 16, 0.5);
        this.spawnBurst(ev.x, ev.y + 3, ev.z, 0x52e07a, 14, 16, 0.5);
      } else if (ev.type === 'trick') {
        this.spawnBurst(ev.x, ev.y + 0.5, ev.z, 0x38e8ff, 14, 14, 0.45);
        this.spawnBurst(ev.x, ev.y + 0.5, ev.z, 0xffd15c, 10, 12, 0.38);
      }
    }
    if (this.processedEventIds.size > 300) this.processedEventIds.clear();
  }

  private updateParticles(dt: number): void {
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rotX * dt;
      p.mesh.rotation.y += p.rotY * dt;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(p.scale0 * ratio);
      alive.push(p);
    }
    this.particles = alive;
  }

  private clearDynamicVisuals(): void {
    for (const [, m] of this.projectileMeshes) this.scene.remove(m);
    this.projectileMeshes.clear();
    for (const [, m] of this.mineMeshes) this.scene.remove(m);
    this.mineMeshes.clear();
    for (const [, p] of this.laserMeshes) this.scene.remove(p.ring, p.beam);
    this.laserMeshes.clear();
    for (const [, l] of this.harpoonLines) {
      this.scene.remove(l);
      l.geometry.dispose();
    }
    this.harpoonLines.clear();
  }
}
