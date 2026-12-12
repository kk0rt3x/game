import * as THREE from 'three';
import { VEHICLES } from '../../shared/config.js';
import { getBaseSlopeY, getObstaclePos, getTrackCenterX, getTrackSlopeX } from '../../shared/trackMath.js';
import { getTrackById } from '../../shared/tracks/index.js';
import type {
  BiomeId,
  GameEvent,
  GameSnapshot,
  PartSlot,
  RacerState,
  TrackDef,
  UpgradeId,
  VehicleTypeId,
} from '../../shared/types.js';

interface VehicleVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  parts: Record<PartSlot, THREE.Object3D>;
  upgrades: Partial<Record<UpgradeId, THREE.Object3D>>;
  nitroFlame: THREE.Mesh;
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
  sky: number;
  fog: number;
  road: number;
  stripe: number;
  sceneryA: number;
  sceneryB: number;
  abyss: number | null;
}

const BIOMES: Record<BiomeId, BiomePalette> = {
  alpine: {
    sky: 0x5da9e9,
    fog: 0x8cc7f7,
    road: 0x4b535e,
    stripe: 0xf4e8c1,
    sceneryA: 0x2d6a4f,
    sceneryB: 0x6c757d,
    abyss: null,
  },
  rooftops: {
    sky: 0x1b1636,
    fog: 0x2a1d4d,
    road: 0x35374a,
    stripe: 0xffd15c,
    sceneryA: 0x23253a,
    sceneryB: 0xff5ca8,
    abyss: null,
  },
  canyon: {
    sky: 0xe68a5c,
    fog: 0xe8a47c,
    road: 0x7c5338,
    stripe: 0xf5d7a1,
    sceneryA: 0xa84a28,
    sceneryB: 0xc96b3b,
    abyss: null,
  },
  ice: {
    sky: 0x162b4d,
    fog: 0x234570,
    road: 0x7ec8e3,
    stripe: 0xe8fbff,
    sceneryA: 0x9be7ff,
    sceneryB: 0x4ea8de,
    abyss: null,
  },
  volcano: {
    sky: 0x240b0b,
    fog: 0x45140e,
    road: 0x2f292b,
    stripe: 0xff7b29,
    sceneryA: 0x1e191c,
    sceneryB: 0xff4500,
    abyss: 0xff3b00,
  },
};

// 3D-рендер «Смертельного спуска» на Three.js (процедурный low-poly, 60 fps)
export class DownhillScene {
  private container: HTMLElement;
  private overlayEl: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;

  private trackGroup = new THREE.Group();
  private currentTrackId = '';
  private sweeperMeshes = new Map<string, THREE.Object3D>();
  private crateMeshes = new Map<string, THREE.Object3D>();
  private wallMeshes = new Map<string, THREE.Object3D>();
  private vehicleVisuals = new Map<string, VehicleVisual>();
  private projectileMeshes = new Map<number, THREE.Object3D>();
  private mineMeshes = new Map<number, THREE.Object3D>();
  private laserMeshes = new Map<number, { ring: THREE.Mesh; beam: THREE.Mesh }>();
  private harpoonLines = new Map<number, THREE.Line>();

  // Переиспользуемые геометрии для частиц (без утечек памяти)
  private particles: Particle[] = [];
  private unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private unitSphereGeo = new THREE.DodecahedronGeometry(0.6, 0);

  private clock = 0;
  private shakeIntensity = 0;
  private camPos = new THREE.Vector3(0, 12, -16);
  private camLook = new THREE.Vector3(0, 0, 20);
  private processedEventIds = new Set<number>();

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BIOMES.alpine.sky);
    this.scene.fog = new THREE.FogExp2(BIOMES.alpine.fog, 0.0045);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.2, 420);
    this.camera.position.copy(this.camPos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.overlayEl = document.createElement('div');
    this.overlayEl.className = 'stage-overlay';
    container.appendChild(this.overlayEl);

    this.setupLights();
    this.scene.add(this.trackGroup);

    // Строим первую трассу для красивого фона в лобби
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

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xdff0ff, 0x2b2430, 0.85);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.35);
    this.sunLight.position.set(40, 80, 30);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.sunLight);
  }

  private buildTrack(track: TrackDef): void {
    this.currentTrackId = track.id;
    this.trackGroup.clear();
    this.sweeperMeshes.clear();
    this.crateMeshes.clear();
    this.wallMeshes.clear();

    const pal = BIOMES[track.biome];
    this.scene.background = new THREE.Color(pal.sky);
    this.scene.fog = new THREE.FogExp2(pal.fog, 0.0042);

    const slopeAngle = Math.atan(track.slope);
    const roadMat = new THREE.MeshStandardMaterial({ color: pal.road, roughness: 0.85 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: pal.stripe });
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xa6ecff,
      roughness: 0.15,
      metalness: 0.2,
    });
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x8d6748, roughness: 0.8 });

    // Разбиваем дорогу на сегменты с учётом пропастей (gaps) и строим плавную извилистую ленту
    const sortedGaps = [...track.gaps].sort((a, b) => a.zStart - b.zStart);
    const segments: Array<{ z0: number; z1: number }> = [];
    let cursor = -30;
    for (const g of sortedGaps) {
      if (g.zStart > cursor) segments.push({ z0: cursor, z1: g.zStart });
      cursor = g.zEnd;
    }
    segments.push({ z0: cursor, z1: track.length + 120 });

    const width = track.halfWidth * 2;
    const railMat = new THREE.MeshStandardMaterial({ color: pal.stripe, roughness: 0.6 });
    for (const seg of segments) {
      this.addCurvedRibbon(track, seg.z0, seg.z1, width, 0, 0, roadMat, true);
      this.addCurvedRibbon(track, seg.z0, seg.z1, 0.5, 0, 0.05, stripeMat, false);

      if (track.hasGuardrails) {
        for (const side of [-1, 1]) {
          this.addCurvedRibbon(track, seg.z0, seg.z1, 0.7, side * (track.halfWidth + 0.35), 0.7, railMat, false);
        }
      }
    }

    // Боковые шорткаты (рискованные скоростные срезки!)
    const shortcutMat = new THREE.MeshStandardMaterial({
      color: 0xffd15c,
      emissive: 0x443000,
      roughness: 0.4,
    });
    if (track.shortcuts) {
      for (const sc of track.shortcuts) {
        this.addCurvedRibbon(track, sc.zStart, sc.zEnd, sc.width, sc.xOffset, 0.16, shortcutMat, false);
      }
    }

    // Разрушаемые стены (пробиваются тараном/нитро!)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd94e34, roughness: 0.7 });
    const wallStripeMat = new THREE.MeshBasicMaterial({ color: 0xffd15c });
    if (track.walls) {
      for (const w of track.walls) {
        const g = new THREE.Group();
        const block = new THREE.Mesh(new THREE.BoxGeometry(w.width, 3.6, 1.3), wallMat);
        block.position.y = 1.8;
        const warn = new THREE.Mesh(new THREE.BoxGeometry(w.width + 0.1, 0.6, 1.36), wallStripeMat);
        warn.position.y = 2.0;
        g.add(block, warn);
        g.position.set(getTrackCenterX(track, w.z) + w.x, getBaseSlopeY(track, w.z), w.z);
        this.trackGroup.add(g);
        this.wallMeshes.set(w.id, g);
      }
    }

    // Мосты через пропасти
    for (const g of track.gaps) {
      if (g.bridgeX !== undefined && g.bridgeWidth !== undefined) {
        this.addCurvedRibbon(track, g.zStart - 1, g.zEnd + 1, g.bridgeWidth, g.bridgeX, -0.05, bridgeMat, false);
      }
    }

    // Ледяные зоны
    for (const iz of track.iceZones) {
      this.addCurvedRibbon(track, iz.zStart, iz.zEnd, width - 0.6, 0, 0.08, iceMat, false);
    }

    // Трамплины
    const rampMat = new THREE.MeshStandardMaterial({ color: 0xff9f1c, roughness: 0.45 });
    const rampStripeMat = new THREE.MeshBasicMaterial({ color: 0x1b1b1b });
    for (const r of track.ramps) {
      const midZ = r.z + r.length * 0.5;
      const cx = getTrackCenterX(track, midZ);
      const baseMidY = getBaseSlopeY(track, midZ);
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(r.width, 0.7, r.length), rampMat);
      const rampPitch = Math.atan2(r.height, r.length);
      wedge.position.set(cx + r.x, baseMidY + r.height * 0.45, midZ);
      wedge.rotation.set(slopeAngle - rampPitch, Math.atan(getTrackSlopeX(track, midZ)), 0);
      this.trackGroup.add(wedge);

      const endZ = r.z + r.length - 1.2;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(r.width * 0.85, 0.1, 1.4), rampStripeMat);
      stripe.position.set(getTrackCenterX(track, endZ) + r.x, baseMidY + r.height * 0.88 + 0.35, endZ);
      stripe.rotation.set(slopeAngle - rampPitch, Math.atan(getTrackSlopeX(track, endZ)), 0);
      this.trackGroup.add(stripe);
    }

    // Ускорительные плиты (Boost pads)
    const boostMat = new THREE.MeshBasicMaterial({ color: 0x00f5a0 });
    for (const b of track.boostPads) {
      this.addCurvedRibbon(track, b.z, b.z + b.length, b.width, b.x, 0.12, boostMat, false);
    }

    // Препятствия
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.5 });
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.9 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.6 });
    const sweeperMat = new THREE.MeshStandardMaterial({ color: 0xffbe0b, metalness: 0.4, roughness: 0.4 });

    for (const obs of track.obstacles) {
      const cx = getTrackCenterX(track, obs.z);
      const y = getBaseSlopeY(track, obs.z);
      if (obs.kind === 'barrel') {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius * 0.72, obs.radius * 0.72, 2.6, 10), barrelMat);
        mesh.position.set(cx + obs.x, y + 1.3, obs.z);
        this.trackGroup.add(mesh);
      } else if (obs.kind === 'boulder') {
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(obs.radius, 0), boulderMat);
        mesh.position.set(cx + obs.x, y + obs.radius * 0.75, obs.z);
        this.trackGroup.add(mesh);
      } else if (obs.kind === 'pillar') {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.5, 6, obs.radius * 1.5), pillarMat);
        mesh.position.set(cx + obs.x, y + 3, obs.z);
        this.trackGroup.add(mesh);
      } else if (obs.kind === 'sweeper') {
        const g = new THREE.Group();
        const head = new THREE.Mesh(new THREE.OctahedronGeometry(obs.radius, 0), sweeperMat);
        head.position.y = 1.8;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 12, 6), pillarMat);
        pole.position.y = 7.5;
        g.add(head, pole);
        g.position.set(cx + obs.x, y, obs.z);
        this.trackGroup.add(g);
        this.sweeperMeshes.set(obs.id, g);
      }
    }

    // Ящики с боевыми гаджетами (процедурная текстура со знаком «?»)
    const crateGeo = new THREE.BoxGeometry(2.2, 2.2, 2.2);
    const crateTex = this.createCrateTexture();
    const crateMat = new THREE.MeshStandardMaterial({
      map: crateTex,
      emissive: 0x442b00,
      roughness: 0.25,
    });
    for (const c of track.crates) {
      const mesh = new THREE.Mesh(crateGeo, crateMat);
      mesh.position.set(getTrackCenterX(track, c.z) + c.x, getBaseSlopeY(track, c.z) + 1.35, c.z);
      this.trackGroup.add(mesh);
      this.crateMeshes.set(c.id, mesh);
    }

    // Финишные ворота (шашечка)
    const finCx = getTrackCenterX(track, track.length);
    const finY = getBaseSlopeY(track, track.length);
    const gateMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const bannerMat = new THREE.MeshBasicMaterial({ map: this.createCheckerTexture() });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 14, 1.4), gateMat);
      post.position.set(finCx + side * (track.halfWidth + 1), finY + 7, track.length);
      this.trackGroup.add(post);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 3.5, 3.0, 1.6), bannerMat);
    topBar.position.set(finCx, finY + 13, track.length);
    this.trackGroup.add(topBar);

    // Декор вдоль трассы (деревья / небоскрёбы / скалы / кристаллы / лава)
    this.buildScenery(track, pal);
  }

  // Строит плавную изогнутую 3D-ленту вдоль кривой дороги getTrackCenterX(z)
  private addCurvedRibbon(
    track: TrackDef,
    z0: number,
    z1: number,
    width: number,
    xOffset: number,
    yOffset: number,
    mat: THREE.Material,
    receiveShadow: boolean,
  ): void {
    const step = 10;
    const steps = Math.max(2, Math.ceil((z1 - z0) / step));
    const positions: number[] = [];
    const indices: number[] = [];
    const half = width * 0.5;

    for (let i = 0; i <= steps; i++) {
      const z = z0 + ((z1 - z0) * i) / steps;
      const cx = getTrackCenterX(track, z) + xOffset;
      const y = getBaseSlopeY(track, z) + yOffset;
      positions.push(cx - half, y, z);
      positions.push(cx + half, y, z);
      if (i < steps) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = receiveShadow;
    this.trackGroup.add(mesh);
  }

  private buildScenery(track: TrackDef, pal: BiomePalette): void {
    const matA = new THREE.MeshStandardMaterial({ color: pal.sceneryA, roughness: 0.85 });
    const matB = new THREE.MeshStandardMaterial({ color: pal.sceneryB, roughness: 0.7 });

    for (let z = 0; z <= track.length + 60; z += 36) {
      const cx = getTrackCenterX(track, z);
      const y = getBaseSlopeY(track, z);
      for (const side of [-1, 1]) {
        const x = cx + side * (track.halfWidth + 13 + ((z * 7) % 14));
        if (track.biome === 'alpine') {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(4.2, 13, 6), matA);
          cone.position.set(x, y + 6, z);
          this.trackGroup.add(cone);
        } else if (track.biome === 'rooftops') {
          const h = 38 + ((z * 13) % 30);
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(12, h, 14), matA);
          bldg.position.set(x + side * 6, y - h * 0.35, z);
          this.trackGroup.add(bldg);
          const neon = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.9, 14.2), matB);
          neon.position.set(x + side * 6, y + h * 0.14, z);
          this.trackGroup.add(neon);
        } else if (track.biome === 'canyon') {
          const mesa = new THREE.Mesh(new THREE.CylinderGeometry(5, 8, 28, 6), matA);
          mesa.position.set(x + side * 4, y + 4, z);
          this.trackGroup.add(mesa);
        } else if (track.biome === 'ice') {
          const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(5.5, 0), matA);
          crystal.scale.set(0.7, 2.2, 0.7);
          crystal.position.set(x, y + 6, z);
          this.trackGroup.add(crystal);
        } else {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(5, 18, 5), matA);
          spike.position.set(x, y + 6, z);
          this.trackGroup.add(spike);
        }
      }
    }

    // Широкий рельефный склон / фон под декорациями (заземляет деревья, скалы и кристаллы)
    if (pal.abyss !== null) {
      const lavaMat = new THREE.MeshBasicMaterial({ color: pal.abyss });
      const lava = new THREE.Mesh(new THREE.PlaneGeometry(240, track.length + 300), lavaMat);
      lava.rotation.x = -Math.PI / 2 + Math.atan(track.slope);
      lava.position.set(0, getBaseSlopeY(track, track.length * 0.5) - 24, track.length * 0.5);
      this.trackGroup.add(lava);
    } else if (track.biome === 'alpine' || track.biome === 'ice' || track.biome === 'canyon') {
      const groundColor =
        track.biome === 'alpine' ? 0xdbe9f4 : track.biome === 'ice' ? 0x1b3b64 : 0x9c4a26;
      const groundMat = new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.95 });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(280, track.length + 320), groundMat);
      ground.rotation.x = -Math.PI / 2 + Math.atan(track.slope);
      ground.position.set(0, getBaseSlopeY(track, track.length * 0.5) - 2.3, track.length * 0.5);
      this.trackGroup.add(ground);
    }
  }

  private getOrCreateVehicle(racer: RacerState): VehicleVisual {
    const existing = this.vehicleVisuals.get(racer.id);
    if (existing) return existing;

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const vDef = VEHICLES[racer.vehicle];
    const mainMat = new THREE.MeshStandardMaterial({ color: racer.colorHex, roughness: 0.45, metalness: 0.2 });
    const accentMat = new THREE.MeshStandardMaterial({ color: vDef.accentHex, roughness: 0.4 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e1e24, roughness: 0.85 });

    // Уникальная форма каждой из 4 самоделок
    const roof = this.buildChassisMesh(racer.vehicle, bodyGroup, mainMat, accentMat);

    // Смешной водитель в шлеме внутри тачки
    const driver = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 0.35, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0x262a36, roughness: 0.7 }),
    );
    torso.position.set(0, 1.55, -0.2);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshStandardMaterial({ color: racer.colorHex, roughness: 0.3 }),
    );
    helmet.position.set(0, 2.02, -0.2);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.16, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x38e8ff }),
    );
    visor.position.set(0, 2.04, 0.04);
    driver.add(torso, helmet, visor);
    bodyGroup.add(driver);

    // 4 отваливающихся колеса
    const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.42, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const makeWheel = (x: number, z: number): THREE.Mesh => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(x, 0.55, z);
      bodyGroup.add(w);
      return w;
    };

    const parts: Record<PartSlot, THREE.Object3D> = {
      wheelFL: makeWheel(-1.18, 1.15),
      wheelFR: makeWheel(1.18, 1.15),
      wheelRL: makeWheel(-1.18, -1.15),
      wheelRR: makeWheel(1.18, -1.15),
      roof,
    };

    // Пламя нитро сзади
    const nitroFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 2.6, 8),
      new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.88 }),
    );
    nitroFlame.rotation.x = -Math.PI / 2;
    nitroFlame.position.set(0, 0.9, -2.5);
    nitroFlame.visible = false;
    bodyGroup.add(nitroFlame);

    // 3D-модели рогалик-апгрейдов (включаются по мере получения в драфте!)
    const upgrades = this.buildUpgradeAttachments(bodyGroup);

    this.scene.add(root);

    const labelEl = document.createElement('div');
    labelEl.className = 'racer-tag';
    labelEl.style.borderColor = racer.colorHex;
    this.overlayEl.appendChild(labelEl);

    const vis: VehicleVisual = { root, bodyGroup, parts, upgrades, nitroFlame, labelEl };
    this.vehicleVisuals.set(racer.id, vis);
    return vis;
  }

  private buildChassisMesh(
    type: VehicleTypeId,
    parent: THREE.Group,
    mainMat: THREE.Material,
    accentMat: THREE.Material,
  ): THREE.Object3D {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 3.2), mainMat);
    base.position.y = 0.82;
    base.castShadow = true;
    parent.add(base);

    const roofGroup = new THREE.Group();
    if (type === 'bathtub') {
      const tub = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 2.7), accentMat);
      tub.position.y = 1.3;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 6), mainMat);
      pipe.position.set(0, 1.85, 1.1);
      roofGroup.add(tub, pipe);
    } else if (type === 'sofa') {
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.15, 0.55), accentMat);
      back.position.set(0, 1.5, -1.1);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.75, 2.2), accentMat);
      armL.position.set(-0.95, 1.25, 0);
      const armR = armL.clone();
      armR.position.x = 0.95;
      roofGroup.add(back, armL, armR);
    } else if (type === 'cart') {
      const basket = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 2.4), accentMat);
      basket.position.y = 1.45;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 0.16), mainMat);
      handle.position.set(0, 2.1, -1.35);
      roofGroup.add(basket, handle);
    } else {
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.75, 3.3), accentMat);
      lid.position.y = 1.35;
      roofGroup.add(lid);
    }
    parent.add(roofGroup);
    return roofGroup;
  }

  private buildUpgradeAttachments(parent: THREE.Group): Partial<Record<UpgradeId, THREE.Object3D>> {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xffbe0b, metalness: 0.6, roughness: 0.3 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x00e5ff, roughness: 0.35 });
    const jetMat = new THREE.MeshStandardMaterial({ color: 0xff5252, metalness: 0.5, roughness: 0.4 });
    const cageMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.7, roughness: 0.3 });

    // Таран-ковш спереди
    const ramPlow = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.9, 0.6), steelMat);
    ramPlow.position.set(0, 0.75, 1.95);
    ramPlow.rotation.x = 0.3;
    ramPlow.visible = false;
    parent.add(ramPlow);

    // Крылья-глайдер
    const wings = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 1.3), wingMat);
    wings.position.set(0, 1.35, -0.1);
    wings.visible = false;
    parent.add(wings);

    // Реактивная турбина сзади
    const turbo = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 1.4, 8), jetMat);
    turbo.rotation.x = Math.PI / 2;
    turbo.position.set(0, 1.25, -1.9);
    turbo.visible = false;
    parent.add(turbo);

    // Каркас брони
    const cage = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 1.5, 2.8),
      new THREE.MeshBasicMaterial({ color: 0x90e0ef, wireframe: true }),
    );
    cage.position.set(0, 1.35, 0);
    cage.visible = false;
    parent.add(cage);

    // Шипы по бортам
    const spikes = new THREE.Group();
    for (const side of [-1, 1]) {
      for (const z of [-0.8, 0, 0.8]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 5), cageMat);
        sp.rotation.z = -side * (Math.PI / 2);
        sp.position.set(side * 1.35, 0.85, z);
        spikes.add(sp);
      }
    }
    spikes.visible = false;
    parent.add(spikes);

    return {
      ram_plow: ramPlow,
      glider_wings: wings,
      turbo_jet: turbo,
      steel_cage: cage,
      spike_bumpers: spikes,
    };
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

  public update(dt: number, snap: GameSnapshot | null, myRacerId: string): void {
    this.clock += dt;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.2);

    if (!snap) {
      // Демо-пролёт камеры над трассой в лобби
      const demoZ = (this.clock * 28) % 800;
      const demoY = getBaseSlopeY(getTrackById(this.currentTrackId || 'track1'), demoZ);
      this.camera.position.set(Math.sin(this.clock * 0.35) * 16, demoY + 14, demoZ - 20);
      this.camera.lookAt(0, demoY - 2, demoZ + 35);
      this.updateParticles(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (snap.trackId !== this.currentTrackId) {
      this.buildTrack(getTrackById(snap.trackId));
      this.clearDynamicVisuals();
    }

    const track = getTrackById(snap.trackId);

    // Двигающиеся балки (sweeper)
    for (const obs of track.obstacles) {
      if (obs.kind !== 'sweeper') continue;
      const mesh = this.sweeperMeshes.get(obs.id);
      if (mesh) {
        const pos = getObstaclePos(track, obs, snap.raceTime);
        mesh.position.set(pos.x, pos.y, pos.z);
        mesh.rotation.y = this.clock * 4;
      }
    }

    // Вращение и видимость ящиков
    for (const c of snap.crates) {
      const mesh = this.crateMeshes.get(c.id);
      if (mesh) {
        mesh.visible = c.respawnTimer <= 0;
        mesh.rotation.y = this.clock * 2.2;
        mesh.position.y = c.y + Math.sin(this.clock * 3.5 + c.z) * 0.3;
      }
    }

    // Видимость разрушаемых стен
    const brokenSet = new Set(snap.brokenWalls);
    for (const [id, wallMesh] of this.wallMeshes) {
      wallMesh.visible = !brokenSet.has(id);
    }

    // События (взрывы, отлетающие детали, стены, тряска камеры)
    this.processEvents(snap.events, myRacerId);

    // Синхронизация машин
    const activeIds = new Set<string>();
    let focusRacer: RacerState | null = null;
    for (const r of snap.racers) {
      activeIds.add(r.id);
      if (r.id === myRacerId) focusRacer = r;
      this.syncRacerVisual(r, dt, r.id === myRacerId);
    }
    if (!focusRacer && snap.racers.length > 0) focusRacer = snap.racers[0];

    // Удаляем лишние машины при смене матча
    for (const [id, vis] of this.vehicleVisuals) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.root);
        vis.labelEl.remove();
        this.vehicleVisuals.delete(id);
      }
    }

    // Ракеты, мины, лазеры, гарпуны
    this.syncProjectiles(snap);
    this.syncMines(snap);
    this.syncLasers(snap);
    this.syncHarpoons(snap);

    // Камера за игроком + динамический FOV + тряска
    if (focusRacer) {
      const speedRatio = Math.min(1, focusRacer.vz / 62);
      const targetFov = 58 + speedRatio * 18 + (focusRacer.nitroTimer > 0 ? 6 : 0);
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();

      const desiredCam = new THREE.Vector3(
        focusRacer.x * 0.78,
        focusRacer.y + 8.5,
        focusRacer.z - 15.5,
      );
      const desiredLook = new THREE.Vector3(
        focusRacer.x * 0.65,
        focusRacer.y + 0.5,
        focusRacer.z + 24,
      );

      this.camPos.lerp(desiredCam, Math.min(1, dt * 9));
      this.camLook.lerp(desiredLook, Math.min(1, dt * 11));

      const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 1.4;
      const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 1.4;
      this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
      this.camera.lookAt(this.camLook);

      // Свет следует за игроком для чётких теней
      this.sunLight.position.set(focusRacer.x + 30, focusRacer.y + 60, focusRacer.z + 20);
      this.sunLight.target.position.set(focusRacer.x, focusRacer.y, focusRacer.z);
      this.sunLight.target.updateMatrixWorld();
    }

    this.updateParticles(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private syncRacerVisual(r: RacerState, dt: number, isMe: boolean): void {
    const vis = this.getOrCreateVehicle(r);
    // Машина видна и во время смешного кувырка после взрыва!
    vis.root.visible = r.respawnTimer <= 0 || r.tumbling;

    // Плавная интерполяция позиции
    vis.root.position.x += (r.x - vis.root.position.x) * Math.min(1, dt * 18);
    vis.root.position.y += (r.y - vis.root.position.y) * Math.min(1, dt * 18);
    vis.root.position.z += (r.z - vis.root.position.z) * Math.min(1, dt * 18);

    const trickSpin = r.doingTrick ? this.clock * 14 : 0;
    vis.bodyGroup.rotation.set(r.pitch, r.yaw, r.roll + trickSpin);

    // Скрываем отвалившиеся детали и крутим уцелевшие колёса
    for (const slot of Object.keys(vis.parts) as PartSlot[]) {
      const intact = !r.brokenParts.includes(slot);
      vis.parts[slot].visible = intact;
      if (intact && slot !== 'roof') {
        vis.parts[slot].rotation.x += r.vz * dt * 0.9;
      }
    }

    // Цветные искры дрифт-турбо, таран-рывка и дым из повреждённой тачки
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

    // Показываем установленные рогалик-апгрейды
    for (const [upId, mesh] of Object.entries(vis.upgrades)) {
      if (mesh) mesh.visible = r.upgrades.includes(upId as UpgradeId);
    }

    // Пламя нитро/буста
    const boosting = r.nitroTimer > 0 || r.boostTimer > 0;
    vis.nitroFlame.visible = boosting;
    if (boosting) {
      vis.nitroFlame.scale.set(1, 0.8 + Math.random() * 0.6, 1);
    }

    // Мигание при неуязвимости
    if (r.invulnTimer > 0) {
      vis.bodyGroup.visible = Math.floor(this.clock * 16) % 2 === 0;
    } else {
      vis.bodyGroup.visible = true;
    }

    // Надпись над соперниками
    if (isMe || r.respawnTimer > 0) {
      vis.labelEl.classList.add('hidden');
    } else {
      const proj = new THREE.Vector3(vis.root.position.x, vis.root.position.y + 3.0, vis.root.position.z);
      proj.project(this.camera);
      if (proj.z < 1 && proj.z > -1) {
        const w = this.renderer.domElement.clientWidth;
        const h = this.renderer.domElement.clientHeight;
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        vis.labelEl.textContent = `#${r.place} ${r.name}`;
        vis.labelEl.style.left = `${sx}px`;
        vis.labelEl.style.top = `${sy}px`;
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
          new THREE.SphereGeometry(0.9, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xff2a55 }),
        );
        this.scene.add(mesh);
        this.mineMeshes.set(m.id, mesh);
      }
      mesh.position.set(m.x, m.y, m.z);
      const pulse = 1 + Math.sin(this.clock * 12) * 0.2;
      mesh.scale.setScalar(pulse);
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
        this.spawnFlyingPart(ev.x, ev.y + 1.4, ev.z, 0x38e8ff); // вылетевший шлем водителя!
        this.addShake(1.1);
      } else if (ev.type === 'wall_break') {
        for (let i = 0; i < 8; i++) {
          this.spawnFlyingPart(ev.x + (Math.random() - 0.5) * 4, ev.y + Math.random() * 2, ev.z, i % 2 === 0 ? 0xd94e34 : 0xffd15c);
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

  private createCrateTexture(): THREE.CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#ffbe0b';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#9b5de5';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 114, 114);
    ctx.fillStyle = '#1b1429';
    ctx.font = 'bold 82px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 64, 68);
    const tex = new THREE.CanvasTexture(cv);
    tex.needsUpdate = true;
    return tex;
  }

  private createCheckerTexture(): THREE.CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 64;
    const ctx = cv.getContext('2d')!;
    const sz = 32;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#11131a';
        ctx.fillRect(x * sz, y * sz, sz, sz);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.needsUpdate = true;
    return tex;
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
