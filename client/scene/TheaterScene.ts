import * as THREE from 'three';
import { LIGHT_COLORS, PROP_ITEMS } from '../../shared/config.js';
import type { ActorId, GameSnapshot, PropId } from '../../shared/types.js';

interface ActorVisual {
  group: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh;
  propAnchor: THREE.Group;
  currentProp: PropId | null;
  labelEl: HTMLDivElement;
  bubbleEl: HTMLDivElement;
}

interface AudienceMember {
  group: THREE.Group;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  leaveOrder: number; // 0..17
}

// Диорама сцены в стиле «театр теней» (процедурный low-poly Three.js)
export class TheaterScene {
  private container: HTMLElement;
  private overlayEl: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private clock = 0;
  private baseCamPos = new THREE.Vector3(1.15, 6.2, 9.6);
  private camTarget = new THREE.Vector3(0, 0.85, -0.35);

  // Освещение
  private mainSpot!: THREE.SpotLight;
  private spotTargetObj!: THREE.Object3D;
  private spotCone!: THREE.Mesh;
  private spotRing!: THREE.Mesh;
  private spotFixture!: THREE.Mesh;

  // Двери
  private leftDoorPivot!: THREE.Group;
  private rightDoorPivot!: THREE.Group;

  // Актёры и зрители
  private actors!: Record<ActorId, ActorVisual>;
  private audience: AudienceMember[] = [];
  private audienceExcitement = 0;
  private audienceLaugh = 0;

  // Raycast для управления прожектором мышью
  private raycaster = new THREE.Raycaster();
  private stagePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(container: HTMLElement) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x09080d);
    this.scene.fog = new THREE.FogExp2(0x09080d, 0.042);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 60);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.camTarget);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.appendChild(this.renderer.domElement);

    // Слой для реплик актёров поверх canvas
    this.overlayEl = document.createElement('div');
    this.overlayEl.className = 'stage-overlay';
    container.appendChild(this.overlayEl);

    this.buildLights();
    this.buildStage();
    this.buildTrussAndSpotlight();
    this.buildDoors();
    this.buildAudience();
    this.buildActors();

    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private buildLights(): void {
    // Тёмный контровой свет закулисья
    const hemi = new THREE.HemisphereLight(0x2d2438, 0x0b080a, 0.55);
    this.scene.add(hemi);

    // Тёплая рампа спереди сцены
    const footlight = new THREE.DirectionalLight(0xffb86c, 0.55);
    footlight.position.set(0, 2.2, 6);
    this.scene.add(footlight);

    // Лёгкий холодный свет сверху для силуэта фермы
    const rim = new THREE.DirectionalLight(0x5577aa, 0.35);
    rim.position.set(-4, 7, -4);
    this.scene.add(rim);
  }

  private buildStage(): void {
    // Деревянный пол сцены
    const stageMat = new THREE.MeshStandardMaterial({
      color: 0x3b2619,
      roughness: 0.85,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.5, 6.2), stageMat);
    floor.position.set(0, -0.25, -0.1);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Процедурные доски для фактуры пола
    const plankMat = new THREE.MeshStandardMaterial({
      color: 0x2c1b11,
      roughness: 0.9,
    });
    for (let i = -5; i <= 5; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 6.0), plankMat);
      strip.position.set(i * 1.0, 0.008, -0.1);
      this.scene.add(strip);
    }

    // Передний край сцены (рампа)
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x1b1114, roughness: 0.9 });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.3, 0.4), apronMat);
    apron.position.set(0, -0.65, 3.15);
    this.scene.add(apron);

    // Небольшие лампочки рампы
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
    for (let x = -4.5; x <= 4.5; x += 1.5) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), bulbMat);
      bulb.position.set(x, 0.06, 2.9);
      this.scene.add(bulb);
    }

    // Задник сцены
    const backdropMat = new THREE.MeshStandardMaterial({
      color: 0x17131f,
      roughness: 0.95,
    });
    const backdrop = new THREE.Mesh(new THREE.BoxGeometry(11.8, 5.4, 0.25), backdropMat);
    backdrop.position.set(0, 2.6, -3.2);
    backdrop.receiveShadow = true;
    this.scene.add(backdrop);

    // Силуэтная арка / замок на заднике (театр теней)
    const silhouetteMat = new THREE.MeshStandardMaterial({
      color: 0x241d30,
      roughness: 0.9,
    });
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.2, 0.2), silhouetteMat);
    pillarL.position.set(-2.6, 2.1, -3.0);
    this.scene.add(pillarL);

    const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.2, 0.2), silhouetteMat);
    pillarR.position.set(2.6, 2.1, -3.0);
    this.scene.add(pillarR);

    const archTop = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.65, 0.22), silhouetteMat);
    archTop.position.set(0, 4.1, -3.0);
    this.scene.add(archTop);

    // Тёмно-бордовые кулисы по краям
    const curtainMat = new THREE.MeshStandardMaterial({
      color: 0x3d0f18,
      roughness: 0.85,
    });
    for (const side of [-1, 1]) {
      const curtain = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.5, 1.0), curtainMat);
      curtain.position.set(side * 5.85, 2.75, 2.3);
      this.scene.add(curtain);

      const backWing = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.4, 6.2), backdropMat);
      backWing.position.set(side * 5.8, 2.7, -0.1);
      this.scene.add(backWing);
    }

    // Верхняя ламбрекен-штора
    const topCurtain = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.85, 0.6), curtainMat);
    topCurtain.position.set(0, 5.35, 2.5);
    this.scene.add(topCurtain);
  }

  private buildDoors(): void {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x271a14, roughness: 0.8 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x4c3020, roughness: 0.75 });
    const knobMat = new THREE.MeshStandardMaterial({ color: 0xe6b85c, metalness: 0.6, roughness: 0.3 });

    const makeDoor = (side: -1 | 1): THREE.Group => {
      const x = side * 5.58;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.5, 1.3), frameMat);
      frame.position.set(x, 1.25, -0.4);
      this.scene.add(frame);

      const pivot = new THREE.Group();
      pivot.position.set(x - side * 0.08, 1.2, -0.95);

      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 1.1), doorMat);
      leaf.position.set(0, 0, 0.55);
      leaf.castShadow = true;
      pivot.add(leaf);

      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), knobMat);
      knob.position.set(-side * 0.09, -0.1, 0.92);
      pivot.add(knob);

      this.scene.add(pivot);
      return pivot;
    };

    this.leftDoorPivot = makeDoor(-1);
    this.rightDoorPivot = makeDoor(1);
  }

  private buildTrussAndSpotlight(): void {
    // Прожекторная ферма над сценой
    const trussMat = new THREE.MeshStandardMaterial({
      color: 0x22242c,
      metalness: 0.5,
      roughness: 0.6,
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.18, 0.22), trussMat);
    bar.position.set(0, 5.4, 1.4);
    this.scene.add(bar);

    for (let x = -4; x <= 4; x += 2) {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.42, 8), trussMat);
      can.position.set(x, 5.15, 1.4);
      can.rotation.x = 0.35;
      this.scene.add(can);
    }

    // Главный управляемый прожектор
    this.spotFixture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 0.5, 10),
      new THREE.MeshStandardMaterial({ color: 0x333642, metalness: 0.6, roughness: 0.4 }),
    );
    this.spotFixture.position.set(0, 5.15, 1.5);
    this.scene.add(this.spotFixture);

    this.spotTargetObj = new THREE.Object3D();
    this.spotTargetObj.position.set(0, 0, 0.2);
    this.scene.add(this.spotTargetObj);

    this.mainSpot = new THREE.SpotLight(LIGHT_COLORS.warm.threeHex, 48, 22, Math.PI / 6, 0.45, 1.3);
    this.mainSpot.position.set(0, 5.1, 1.5);
    this.mainSpot.target = this.spotTargetObj;
    this.mainSpot.castShadow = true;
    this.mainSpot.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.mainSpot);

    // Полупрозрачный луч света (конус)
    const coneGeo = new THREE.ConeGeometry(1, 1, 20, 1, true);
    coneGeo.translate(0, -0.5, 0);
    coneGeo.rotateX(-Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: LIGHT_COLORS.warm.threeHex,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.spotCone = new THREE.Mesh(coneGeo, coneMat);
    this.spotCone.position.copy(this.mainSpot.position);
    this.scene.add(this.spotCone);

    // Кольцо-пятно на полу сцены
    const ringGeo = new THREE.RingGeometry(0.86, 1.0, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: LIGHT_COLORS.warm.threeHex,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.spotRing = new THREE.Mesh(ringGeo, ringMat);
    this.spotRing.position.set(0, 0.03, 0.2);
    this.scene.add(this.spotRing);
  }

  private buildAudience(): void {
    // Ряд силуэтов зрителей в темноте внизу
    const silMat = new THREE.MeshBasicMaterial({ color: 0x050408 });
    const count = 18;
    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), silMat);
      head.position.y = 0.62;
      group.add(head);

      const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.3, 4, 8), silMat);
      shoulders.position.y = 0.15;
      group.add(shoulders);

      const row = i % 2;
      const t = (i / (count - 1)) * 2 - 1;
      const baseX = t * 5.8 + (row === 0 ? 0.15 : -0.15);
      const baseY = -1.25 - row * 0.22;
      const baseZ = 4.65 + row * 0.72;

      group.position.set(baseX, baseY, baseZ);
      this.scene.add(group);

      this.audience.push({
        group,
        baseX,
        baseY,
        baseZ,
        phase: i * 0.73,
        leaveOrder: Math.abs(i - count / 2) + (i % 3) * 0.3,
      });
    }
    // Сортируем порядок ухода с краёв к центру
    const sorted = [...this.audience].sort((a, b) => b.leaveOrder - a.leaveOrder);
    sorted.forEach((m, idx) => {
      m.leaveOrder = idx;
    });
  }

  private buildActors(): void {
    const makeActor = (id: ActorId, colorHex: string, name: string): ActorVisual => {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.7,
      });
      const headMat = new THREE.MeshStandardMaterial({
        color: 0xe6c8a8,
        roughness: 0.6,
      });

      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.75, 6, 10), bodyMat);
      body.position.y = 0.72;
      body.castShadow = true;
      group.add(body);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 10), headMat);
      head.position.y = 1.52;
      head.castShadow = true;
      group.add(head);

      const propAnchor = new THREE.Group();
      propAnchor.position.set(0.36, 0.92, 0.24);
      group.add(propAnchor);

      this.scene.add(group);

      const labelEl = document.createElement('div');
      labelEl.className = 'actor-nametag';
      labelEl.textContent = name;
      this.overlayEl.appendChild(labelEl);

      const bubbleEl = document.createElement('div');
      bubbleEl.className = 'actor-bubble hidden';
      this.overlayEl.appendChild(bubbleEl);

      return {
        group,
        body,
        head,
        propAnchor,
        currentProp: null,
        labelEl,
        bubbleEl,
      };
    };

    this.actors = {
      actorA: makeActor('actorA', '#c89d66', 'Граф Орлов'),
      actorB: makeActor('actorB', '#a8566e', 'Графиня Лиза'),
    };
  }

  // Процедурная low-poly моделька реквизита в руке актёра
  private createPropMesh(prop: PropId): THREE.Group {
    const g = new THREE.Group();
    switch (prop) {
      case 'dagger': {
        const blade = new THREE.Mesh(
          new THREE.ConeGeometry(0.05, 0.42, 4),
          new THREE.MeshStandardMaterial({ color: 0xd8dde6, metalness: 0.8, roughness: 0.2 }),
        );
        blade.position.y = 0.22;
        const hilt = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.05, 0.05),
          new THREE.MeshStandardMaterial({ color: 0x6b4423 }),
        );
        g.add(blade, hilt);
        break;
      }
      case 'bouquet': {
        const stem = new THREE.Mesh(
          new THREE.ConeGeometry(0.1, 0.3, 6),
          new THREE.MeshStandardMaterial({ color: 0x2f7a3e }),
        );
        stem.rotation.x = Math.PI;
        const flowers = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.16, 0),
          new THREE.MeshStandardMaterial({ color: 0xff5a8a }),
        );
        flowers.position.y = 0.16;
        g.add(stem, flowers);
        break;
      }
      case 'skull': {
        const cranium = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.16, 1),
          new THREE.MeshStandardMaterial({ color: 0xebe4d1, roughness: 0.7 }),
        );
        cranium.position.y = 0.12;
        g.add(cranium);
        break;
      }
      case 'letter': {
        const env = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.2, 0.03),
          new THREE.MeshStandardMaterial({ color: 0xf4ebd0 }),
        );
        const seal = new THREE.Mesh(
          new THREE.SphereGeometry(0.04, 6, 6),
          new THREE.MeshStandardMaterial({ color: 0xb81d24 }),
        );
        seal.position.z = 0.02;
        g.add(env, seal);
        break;
      }
      case 'chalice': {
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.05, 0.28, 8),
          new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.7, roughness: 0.25 }),
        );
        cup.position.y = 0.14;
        g.add(cup);
        break;
      }
      case 'crown': {
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.13, 0.16, 6, 1, true),
          new THREE.MeshStandardMaterial({
            color: 0xffd54f,
            metalness: 0.8,
            roughness: 0.2,
            side: THREE.DoubleSide,
          }),
        );
        ring.position.y = 0.1;
        g.add(ring);
        break;
      }
    }
    return g;
  }

  public triggerAudienceReaction(type: 'applause' | 'laugh' | 'gasp'): void {
    if (type === 'applause') this.audienceExcitement = 1.0;
    if (type === 'laugh') this.audienceLaugh = 1.0;
    if (type === 'gasp') this.audienceExcitement = 0.4;
  }

  // Перевод координат мыши на плоскость пола сцены (Y = 0)
  public screenToStage(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.stagePlane, hit)) {
      return { x: hit.x, z: hit.z };
    }
    return null;
  }

  public update(dt: number, snap: GameSnapshot | null): void {
    this.clock += dt;

    // Лёгкое кинематографичное покачивание камеры
    this.camera.position.set(
      this.baseCamPos.x + Math.sin(this.clock * 0.45) * 0.18,
      this.baseCamPos.y + Math.cos(this.clock * 0.35) * 0.08,
      this.baseCamPos.z,
    );
    this.camera.lookAt(this.camTarget);

    this.audienceExcitement = Math.max(0, this.audienceExcitement - dt * 0.8);
    this.audienceLaugh = Math.max(0, this.audienceLaugh - dt * 0.9);

    if (snap) {
      this.syncSpotlight(snap);
      this.syncDoors(snap);
      this.syncActors(snap, dt);
      this.syncAudience(snap);
    } else {
      // Демо-покачивание луча в лобби
      const lx = Math.sin(this.clock * 0.7) * 2.2;
      const lz = Math.cos(this.clock * 0.5) * 0.8;
      this.updateSpotVisual(lx, lz, 1.8, LIGHT_COLORS.warm.threeHex, false);
      this.syncAudience(null);
    }

    this.renderer.render(this.scene, this.camera);
  }

  private syncSpotlight(snap: GameSnapshot): void {
    const colorHex = LIGHT_COLORS[snap.spotlight.color].threeHex;
    this.updateSpotVisual(
      snap.spotlight.x,
      snap.spotlight.z,
      snap.spotlight.radius,
      colorHex,
      snap.spotlight.onTarget,
    );
  }

  private updateSpotVisual(
    x: number,
    z: number,
    radius: number,
    colorHex: number,
    onTarget: boolean,
  ): void {
    this.spotTargetObj.position.set(x, 0, z);
    this.mainSpot.color.setHex(colorHex);
    const dist = this.mainSpot.position.distanceTo(this.spotTargetObj.position);
    this.mainSpot.angle = Math.atan2(radius, dist);
    this.mainSpot.intensity = onTarget ? 64 : 46;

    this.spotFixture.lookAt(this.spotTargetObj.position);

    // Обновляем конус луча
    this.spotCone.position.copy(this.mainSpot.position);
    this.spotCone.lookAt(this.spotTargetObj.position);
    this.spotCone.scale.set(radius * 0.95, radius * 0.95, dist);
    const coneMat = this.spotCone.material as THREE.MeshBasicMaterial;
    coneMat.color.setHex(colorHex);
    coneMat.opacity = onTarget ? 0.18 : 0.1;

    // Обновляем кольцо на полу
    this.spotRing.position.set(x, 0.03, z);
    this.spotRing.scale.set(radius, 1, radius);
    const ringMat = this.spotRing.material as THREE.MeshBasicMaterial;
    ringMat.color.setHex(onTarget ? 0x6dff8e : colorHex);
    ringMat.opacity = onTarget ? 0.85 : 0.45;
  }

  private syncDoors(snap: GameSnapshot): void {
    this.leftDoorPivot.rotation.y = snap.doorAnim.left * 1.15;
    this.rightDoorPivot.rotation.y = -snap.doorAnim.right * 1.15;
  }

  private syncActors(snap: GameSnapshot, dt: number): void {
    const w = this.renderer.domElement.clientWidth;
    const h = this.renderer.domElement.clientHeight;
    const proj = new THREE.Vector3();

    for (const id of ['actorA', 'actorB'] as ActorId[]) {
      const state = snap.actors[id];
      const vis = this.actors[id];

      // Плавная интерполяция позиции
      const prevX = vis.group.position.x;
      const prevZ = vis.group.position.z;
      vis.group.position.x += (state.x - prevX) * Math.min(1, dt * 12);
      vis.group.position.z += (state.z - prevZ) * Math.min(1, dt * 12);

      const moved = Math.hypot(vis.group.position.x - prevX, vis.group.position.z - prevZ);
      const walkBob = moved > 0.005 ? Math.abs(Math.sin(this.clock * 11)) * 0.12 : 0;
      vis.group.position.y = walkBob;

      // Поворот в сторону движения или к зрителю
      if (moved > 0.008) {
        vis.group.rotation.y = Math.atan2(state.x - prevX, state.z - prevZ);
      } else {
        vis.group.rotation.y *= 0.92;
      }

      // Если забыл текст — растерянно качает головой
      if (state.forgotText) {
        vis.head.rotation.y = Math.sin(this.clock * 6) * 0.45;
      } else {
        vis.head.rotation.y = 0;
      }

      // Реквизит в руке
      if (vis.currentProp !== state.heldProp) {
        vis.currentProp = state.heldProp;
        vis.propAnchor.clear();
        if (state.heldProp) {
          vis.propAnchor.add(this.createPropMesh(state.heldProp));
        }
      }

      // 2D-позиция имени и реплики
      proj.set(vis.group.position.x, 2.05, vis.group.position.z);
      proj.project(this.camera);
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;

      vis.labelEl.textContent = state.heldProp
        ? `${state.name} ${PROP_ITEMS[state.heldProp].icon}`
        : state.name;
      vis.labelEl.style.left = `${sx}px`;
      vis.labelEl.style.top = `${sy}px`;

      if (state.line) {
        vis.bubbleEl.textContent = state.line;
        vis.bubbleEl.classList.remove('hidden');
        vis.bubbleEl.classList.toggle('funny', state.heldPropFunny);
        vis.bubbleEl.classList.toggle('forgot', state.forgotText);
        vis.bubbleEl.style.left = `${sx}px`;
        vis.bubbleEl.style.top = `${sy - 28}px`;
      } else {
        vis.bubbleEl.classList.add('hidden');
      }
    }
  }

  private syncAudience(snap: GameSnapshot | null): void {
    const pct = snap ? snap.audienceCount / 100 : 1;
    const total = this.audience.length;
    const visibleCount = Math.round(total * pct);

    for (const m of this.audience) {
      const leaving = m.leaveOrder >= visibleCount;
      const targetY = leaving ? m.baseY - 2.4 : m.baseY;
      const bounce =
        this.audienceLaugh > 0.05
          ? Math.abs(Math.sin(this.clock * 14 + m.phase)) * 0.24 * this.audienceLaugh
          : this.audienceExcitement > 0.05
            ? Math.abs(Math.sin(this.clock * 9 + m.phase)) * 0.14 * this.audienceExcitement
            : Math.sin(this.clock * 1.4 + m.phase) * 0.025;

      m.group.position.y += (targetY + bounce - m.group.position.y) * 0.12;
      m.group.rotation.z = Math.sin(this.clock * 2.2 + m.phase) * (0.04 + this.audienceLaugh * 0.12);
    }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
    this.overlayEl.remove();
  }
}
