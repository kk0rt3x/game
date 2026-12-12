// Все баланс-константы, самоделки, гаджеты и рогалик-апгрейды «Смертельного спуска»

export const GAME_CONFIG = {
  TICK_RATE: 20, // сетевой тик сервера (20 Гц)
  SIM_SUBSTEPS: 2, // подшаги физики для точности столкновений
  TICK_DT: 1 / 20,

  // Турнир
  TOTAL_ROUNDS: 5,
  COUNTDOWN_SEC: 3.0,
  ROUND_TIME_LIMIT_SEC: 115, // лимит раунда после старта
  FINISH_GRACE_SEC: 14, // сколько секунд даётся остальным после 1-го финишера
  DRAFT_TIME_SEC: 14, // время выбора апгрейда между раундами
  ROUND_END_PAUSE_SEC: 3.5,

  // Физика спуска
  GRAVITY: 32,
  BASE_MAX_SPEED: 48, // м/с (~172 км/ч аркадно)
  BASE_ACCEL: 25,
  BRAKE_DECEL: 34,
  SLOPE_GRAVITY_BOOST: 14,
  STEER_SPEED: 29,
  DRIFT_GRIP: 0.92,
  ICE_GRIP: 0.985,
  NORMAL_GRIP: 0.84,
  AIR_STEER_MULT: 0.45,
  BOOST_PAD_SPEED: 62,
  BOOST_PAD_DURATION: 1.4,
  NITRO_SPEED: 66,
  NITRO_DURATION: 2.4,
  JUMP_VELOCITY: 12.5,

  // Столкновения и разрушение
  VEHICLE_RADIUS: 1.55,
  MAX_HP: 100,
  RAM_MIN_REL_SPEED: 6,
  RAM_KNOCKBACK: 16,
  RESPAWN_DELAY_SEC: 1.4,
  FALL_Y_OFFSET: -14, // падение ниже трассы -> респаун

  // Боевые гаджеты
  CRATE_PICKUP_RADIUS: 2.5,
  CRATE_RESPAWN_SEC: 5.0,
  ROCKET_SPEED: 88,
  ROCKET_LIFE_SEC: 3.5,
  ROCKET_BLAST_RADIUS: 6.5,
  ROCKET_DAMAGE: 42,
  MINE_TRIGGER_RADIUS: 3.4,
  MINE_BLAST_RADIUS: 6.0,
  MINE_DAMAGE: 45,
  SHOCKWAVE_RADIUS: 11.5,
  SHOCKWAVE_FORCE: 28,
  SHOCKWAVE_DAMAGE: 24,
  HARPOON_RANGE: 55,
  HARPOON_PULL_BOOST: 26,
  LASER_WARN_SEC: 1.25,
  LASER_BLAST_RADIUS: 7.5,
  LASER_DAMAGE: 55,

  // Очки за место в раунде (1..8)
  PLACE_POINTS: [10, 7, 5, 4, 3, 2, 1, 1] as const,
} as const;

export const VEHICLES = {
  bathtub: {
    id: 'bathtub',
    name: 'Ванна-Турбо',
    tag: 'БАЛАНС',
    desc: 'Сбалансированная классика на чугунной тяге',
    colorHex: '#f2f5fa',
    accentHex: '#2b8ae2',
    speedMult: 1.0,
    accelMult: 1.08,
    steerMult: 1.04,
    weight: 1.0,
    hpMult: 1.0,
  },
  sofa: {
    id: 'sofa',
    name: 'Диван-Таран',
    tag: 'ТАРАН',
    desc: 'Тяжёлый и прочный — выбивает соперников с трассы',
    colorHex: '#b83b4d',
    accentHex: '#d9a441',
    speedMult: 0.96,
    accelMult: 0.94,
    steerMult: 0.92,
    weight: 1.38,
    hpMult: 1.28,
  },
  cart: {
    id: 'cart',
    name: 'Тележка-Пушка',
    tag: 'МАНЁВР',
    desc: 'Лёгкая, резкий дрифт и высокие прыжки',
    colorHex: '#cfd8e3',
    accentHex: '#e84828',
    speedMult: 1.02,
    accelMult: 1.12,
    steerMult: 1.2,
    weight: 0.82,
    hpMult: 0.88,
  },
  coffin: {
    id: 'coffin',
    name: 'Гроб на лыжах',
    tag: 'СКОРОСТЬ',
    desc: 'Максимальная скорость на спуске, широкий занос',
    colorHex: '#593729',
    accentHex: '#e0b34c',
    speedMult: 1.09,
    accelMult: 0.98,
    steerMult: 0.96,
    weight: 1.12,
    hpMult: 1.05,
  },
} as const;

export const GADGETS = {
  rocket: {
    id: 'rocket',
    name: 'Ракета',
    code: 'RKT',
    desc: 'Летит вперёд с наведением и взрывает соперника',
  },
  mine: {
    id: 'mine',
    name: 'Мина',
    code: 'MNE',
    desc: 'Сбрасывается назад и подрывает догоняющего',
  },
  shockwave: {
    id: 'shockwave',
    name: 'Ударная волна',
    code: 'EMP',
    desc: 'Отбрасывает всех рядом и сбивает ракеты',
  },
  harpoon: {
    id: 'harpoon',
    name: 'Гарпун',
    code: 'HRP',
    desc: 'Цепляет лидера впереди: тянет тебя вперёд, его тормозит',
  },
  nitro: {
    id: 'nitro',
    name: 'Мега-Нитро',
    code: 'NOS',
    desc: 'Мощное ускорение и неуязвимый таран на 2.4 с',
  },
  laser: {
    id: 'laser',
    name: 'Орбитальный лазер',
    code: 'LSR',
    desc: 'Удар лучом сверху прямо по лидеру гонки',
  },
} as const;

export const UPGRADES = {
  ram_plow: {
    id: 'ram_plow',
    name: 'Таран-ковш',
    code: 'КОВШ',
    desc: '+65% сила тарана — сбивай врагов с дороги',
    rare: false,
  },
  glider_wings: {
    id: 'glider_wings',
    name: 'Крылья-глайдер',
    code: 'КРЫЛЬЯ',
    desc: 'Ниже гравитация и +25% скорость в полёте с трамплинов',
    rare: false,
  },
  turbo_jet: {
    id: 'turbo_jet',
    name: 'Реактивная турбина',
    code: 'ТУРБО',
    desc: '+14% макс. скорость и +25% ускорение',
    rare: true,
  },
  steel_cage: {
    id: 'steel_cage',
    name: 'Каркас брони',
    code: 'БРОНЯ',
    desc: '+45% прочности — детали отлетают реже',
    rare: false,
  },
  spring_wheels: {
    id: 'spring_wheels',
    name: 'Пружинные колёса',
    code: 'ПРУЖИНЫ',
    desc: '+30% высота прыжков и личный прыжок на Space',
    rare: false,
  },
  magnet_crate: {
    id: 'magnet_crate',
    name: 'Магнит ящиков',
    code: 'МАГНИТ',
    desc: 'Ящики с гаджетами притягиваются с дистанции 2.5x',
    rare: false,
  },
  spike_bumpers: {
    id: 'spike_bumpers',
    name: 'Шипы по бортам',
    code: 'ШИПЫ',
    desc: 'Любое столкновение наносит врагу +25 урона',
    rare: true,
  },
  double_boost: {
    id: 'double_boost',
    name: 'Двойной бак нитро',
    code: 'НИТРО+',
    desc: '+45% длительность бустов и авто-рывок каждые 9 с',
    rare: true,
  },
} as const;

export const BOT_NAMES = [
  'Турбо-Дед',
  'Макс Дрифт',
  'Лёха Ковш',
  'Нитро-Бабка',
  'Капитан Хлам',
  'Шумахер-2000',
  'Болт и Гайка',
] as const;
