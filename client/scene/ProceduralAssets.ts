import * as THREE from 'three';
import type { BiomeId, BuildSlotId, ModuleId, PartSlot, VehicleBuild, VehicleTypeId } from '../../shared/types.js';

// Процедурные текстуры и детализированные 3D-модели без внешних файлов

export function createRoadTexture(biome: BiomeId): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d')!;

  // Чистый, светлый, «игрушечный» асфальт как на референсе (без грязного шума)
  const baseColor =
    biome === 'alpine'
      ? '#94a0b8'
      : biome === 'rooftops'
        ? '#454a6b'
        : biome === 'canyon'
          ? '#c48f65'
          : biome === 'ice'
            ? '#90ddf5'
            : '#4a3d42';

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  // Лёгкие полосы движения
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fillRect(88, 0, 120, 512);
  ctx.fillRect(304, 0, 120, 512);

  // Тонкие белые полосы вдоль краёв асфальта
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(36, 0, 6, 512);
  ctx.fillRect(470, 0, 6, 512);

  // Сочные красно-белые гоночные поребрики по краям дороги
  const curbA = biome === 'rooftops' ? '#ff4da6' : biome === 'ice' ? '#38b6ff' : '#ff4757';
  const curbB = '#ffffff';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? curbA : curbB;
    ctx.fillRect(0, y, 34, 64);
    ctx.fillRect(478, y, 34, 64);
  }

  // Чистая светлая центральная разметка
  ctx.fillStyle = biome === 'volcano' ? '#ffb703' : '#e6efff';
  for (let y = 20; y < 512; y += 128) {
    ctx.fillRect(251, y, 10, 70);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createBoostTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;

  ctx.fillStyle = '#072b28';
  ctx.fillRect(0, 0, 256, 256);

  // Светящиеся неоновые шевроны >>>
  for (let y = 0; y < 256; y += 85) {
    ctx.beginPath();
    ctx.moveTo(28, y + 66);
    ctx.lineTo(128, y + 12);
    ctx.lineTo(228, y + 66);
    ctx.lineTo(228, y + 84);
    ctx.lineTo(128, y + 36);
    ctx.lineTo(28, y + 84);
    ctx.closePath();
    ctx.fillStyle = '#00ffaa';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createRampTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;

  ctx.fillStyle = '#ff9f1c';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#1b1d26';
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(20, y + 54);
    ctx.lineTo(128, y + 12);
    ctx.lineTo(236, y + 54);
    ctx.lineTo(236, y + 64);
    ctx.lineTo(128, y + 26);
    ctx.lineTo(20, y + 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createWallTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;

  ctx.fillStyle = '#b8422b';
  ctx.fillRect(0, 0, 256, 128);

  // Кирпичная кладка
  ctx.strokeStyle = '#5c1d12';
  ctx.lineWidth = 4;
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    const offset = row % 2 === 0 ? 0 : 32;
    for (let x = offset; x < 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 32);
      ctx.stroke();
    }
  }

  // Жёлто-чёрная предупреждающая полоса по центру
  ctx.fillStyle = '#ffd15c';
  ctx.fillRect(0, 48, 256, 30);
  ctx.fillStyle = '#161820';
  for (let x = -30; x < 280; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 78);
    ctx.lineTo(x + 16, 48);
    ctx.lineTo(x + 30, 48);
    ctx.lineTo(x + 14, 78);
    ctx.closePath();
    ctx.fill();
  }

  return new THREE.CanvasTexture(cv);
}

export function createBuildingTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 512;
  const ctx = cv.getContext('2d')!;

  ctx.fillStyle = '#1d2033';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 18; y < 495; y += 32) {
    for (let x = 16; x < 240; x += 32) {
      const lit = Math.random() > 0.38;
      ctx.fillStyle = lit
        ? Math.random() > 0.25
          ? '#ffe48f'
          : '#66f0ff'
        : '#121524';
      ctx.fillRect(x, y, 20, 18);
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createBarrelTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;

  ctx.fillStyle = '#d62828';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#2b2d42';
  ctx.fillRect(0, 18, 128, 10);
  ctx.fillRect(0, 100, 128, 10);
  ctx.fillStyle = '#ffd15c';
  ctx.fillRect(0, 48, 128, 32);
  ctx.fillStyle = '#111';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TNT', 64, 65);

  return new THREE.CanvasTexture(cv);
}

export function createSkyTexture(biome: BiomeId): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (biome === 'alpine') {
    grad.addColorStop(0, '#137ef2');
    grad.addColorStop(0.45, '#42b8ff');
    grad.addColorStop(0.78, '#8ad9ff');
    grad.addColorStop(1, '#d6f4ff');
  } else if (biome === 'rooftops') {
    grad.addColorStop(0, '#0d0b24');
    grad.addColorStop(0.55, '#2b1952');
    grad.addColorStop(1, '#ff5c8a');
  } else if (biome === 'canyon') {
    grad.addColorStop(0, '#7c2d12');
    grad.addColorStop(0.5, '#e87a48');
    grad.addColorStop(1, '#ffd49b');
  } else if (biome === 'ice') {
    grad.addColorStop(0, '#081529');
    grad.addColorStop(0.45, '#194878');
    grad.addColorStop(0.8, '#3bd1c8');
    grad.addColorStop(1, '#b8f3ff');
  } else {
    grad.addColorStop(0, '#120406');
    grad.addColorStop(0.55, '#4d120c');
    grad.addColorStop(1, '#ff5a1f');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Звёзды для ночных биомов
  if (biome === 'rooftops' || biome === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 120; i++) {
      ctx.fillRect(Math.random() * 512, Math.random() * 120, 2, 2);
    }
  }

  // Солнце / луна
  const sunX = 256;
  const sunY = biome === 'volcano' ? 175 : 140;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 55);
  sunGrad.addColorStop(0, biome === 'ice' ? '#e8ffff' : '#fff8d6');
  sunGrad.addColorStop(0.4, biome === 'rooftops' ? 'rgba(255,92,138,0.6)' : 'rgba(255,210,110,0.45)');
  sunGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 55, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(cv);
}

export function createShadowTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.58)');
  g.addColorStop(0.65, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

export function createCrateTexture(): THREE.CanvasTexture {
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
  return new THREE.CanvasTexture(cv);
}

export function createCheckerTexture(): THREE.CanvasTexture {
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
  tex.repeat.set(4, 1);
  return tex;
}

// --- Детализированные 3D-модели самоделок ---

export function buildDetailedWheel(kind: VehicleBuild['wheels'] = 'wheels_std'): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1c1e26, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd8e0ea, metalness: 0.75, roughness: 0.25 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xe84828, roughness: 0.4 });
  const springMat = new THREE.MeshStandardMaterial({ color: 0xffbe0b, metalness: 0.5, roughness: 0.35 });

  if (kind === 'wheels_ski') {
    const ski = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 1.85), rimMat);
    ski.position.y = -0.35;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.45), hubMat);
    tip.position.set(0, -0.24, 1.05);
    tip.rotation.x = -0.5;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 6), tireMat);
    strut.position.y = -0.05;
    g.add(ski, tip, strut);
    return g;
  }

  const radius = kind === 'wheels_monster' ? 0.82 : 0.56;
  const width = kind === 'wheels_monster' ? 0.62 : 0.42;

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14), tireMat);
  tire.rotation.z = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.03, 10), rimMat);
  rim.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.06, 8), hubMat);
  hub.rotation.z = Math.PI / 2;
  g.add(tire, rim, hub);

  if (kind === 'wheels_spring') {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.52, 8), springMat);
    coil.position.y = 0.42;
    g.add(coil);
  }
  return g;
}

export function buildBuildModuleMesh(slot: BuildSlotId, mod: ModuleId): THREE.Object3D | null {
  if (mod === 'none') return null;

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe6a938, metalness: 0.6, roughness: 0.3 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x3b404d, metalness: 0.7, roughness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xe84828, roughness: 0.35 });
  const cyanMat = new THREE.MeshStandardMaterial({ color: 0x2ec4e6, roughness: 0.3, metalness: 0.2 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 });

  if (slot === 'front') {
    if (mod === 'ram_plow') {
      const g = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 0.55), steelMat);
      blade.position.set(0, 0.75, 2.0);
      blade.rotation.x = 0.34;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 0.4), darkMetal);
      bar.position.set(0, 0.7, 1.72);
      g.add(blade, bar);
      return g;
    }
    if (mod === 'spike_bumper') {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.35, 0.32), darkMetal);
      bar.position.set(0, 0.75, 1.78);
      g.add(bar);
      for (const x of [-0.95, -0.48, 0, 0.48, 0.95]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.75, 6), chromeMat);
        sp.rotation.x = Math.PI / 2;
        sp.position.set(x, 0.75, 2.22);
        g.add(sp);
      }
      return g;
    }
  }

  if (slot === 'rear') {
    if (mod === 'turbo_jet') {
      const g = new THREE.Group();
      for (const x of [-0.42, 0.42]) {
        const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.35, 10), accentMat);
        jet.rotation.x = Math.PI / 2;
        jet.position.set(x, 1.15, -1.95);
        g.add(jet);
      }
      return g;
    }
    if (mod === 'double_boost') {
      const g = new THREE.Group();
      for (const x of [-0.48, 0.48]) {
        const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.95, 6, 10), cyanMat);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(x, 1.18, -1.78);
        g.add(tank);
      }
      return g;
    }
  }

  if (slot === 'top') {
    if (mod === 'spoiler') {
      const g = new THREE.Group();
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.12, 0.65), accentMat);
      wing.position.set(0, 2.35, -1.35);
      wing.rotation.x = 0.16;
      for (const x of [-0.85, 0.85]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.3), darkMetal);
        strut.position.set(x, 1.85, -1.35);
        g.add(strut);
      }
      g.add(wing);
      return g;
    }
    if (mod === 'steel_cage') {
      const cage = new THREE.Mesh(
        new THREE.BoxGeometry(2.25, 1.5, 2.6),
        new THREE.MeshBasicMaterial({ color: 0x90e0ef, wireframe: true }),
      );
      cage.position.set(0, 1.5, 0);
      return cage;
    }
    if (mod === 'magnet_crate') {
      const g = new THREE.Group();
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 8, 14, Math.PI), accentMat);
      arc.position.set(0, 2.5, -0.2);
      const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), chromeMat);
      tipL.position.set(-0.45, 2.36, -0.2);
      const tipR = tipL.clone();
      tipR.position.x = 0.45;
      g.add(arc, tipL, tipR);
      return g;
    }
  }

  if (slot === 'sideL' || slot === 'sideR') {
    const dir = slot === 'sideL' ? 1 : -1;
    if (mod === 'glider_wing') {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 1.35), cyanMat);
      wing.position.set(dir * 2.05, 1.32, -0.1);
      wing.rotation.z = dir * 0.1;
      return wing;
    }
    if (mod === 'side_spikes') {
      const g = new THREE.Group();
      for (const z of [-0.8, 0, 0.8]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.72, 6), chromeMat);
        sp.rotation.z = -dir * (Math.PI / 2);
        sp.position.set(dir * 1.48, 0.9, z);
        g.add(sp);
      }
      return g;
    }
    if (mod === 'armor_plate') {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 2.6), darkMetal);
      plate.position.set(dir * 1.24, 0.96, 0);
      return plate;
    }
  }

  return null;
}

export function buildDetailedChassis(
  type: VehicleTypeId,
  bodyGroup: THREE.Group,
  colorHex: string,
  accentHex: string,
): { roof: THREE.Object3D; scarf: THREE.Mesh } {
  const mainMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.22 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.42, metalness: 0.15 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, metalness: 0.85, roughness: 0.15 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x262a36, roughness: 0.8 });

  // Рама и оси колёс
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.24, 2.9), darkMat);
  frame.position.y = 0.56;
  bodyGroup.add(frame);

  for (const z of [-1.15, 1.15]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.35, 6), chromeMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.55, z);
    bodyGroup.add(axle);
  }

  // Две выхлопные трубы и задние красные стоп-сигналы
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff4c2 });
  for (const sx of [-0.45, 0.45]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.75, 8), chromeMat);
    pipe.rotation.x = Math.PI / 2 - 0.25;
    pipe.position.set(sx, 0.75, -1.7);
    bodyGroup.add(pipe);
  }
  for (const sx of [-0.72, 0.72]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.12), tailMat);
    tail.position.set(sx, 0.92, -1.55);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10), headMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(sx, 0.92, 1.56);
    bodyGroup.add(tail, head);
  }

  const roof = new THREE.Group();

  if (type === 'bathtub') {
    // Округлая эмалированная ванна с бортиками, краном и пузырьками пены!
    const tubMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.2, metalness: 0.1 });
    const tubBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.88, 1.45, 8, 14), tubMat);
    tubBody.rotation.x = Math.PI / 2;
    tubBody.scale.set(1.05, 1, 0.65);
    tubBody.position.set(0, 0.96, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.18, 2.4), mainMat);
    stripe.position.set(0, 1.18, 0);
    // Хромированный кран спереди
    const faucetNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.75, 8), chromeMat);
    faucetNeck.position.set(0, 1.55, 1.25);
    const faucetSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 8), chromeMat);
    faucetSpout.rotation.x = Math.PI / 2;
    faucetSpout.position.set(0, 1.88, 1.05);
    // Пузырьки пены
    const foamMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    for (const [fx, fz, r] of [
      [-0.5, 0.6, 0.22],
      [0.45, 0.5, 0.25],
      [0.5, -0.5, 0.2],
      [-0.45, -0.6, 0.24],
    ] as const) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), foamMat);
      b.position.set(fx, 1.38, fz);
      roof.add(b);
    }
    roof.add(tubBody, stripe, faucetNeck, faucetSpout);
  } else if (type === 'sofa') {
    // Плюшевый диван с подушками, валиками-подлокотниками и золотыми пуговицами
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.55, 2.4), mainMat);
    seat.position.set(0, 0.95, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.1, 0.55), mainMat);
    back.position.set(0, 1.55, -0.95);
    const armGeo = new THREE.CylinderGeometry(0.28, 0.28, 2.35, 10);
    armGeo.rotateX(Math.PI / 2);
    const armL = new THREE.Mesh(armGeo, accentMat);
    armL.position.set(-1.05, 1.25, 0);
    const armR = new THREE.Mesh(armGeo, accentMat);
    armR.position.set(1.05, 1.25, 0);
    // Золотой бампер
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.32, 0.35), chromeMat);
    bumper.position.set(0, 0.72, 1.55);
    roof.add(seat, back, armL, armR, bumper);
  } else if (type === 'cart') {
    // Супермаркетная тележка с решёткой, ручкой и мини-пушкой на носу!
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      metalness: 0.8,
      roughness: 0.2,
      wireframe: true,
    });
    const basket = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.95, 2.35), wireMat);
    basket.position.set(0, 1.28, 0.1);
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 2.3), mainMat);
    bottom.position.set(0, 0.8, 0.1);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.85, 8), accentMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 2.02, -1.18);
    // Мини-пушка на носу
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.2, 10), darkMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(0, 1.2, 1.55);
    roof.add(basket, bottom, handle, cannon);
  } else {
    // Гроб на лыжах: вытянутая гранёная форма, золотая окантовка и лыжи!
    const coffin = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.75, 3.2, 6), mainMat);
    coffin.rotation.x = Math.PI / 2;
    coffin.scale.set(1.0, 1.0, 0.58);
    coffin.position.set(0, 1.08, 0);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 2.6), accentMat);
    trim.position.set(0, 1.48, 0);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.22), accentMat);
    cross.position.set(0, 1.48, 0.55);
    // Лыжи по бокам
    for (const sx of [-1.2, 1.2]) {
      const ski = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 3.6), accentMat);
      ski.position.set(sx, 0.22, 0.1);
      roof.add(ski);
    }
    roof.add(coffin, trim, cross);
  }

  bodyGroup.add(roof);

  // Харизматичный водитель в шлеме + развевающийся шарфик!
  const driver = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.36, 4, 8), darkMat);
  torso.position.set(0, 1.48, -0.2);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12), mainMat);
  helmet.position.set(0, 1.98, -0.2);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.18, 0.24),
    new THREE.MeshBasicMaterial({ color: 0x38e8ff }),
  );
  visor.position.set(0, 2.0, 0.06);
  const scarf = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.1, 0.95),
    new THREE.MeshBasicMaterial({ color: 0xffd15c }),
  );
  scarf.position.set(0, 1.72, -0.78);
  driver.add(torso, helmet, visor, scarf);
  bodyGroup.add(driver);

  return { roof, scarf };
}

export function buildPineTree(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xa46c3d, roughness: 0.8 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x2cb852, roughness: 0.65, flatShading: true });
  const leafLight = new THREE.MeshStandardMaterial({ color: 0x45d664, roughness: 0.65, flatShading: true });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 2.8, 7), trunkMat);
  trunk.position.y = 1.4;
  const c1 = new THREE.Mesh(new THREE.ConeGeometry(4.0, 5.2, 7), leafDark);
  c1.position.y = 4.6;
  const c2 = new THREE.Mesh(new THREE.ConeGeometry(3.0, 4.8, 7), leafLight);
  c2.position.y = 7.8;
  const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.4, 7), leafLight);
  c3.position.y = 10.6;
  g.add(trunk, c1, c2, c3);
  return g;
}

export function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

// Парящий небесный остров с объёмной светло-каменной скалой, сочной лаймовой травой, ёлками и маяком
export function buildFloatingIsland(withLighthouse: boolean, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const rockLight = new THREE.MeshStandardMaterial({ color: 0xb59f96, roughness: 0.85, flatShading: true });
  const rockMid = new THREE.MeshStandardMaterial({ color: 0x9b8682, roughness: 0.88, flatShading: true });
  const grassTop = new THREE.MeshStandardMaterial({ color: 0x79e254, roughness: 0.6, flatShading: true });
  const grassEdge = new THREE.MeshStandardMaterial({ color: 0x52c442, roughness: 0.65, flatShading: true });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x3ec957, roughness: 0.6 });

  // Составная объёмная скала снизу (мягче и натуральнее, чем один острый треугольник)
  const rockMain = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 5.2, 11.5, 8), rockLight);
  rockMain.position.y = -6.8;
  const rockTip = new THREE.Mesh(new THREE.ConeGeometry(5.6, 6.5, 7), rockMid);
  rockTip.rotation.x = Math.PI;
  rockTip.position.set(0.6, -15.2, -0.4);
  const rockSideA = new THREE.Mesh(new THREE.DodecahedronGeometry(6.2, 0), rockMid);
  rockSideA.scale.set(1.1, 1.35, 0.9);
  rockSideA.position.set(-5.8, -5.8, 3.2);
  const rockSideB = new THREE.Mesh(new THREE.DodecahedronGeometry(5.5, 0), rockLight);
  rockSideB.scale.set(1.0, 1.25, 1.0);
  rockSideB.position.set(6.0, -5.2, -2.8);

  // Толстая двухслойная лаймовая шапка травы сверху
  const grassBase = new THREE.Mesh(new THREE.CylinderGeometry(13.6, 12.8, 1.8, 8), grassEdge);
  grassBase.position.y = -0.3;
  const grassCap = new THREE.Mesh(new THREE.CylinderGeometry(13.8, 13.8, 1.5, 8), grassTop);
  grassCap.position.y = 1.1;
  g.add(rockMain, rockTip, rockSideA, rockSideB, grassBase, grassCap);

  // Деревья и кусты на острове
  const t1 = buildPineTree();
  t1.position.set(-5.6, 1.8, -2.5);
  t1.scale.setScalar(0.95);
  const t2 = buildPineTree();
  t2.position.set(5.8, 1.8, 2.0);
  t2.scale.setScalar(0.75);
  const bush1 = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), bushMat);
  bush1.scale.set(1.2, 0.85, 1.1);
  bush1.position.set(2.8, 2.5, -5.2);
  const bush2 = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), bushMat);
  bush2.position.set(-3.2, 2.4, 4.6);
  g.add(t1, t2, bush1, bush2);

  // Красно-белый маяк как на референсе
  if (withLighthouse) {
    const lh = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4747, roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafd, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffd166,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });

    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.7, 3.6, 12), whiteMat);
    s1.position.y = 1.8;
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 3.4, 12), redMat);
    s2.position.y = 5.3;
    const s3 = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.8, 3.0, 12), whiteMat);
    s3.position.y = 8.5;
    const balcony = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.6, 0.5, 12), redMat);
    balcony.position.y = 10.1;
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.7, 12), glassMat);
    lamp.position.y = 11.1;
    const dome = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.5, 12), redMat);
    dome.position.y = 13.2;
    lh.add(s1, s2, s3, balcony, lamp, dome);
    lh.position.set(0.4, 1.8, -0.8);
    g.add(lh);
  }

  enableShadows(g, true, true);
  g.scale.setScalar(scale);
  return g;
}

export function buildWoodenFenceSegment(length: number): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xc2854d, roughness: 0.72 });
  const postGeo = new THREE.BoxGeometry(0.46, 1.9, 0.46);
  const railGeo = new THREE.BoxGeometry(0.26, 0.36, length);

  const p1 = new THREE.Mesh(postGeo, woodMat);
  p1.position.set(0, 0.95, -length * 0.42);
  const p2 = new THREE.Mesh(postGeo, woodMat);
  p2.position.set(0, 0.95, length * 0.42);
  const rTop = new THREE.Mesh(railGeo, woodMat);
  rTop.position.set(0, 1.5, 0);
  const rBot = new THREE.Mesh(railGeo, woodMat);
  rBot.position.set(0, 0.82, 0);
  g.add(p1, p2, rTop, rBot);
  enableShadows(g, true, true);
  return g;
}

export function buildMountainPeak(): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6c849e, roughness: 0.92, flatShading: true });
  const rockDark = new THREE.MeshStandardMaterial({ color: 0x526982, roughness: 0.95, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, roughness: 0.65, flatShading: true });

  const main = new THREE.Mesh(new THREE.ConeGeometry(48, 92, 7), rockMat);
  main.position.set(0, 46, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(19, 36, 7), snowMat);
  cap.position.set(0, 74.5, 0);

  const subL = new THREE.Mesh(new THREE.ConeGeometry(34, 62, 6), rockDark);
  subL.position.set(-28, 31, 14);
  const capL = new THREE.Mesh(new THREE.ConeGeometry(13, 24, 6), snowMat);
  capL.position.set(-28, 50.5, 14);

  const subR = new THREE.Mesh(new THREE.ConeGeometry(30, 54, 6), rockDark);
  subR.position.set(26, 27, -10);

  g.add(main, cap, subL, capL, subR);
  return g;
}

export function buildCloud(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdff2ff,
    emissiveIntensity: 0.35,
    roughness: 0.95,
  });
  for (const [x, y, z, r] of [
    [0, 0, 0, 6.2],
    [-5.5, -1.0, 0.8, 4.6],
    [5.5, -0.8, -0.8, 4.9],
    [1.8, 2.4, 0, 4.2],
    [-2.4, 1.8, -0.5, 3.8],
  ] as const) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    p.scale.set(1.15, 0.85, 0.95);
    p.position.set(x, y, z);
    g.add(p);
  }
  return g;
}

export type DetailedVehicleParts = Record<PartSlot, THREE.Object3D>;
