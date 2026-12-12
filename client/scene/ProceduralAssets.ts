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

// Сочный GLSL-шейдер неба (глубокий зенит, тёплый горизонт, солнечный диск с ореолом)
export function createSkyShaderMaterial(biome: BiomeId): THREE.ShaderMaterial {
  const presets: Record<BiomeId, { top: number; mid: number; horizon: number; sun: number }> = {
    alpine: { top: 0x0b6ef5, mid: 0x3cb8ff, horizon: 0xd4f4ff, sun: 0xfff6cf },
    rooftops: { top: 0x0b0820, mid: 0x2a1854, horizon: 0xff5a8a, sun: 0xffa6c1 },
    canyon: { top: 0x7c2c14, mid: 0xe67a45, horizon: 0xffe2ad, sun: 0xfff3c4 },
    ice: { top: 0x071730, mid: 0x164a84, horizon: 0x7beeff, sun: 0xe8ffff },
    volcano: { top: 0x120406, mid: 0x52150c, horizon: 0xff6b24, sun: 0xffb703 },
  };
  const p = presets[biome];

  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(p.top) },
      uMidColor: { value: new THREE.Color(p.mid) },
      uHorizonColor: { value: new THREE.Color(p.horizon) },
      uSunColor: { value: new THREE.Color(p.sun) },
      uSunDir: { value: new THREE.Vector3(-0.42, 0.44, 0.8).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        // Градиент: горизонт (d.y ~ -0.05..0.08) -> середина -> глубокий зенит
        float tLow = smoothstep(-0.18, 0.14, d.y);
        float tHigh = smoothstep(0.08, 0.62, d.y);
        vec3 col = mix(uHorizonColor, uMidColor, tLow);
        col = mix(col, uTopColor, tHigh);

        // Солнечный диск и мягкий золотистый ореол
        float sunDot = max(dot(d, uSunDir), 0.0);
        float halo = pow(sunDot, 14.0) * 0.38;
        float disc = smoothstep(0.9975, 0.9992, sunDot) * 0.95;
        col += uSunColor * (halo + disc);

        // Мягкие перистые облачные полосы в небе
        float band = sin(d.x * 11.0 + d.z * 7.0) * cos(d.y * 18.0 - d.x * 5.0);
        float wisp = smoothstep(0.55, 0.95, band) * smoothstep(0.04, 0.25, d.y) * smoothstep(0.65, 0.25, d.y);
        col = mix(col, vec3(1.0), wisp * 0.16);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createSkyTexture(biome: BiomeId): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (biome === 'alpine') {
    grad.addColorStop(0, '#0a74eb');
    grad.addColorStop(0.42, '#2eaef8');
    grad.addColorStop(0.76, '#76d4ff');
    grad.addColorStop(1, '#c8f1ff');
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

// Красно-белый щит-стрелка поворота (как в Mario Kart 8!)
export function createChevronSignTexture(dir: 1 | -1): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 96;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#fafcff';
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#ef3e3e';
  for (let x = -32; x < 288; x += 64) {
    ctx.beginPath();
    if (dir === 1) {
      ctx.moveTo(x + 36, 8);
      ctx.lineTo(x + 6, 48);
      ctx.lineTo(x + 36, 88);
      ctx.lineTo(x + 62, 88);
      ctx.lineTo(x + 32, 48);
      ctx.lineTo(x + 62, 8);
    } else {
      ctx.moveTo(x + 26, 8);
      ctx.lineTo(x + 56, 48);
      ctx.lineTo(x + 26, 88);
      ctx.lineTo(x, 88);
      ctx.lineTo(x + 30, 48);
      ctx.lineTo(x, 8);
    }
    ctx.closePath();
    ctx.fill();
  }
  return new THREE.CanvasTexture(cv);
}

// Разноцветная гирлянда с флажками над трассой
export function buildFlagGarland(spanWidth: number): THREE.Group {
  const g = new THREE.Group();
  const colors = [0xff4757, 0xffbe0b, 0x2ec4e6, 0x45d664, 0xff7b29];
  const ropeMat = new THREE.MeshBasicMaterial({ color: 0x3b404d });
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, spanWidth, 8), ropeMat);
  rope.rotation.z = Math.PI / 2;
  rope.position.y = 8.2;
  g.add(rope);

  const count = 12;
  const flagGeo = new THREE.ConeGeometry(0.65, 1.35, 3);
  flagGeo.rotateX(Math.PI);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count - 0.5;
    const x = t * (spanWidth - 2);
    const sag = Math.cos(t * Math.PI) * 1.1;
    const flag = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.5 }),
    );
    flag.position.set(x, 7.6 - sag, 0);
    g.add(flag);
  }
  return g;
}

// --- Хелпер скруглённых 3D-блоков с фасками (как Bevel в Blender) ---

export function createRoundedBoxGeo(
  w: number,
  h: number,
  d: number,
  bevel = 0.1,
  bevelSegs = 4,
): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.28, h * 0.28, d * 0.28);
  const iw = Math.max(0.02, w - b * 2);
  const ih = Math.max(0.02, h - b * 2);
  const id = Math.max(0.02, d - b * 2);

  const shape = new THREE.Shape();
  const hw = iw * 0.5;
  const hh = ih * 0.5;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: id,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: bevelSegs,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

// --- Высокополигональные детализированные 3D-модели самоделок ---

export function buildDetailedWheel(kind: VehicleBuild['wheels'] = 'wheels_std'): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x222530, roughness: 0.78 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f2, metalness: 0.65, roughness: 0.22 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xff5238, roughness: 0.35 });
  const springMat = new THREE.MeshStandardMaterial({ color: 0xffc300, metalness: 0.5, roughness: 0.3 });

  if (kind === 'wheels_ski') {
    const ski = new THREE.Mesh(createRoundedBoxGeo(0.36, 0.12, 1.95, 0.04, 3), rimMat);
    ski.position.y = -0.34;
    const tip = new THREE.Mesh(createRoundedBoxGeo(0.36, 0.12, 0.52, 0.04, 3), hubMat);
    tip.position.set(0, -0.22, 1.08);
    tip.rotation.x = -0.5;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.58, 16), tireMat);
    strut.position.y = -0.04;
    g.add(ski, tip, strut);
    return g;
  }

  const scale = kind === 'wheels_monster' ? 1.42 : 1.0;

  // Гладкая округлая шина из тора + внутренняя стенка (32 сегмента!)
  const tireTorus = new THREE.Mesh(new THREE.TorusGeometry(0.38 * scale, 0.2 * scale, 16, 32), tireMat);
  tireTorus.rotation.y = Math.PI / 2;
  const tireCore = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * scale, 0.4 * scale, 0.36 * scale, 28), tireMat);
  tireCore.rotation.z = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.28 * scale, 0.4 * scale, 24), rimMat);
  rim.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 16, 12), hubMat);
  hub.scale.set(1.6, 1, 1);
  g.add(tireTorus, tireCore, rim, hub);

  if (kind === 'wheels_spring') {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.54, 18), springMat);
    coil.position.y = 0.44;
    g.add(coil);
  }
  return g;
}

export function buildBuildModuleMesh(slot: BuildSlotId, mod: ModuleId): THREE.Object3D | null {
  if (mod === 'none') return null;

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xffb703, metalness: 0.45, roughness: 0.32 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x3b4254, metalness: 0.55, roughness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xff4738, roughness: 0.32 });
  const cyanMat = new THREE.MeshStandardMaterial({ color: 0x38d9ff, roughness: 0.28, metalness: 0.15 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xebf0f7, metalness: 0.78, roughness: 0.18 });
  const innerDark = new THREE.MeshBasicMaterial({ color: 0x1a1d28 });

  if (slot === 'front') {
    if (mod === 'ram_plow') {
      const g = new THREE.Group();
      const blade = new THREE.Mesh(createRoundedBoxGeo(2.85, 0.96, 0.56, 0.12, 4), steelMat);
      blade.position.set(0, 0.76, 2.02);
      blade.rotation.x = 0.32;
      const bar = new THREE.Mesh(createRoundedBoxGeo(2.45, 0.28, 0.44, 0.06, 3), darkMetal);
      bar.position.set(0, 0.72, 1.72);
      g.add(blade, bar);
      return g;
    }
    if (mod === 'spike_bumper') {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(createRoundedBoxGeo(2.55, 0.38, 0.36, 0.08, 3), darkMetal);
      bar.position.set(0, 0.75, 1.78);
      g.add(bar);
      for (const x of [-0.95, -0.48, 0, 0.48, 0.95]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.78, 18), chromeMat);
        sp.rotation.x = Math.PI / 2;
        sp.position.set(x, 0.75, 2.24);
        g.add(sp);
      }
      return g;
    }
  }

  if (slot === 'rear') {
    if (mod === 'turbo_jet') {
      // Сочная гладкая красная турбина-сопло (как на референсе!)
      const g = new THREE.Group();
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.58, 1.55, 28), accentMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 1.05, -2.05);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.09, 14, 28), accentMat);
      lip.position.set(0, 1.05, -2.82);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 24), innerDark);
      core.rotation.x = Math.PI / 2;
      core.position.set(0, 1.05, -2.82);
      g.add(nozzle, lip, core);
      return g;
    }
    if (mod === 'double_boost') {
      const g = new THREE.Group();
      for (const x of [-0.48, 0.48]) {
        const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.98, 12, 20), cyanMat);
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
      const wing = new THREE.Mesh(createRoundedBoxGeo(2.75, 0.16, 0.68, 0.05, 4), accentMat);
      wing.position.set(0, 2.36, -1.35);
      wing.rotation.x = 0.16;
      for (const x of [-0.85, 0.85]) {
        const strut = new THREE.Mesh(createRoundedBoxGeo(0.14, 1.02, 0.34, 0.04, 3), darkMetal);
        strut.position.set(x, 1.85, -1.35);
        g.add(strut);
      }
      g.add(wing);
      return g;
    }
    if (mod === 'steel_cage') {
      const g = new THREE.Group();
      const barGeo = new THREE.CylinderGeometry(0.07, 0.07, 2.5, 12);
      for (const x of [-1.05, 1.05]) {
        const topRail = new THREE.Mesh(barGeo, chromeMat);
        topRail.rotation.x = Math.PI / 2;
        topRail.position.set(x, 2.15, 0);
        g.add(topRail);
        for (const z of [-1.1, 1.1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.3, 12), chromeMat);
          post.position.set(x, 1.5, z);
          g.add(post);
        }
      }
      return g;
    }
    if (mod === 'magnet_crate') {
      const g = new THREE.Group();
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.15, 14, 28, Math.PI), accentMat);
      arc.position.set(0, 2.52, -0.2);
      const tipL = new THREE.Mesh(createRoundedBoxGeo(0.28, 0.3, 0.28, 0.05, 3), chromeMat);
      tipL.position.set(-0.46, 2.36, -0.2);
      const tipR = tipL.clone();
      tipR.position.x = 0.46;
      g.add(arc, tipL, tipR);
      return g;
    }
  }

  if (slot === 'sideL' || slot === 'sideR') {
    const dir = slot === 'sideL' ? 1 : -1;
    if (mod === 'glider_wing') {
      const wing = new THREE.Mesh(createRoundedBoxGeo(2.25, 0.16, 1.4, 0.06, 4), cyanMat);
      wing.position.set(dir * 2.08, 1.32, -0.1);
      wing.rotation.z = dir * 0.1;
      return wing;
    }
    if (mod === 'side_spikes') {
      const g = new THREE.Group();
      for (const z of [-0.8, 0, 0.8]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.76, 18), chromeMat);
        sp.rotation.z = -dir * (Math.PI / 2);
        sp.position.set(dir * 1.48, 0.9, z);
        g.add(sp);
      }
      return g;
    }
    if (mod === 'armor_plate') {
      const plate = new THREE.Mesh(createRoundedBoxGeo(0.32, 0.88, 2.65, 0.08, 4), darkMetal);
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

  // Рама и оси колёс (скруглённая рама)
  const frame = new THREE.Mesh(createRoundedBoxGeo(1.76, 0.28, 2.95, 0.06, 3), darkMat);
  frame.position.y = 0.56;
  bodyGroup.add(frame);

  for (const z of [-1.15, 1.15]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.35, 16), chromeMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.55, z);
    bodyGroup.add(axle);
  }

  // Две выхлопные трубы и задние красные стоп-сигналы
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff4c2 });
  for (const sx of [-0.45, 0.45]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.75, 16), chromeMat);
    pipe.rotation.x = Math.PI / 2 - 0.25;
    pipe.position.set(sx, 0.75, -1.7);
    bodyGroup.add(pipe);
  }
  for (const sx of [-0.72, 0.72]) {
    const tail = new THREE.Mesh(createRoundedBoxGeo(0.36, 0.18, 0.14, 0.04, 3), tailMat);
    tail.position.set(sx, 0.92, -1.55);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 20), headMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(sx, 0.92, 1.56);
    bodyGroup.add(tail, head);
  }

  const roof = new THREE.Group();

  if (type === 'bathtub') {
    // Округлая высокополигональная ванна с толстыми мягкими бортами, краном и пеной
    const tubMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.2, metalness: 0.08 });
    const tubBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 1.48, 16, 28), tubMat);
    tubBody.rotation.x = Math.PI / 2;
    tubBody.scale.set(1.06, 1, 0.65);
    tubBody.position.set(0, 0.96, 0);
    const stripe = new THREE.Mesh(createRoundedBoxGeo(1.98, 0.22, 2.45, 0.07, 4), mainMat);
    stripe.position.set(0, 1.18, 0);
    const faucetNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.75, 16), chromeMat);
    faucetNeck.position.set(0, 1.55, 1.25);
    const faucetSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 16), chromeMat);
    faucetSpout.rotation.x = Math.PI / 2;
    faucetSpout.position.set(0, 1.88, 1.05);
    const foamMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    for (const [fx, fz, r] of [
      [-0.5, 0.6, 0.24],
      [0.45, 0.5, 0.26],
      [0.5, -0.5, 0.22],
      [-0.45, -0.6, 0.25],
    ] as const) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), foamMat);
      b.position.set(fx, 1.38, fz);
      roof.add(b);
    }
    roof.add(tubBody, stripe, faucetNeck, faucetSpout);
  } else if (type === 'sofa') {
    // Мягкий скруглённый диван с валиками-подлокотниками
    const seat = new THREE.Mesh(createRoundedBoxGeo(2.18, 0.58, 2.45, 0.14, 4), mainMat);
    seat.position.set(0, 0.95, 0);
    const back = new THREE.Mesh(createRoundedBoxGeo(2.18, 1.12, 0.58, 0.14, 4), mainMat);
    back.position.set(0, 1.55, -0.95);
    const armGeo = new THREE.CapsuleGeometry(0.28, 1.85, 12, 20);
    armGeo.rotateX(Math.PI / 2);
    const armL = new THREE.Mesh(armGeo, accentMat);
    armL.position.set(-1.06, 1.25, 0);
    const armR = new THREE.Mesh(armGeo, accentMat);
    armR.position.set(1.06, 1.25, 0);
    const bumper = new THREE.Mesh(createRoundedBoxGeo(2.34, 0.34, 0.38, 0.09, 4), chromeMat);
    bumper.position.set(0, 0.72, 1.55);
    roof.add(seat, back, armL, armR, bumper);
  } else if (type === 'cart') {
    const basket = new THREE.Mesh(createRoundedBoxGeo(1.82, 0.92, 2.38, 0.1, 4), mainMat);
    basket.position.set(0, 1.22, 0.1);
    const rim = new THREE.Mesh(createRoundedBoxGeo(1.9, 0.16, 2.46, 0.05, 3), chromeMat);
    rim.position.set(0, 1.66, 0.1);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.88, 18), accentMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 2.04, -1.18);
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.27, 1.25, 22), darkMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(0, 1.2, 1.58);
    roof.add(basket, rim, handle, cannon);
  } else {
    const coffin = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.76, 3.25, 8), mainMat);
    coffin.rotation.x = Math.PI / 2;
    coffin.scale.set(1.0, 1.0, 0.58);
    coffin.position.set(0, 1.08, 0);
    const trim = new THREE.Mesh(createRoundedBoxGeo(0.24, 0.14, 2.6, 0.04, 3), accentMat);
    trim.position.set(0, 1.48, 0);
    const cross = new THREE.Mesh(createRoundedBoxGeo(0.98, 0.14, 0.24, 0.04, 3), accentMat);
    cross.position.set(0, 1.48, 0.55);
    for (const sx of [-1.2, 1.2]) {
      const ski = new THREE.Mesh(createRoundedBoxGeo(0.3, 0.1, 3.65, 0.04, 3), accentMat);
      ski.position.set(sx, 0.22, 0.1);
      roof.add(ski);
    }
    roof.add(coffin, trim, cross);
  }

  bodyGroup.add(roof);

  // Гладкий высокополигональный водитель в шлеме + развевающийся шарф
  const driver = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.36, 10, 20), darkMat);
  torso.position.set(0, 1.48, -0.2);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.35, 26, 20), mainMat);
  helmet.position.set(0, 1.98, -0.2);
  const visor = new THREE.Mesh(createRoundedBoxGeo(0.52, 0.19, 0.24, 0.06, 3), new THREE.MeshStandardMaterial({ color: 0x38e8ff, roughness: 0.15, metalness: 0.4 }));
  visor.position.set(0, 2.0, 0.06);
  const scarf = new THREE.Mesh(createRoundedBoxGeo(0.2, 0.1, 0.95, 0.03, 3), new THREE.MeshBasicMaterial({ color: 0xffd15c }));
  scarf.position.set(0, 1.72, -0.78);
  driver.add(torso, helmet, visor, scarf);
  bodyGroup.add(driver);

  return { roof, scarf };
}

// Кэш гладких high-poly геометрий окружения (чтобы было красиво И 60 fps!)
let cachedPineTier1: THREE.LatheGeometry | null = null;
let cachedPineTier2: THREE.LatheGeometry | null = null;
let cachedPineTier3: THREE.LatheGeometry | null = null;

function makeSmoothConeLathe(radius: number, height: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(radius * 0.92, 0),
    new THREE.Vector2(radius, height * 0.08),
    new THREE.Vector2(radius * 0.72, height * 0.45),
    new THREE.Vector2(radius * 0.32, height * 0.82),
    new THREE.Vector2(radius * 0.08, height * 0.97),
    new THREE.Vector2(0.01, height),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

export function buildPineTree(): THREE.Group {
  if (!cachedPineTier1) {
    cachedPineTier1 = makeSmoothConeLathe(4.1, 5.2);
    cachedPineTier2 = makeSmoothConeLathe(3.1, 4.8);
    cachedPineTier3 = makeSmoothConeLathe(2.0, 3.6);
  }
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xa46c3d, roughness: 0.75 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x2cc256, roughness: 0.58 });
  const leafLight = new THREE.MeshStandardMaterial({ color: 0x4ae06a, roughness: 0.55 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.78, 3.0, 18), trunkMat);
  trunk.position.y = 1.5;
  const c1 = new THREE.Mesh(cachedPineTier1, leafDark);
  c1.position.y = 2.2;
  const c2 = new THREE.Mesh(cachedPineTier2!, leafLight);
  c2.position.y = 5.4;
  const c3 = new THREE.Mesh(cachedPineTier3!, leafLight);
  c3.position.y = 8.4;
  g.add(trunk, c1, c2, c3);
  return g;
}

// Пышное мультяшное лиственное дерево (как в Mario Kart 8!)
export function buildLeafyTree(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xa4693b, roughness: 0.78 });
  const leafA = new THREE.MeshStandardMaterial({ color: 0x4ad954, roughness: 0.55 });
  const leafB = new THREE.MeshStandardMaterial({ color: 0x72eb62, roughness: 0.52 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 4.2, 16), trunkMat);
  trunk.position.y = 2.1;
  g.add(trunk);

  for (const [x, y, z, r, bright] of [
    [0, 5.4, 0, 2.9, false],
    [-1.7, 4.6, 0.9, 2.1, true],
    [1.8, 4.8, -0.7, 2.2, false],
    [0.2, 6.7, 0.6, 2.0, true],
    [-0.9, 5.2, -1.4, 1.9, false],
  ] as const) {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), bright ? leafB : leafA);
    crown.position.set(x, y, z);
    g.add(crown);
  }
  return g;
}

// Яркий воздушный шар (монгольфьер), парящий в небе!
export function buildHotAirBalloon(primaryHex: number, stripeHex: number): THREE.Group {
  const g = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.45 });
  const matB = new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.45 });
  const basketMat = new THREE.MeshStandardMaterial({ color: 0xa86f3e, roughness: 0.8 });

  const env = new THREE.Mesh(new THREE.SphereGeometry(4.4, 24, 18), matA);
  env.scale.set(1, 1.18, 1);
  env.position.y = 6.2;
  const band = new THREE.Mesh(new THREE.TorusGeometry(4.32, 0.68, 12, 24), matB);
  band.rotation.x = Math.PI / 2;
  band.position.y = 6.2;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.0, 1.4, 16), matB);
  neck.position.y = 1.4;
  const basket = new THREE.Mesh(createRoundedBoxGeo(1.7, 1.3, 1.7, 0.12, 3), basketMat);
  basket.position.y = -1.2;
  g.add(env, band, neck, basket);
  return g;
}

// Зрительская трибуна с навесом и разноцветными зрителями (как в Mario Kart 8!)
export function buildGrandstand(): THREE.Group {
  const g = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({ color: 0xdce4f0, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe84838, roughness: 0.45 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x454d60, metalness: 0.5, roughness: 0.4 });
  const crowdColors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xffffff];

  for (let row = 0; row < 3; row++) {
    const step = new THREE.Mesh(createRoundedBoxGeo(22, 1.2, 2.4, 0.1, 3), concrete);
    step.position.set(0, 0.6 + row * 1.15, row * 2.2);
    g.add(step);

    // Весёлая разноцветная толпа зрителей
    for (let x = -9; x <= 9; x += 2.2) {
      const mat = new THREE.MeshStandardMaterial({
        color: crowdColors[Math.abs(Math.round(x * 3 + row * 7)) % crowdColors.length],
        roughness: 0.6,
      });
      const fan = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.65, 6, 10), mat);
      fan.position.set(x + (row % 2) * 0.5, 1.85 + row * 1.15, row * 2.2);
      g.add(fan);
    }
  }

  // Стойки и яркий навес сверху
  for (const x of [-10, 0, 10]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 8.2, 10), poleMat);
    pole.position.set(x, 4.1, 5.2);
    g.add(pole);
  }
  const roof = new THREE.Mesh(createRoundedBoxGeo(23.5, 0.6, 8.5, 0.12, 3), roofMat);
  roof.position.set(0, 8.3, 2.2);
  roof.rotation.x = 0.14;
  g.add(roof);
  enableShadows(g, true, true);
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

// Высокополигональный парящий остров со скруглённой травяной шапкой, объёмной скалой и гладким маяком
export function buildFloatingIsland(withLighthouse: boolean, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const rockLight = new THREE.MeshStandardMaterial({ color: 0xb8a39b, roughness: 0.82, flatShading: true });
  const rockMid = new THREE.MeshStandardMaterial({ color: 0x9c8886, roughness: 0.85, flatShading: true });
  const grassTop = new THREE.MeshStandardMaterial({ color: 0x7ce657, roughness: 0.52 });
  const grassEdge = new THREE.MeshStandardMaterial({ color: 0x52c844, roughness: 0.58 });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x3ed45c, roughness: 0.55 });

  // Многослойная объёмная скала (детализированные грани + мягкая форма)
  const rockMain = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 5.4, 11.5, 16), rockLight);
  rockMain.position.y = -6.8;
  const rockTip = new THREE.Mesh(new THREE.ConeGeometry(5.8, 6.8, 12), rockMid);
  rockTip.rotation.x = Math.PI;
  rockTip.position.set(0.5, -15.2, -0.4);
  const rockSideA = new THREE.Mesh(new THREE.IcosahedronGeometry(6.4, 1), rockMid);
  rockSideA.scale.set(1.1, 1.32, 0.92);
  rockSideA.position.set(-5.8, -5.8, 3.2);
  const rockSideB = new THREE.Mesh(new THREE.IcosahedronGeometry(5.6, 1), rockLight);
  rockSideB.scale.set(1.02, 1.25, 1.0);
  rockSideB.position.set(6.0, -5.2, -2.8);

  // Гладкая скруглённая двухслойная шапка травы (28 сегментов + тороидальная фаска!)
  const grassBase = new THREE.Mesh(new THREE.CylinderGeometry(13.6, 12.6, 1.8, 28), grassEdge);
  grassBase.position.y = -0.25;
  const grassCap = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.8, 1.35, 28), grassTop);
  grassCap.position.y = 1.15;
  const grassRim = new THREE.Mesh(new THREE.TorusGeometry(13.1, 0.72, 12, 28), grassTop);
  grassRim.rotation.x = Math.PI / 2;
  grassRim.position.y = 1.2;
  g.add(rockMain, rockTip, rockSideA, rockSideB, grassBase, grassCap, grassRim);

  // Гладкие деревья (микс елей и пышных лиственных деревьев!) и кусты
  const t1 = buildPineTree();
  t1.position.set(-5.6, 1.8, -2.5);
  t1.scale.setScalar(0.95);
  const t2 = buildLeafyTree();
  t2.position.set(5.8, 1.6, 2.0);
  t2.scale.setScalar(0.88);
  const bush1 = new THREE.Mesh(new THREE.SphereGeometry(2.1, 18, 14), bushMat);
  bush1.scale.set(1.22, 0.85, 1.12);
  bush1.position.set(2.8, 2.5, -5.2);
  const bush2 = new THREE.Mesh(new THREE.SphereGeometry(1.65, 18, 14), bushMat);
  bush2.position.set(-3.2, 2.4, 4.6);
  g.add(t1, t2, bush1, bush2);

  // Небольшой светящийся водопад, спадающий с края острова в облака!
  if (!withLighthouse) {
    const waterMat = new THREE.MeshBasicMaterial({
      color: 0x66e8ff,
      transparent: true,
      opacity: 0.72,
    });
    const fall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 18, 0.45), waterMat);
    fall.position.set(0, -7.8, 12.8);
    g.add(fall);
  }

  // Гладкий 28-сегментный красно-белый маяк с полусферическим куполом
  if (withLighthouse) {
    const lh = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: 0xf04848, roughness: 0.42 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfafcff, roughness: 0.42 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffd166,
      emissiveIntensity: 0.65,
      roughness: 0.18,
    });

    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.75, 3.6, 28), whiteMat);
    s1.position.y = 1.8;
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 3.4, 28), redMat);
    s2.position.y = 5.3;
    const s3 = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.8, 3.0, 28), whiteMat);
    s3.position.y = 8.5;
    const balcony = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.28, 12, 28), redMat);
    balcony.rotation.x = Math.PI / 2;
    balcony.position.y = 10.1;
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.28, 1.75, 28), glassMat);
    lamp.position.y = 11.1;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      redMat,
    );
    dome.position.y = 11.95;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.2, 16), redMat);
    spire.position.y = 13.85;
    lh.add(s1, s2, s3, balcony, lamp, dome, spire);
    lh.position.set(0.4, 1.8, -0.8);
    g.add(lh);
  }

  enableShadows(g, true, true);
  g.scale.setScalar(scale);
  return g;
}

let cachedFencePostGeo: THREE.BufferGeometry | null = null;

export function buildWoodenFenceSegment(length: number): THREE.Group {
  if (!cachedFencePostGeo) {
    cachedFencePostGeo = createRoundedBoxGeo(0.48, 1.92, 0.48, 0.08, 3);
  }
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xc4864d, roughness: 0.68 });
  const railGeo = createRoundedBoxGeo(0.28, 0.36, length, 0.06, 3);

  const p1 = new THREE.Mesh(cachedFencePostGeo, woodMat);
  p1.position.set(0, 0.96, -length * 0.42);
  const p2 = new THREE.Mesh(cachedFencePostGeo, woodMat);
  p2.position.set(0, 0.96, length * 0.42);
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
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, roughness: 0.65, flatShading: true });

  const main = new THREE.Mesh(new THREE.ConeGeometry(48, 92, 12), rockMat);
  main.position.set(0, 46, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(19, 36, 12), snowMat);
  cap.position.set(0, 74.5, 0);
  g.add(main, cap);
  return g;
}

export function buildCloud(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe6f5ff,
    emissiveIntensity: 0.4,
    roughness: 0.92,
  });
  for (const [x, y, z, r] of [
    [0, 0, 0, 6.4],
    [-5.6, -1.0, 0.8, 4.8],
    [5.6, -0.8, -0.8, 5.0],
    [1.8, 2.5, 0, 4.3],
    [-2.5, 1.9, -0.5, 4.0],
  ] as const) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat);
    p.scale.set(1.18, 0.84, 0.96);
    p.position.set(x, y, z);
    g.add(p);
  }
  return g;
}

export type DetailedVehicleParts = Record<PartSlot, THREE.Object3D>;
