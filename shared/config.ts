// Все баланс-константы, метки сцены и справочники игры «Закулисье»

export const GAME_CONFIG = {
  // Сетевой и игровой тик (20 Гц)
  TICK_RATE: 20,
  TICK_DT: 1 / 20,

  // Вера зала
  FAITH_MIN: 0,
  FAITH_MAX: 100,
  FAITH_START: 60,
  FAITH_DRIFT_TARGET: 50,
  FAITH_DRIFT_RATE: 0.18, // плавный дрейф к 50 в секунду
  FAITH_LEAVE_THRESHOLD: 20, // ниже 20 зрители начинают уходить

  // Награды и штрафы за cue
  CUE_SUCCESS_MIN: 3,
  CUE_SUCCESS_MAX: 6,
  CUE_FAIL_MIN: 5,
  CUE_FAIL_MAX: 10,
  CUE_SKIP_PENALTY: 4,

  // Комедийная ошибка против трагедийной
  COMEDY_BLUNDER_BONUS: 5,
  TRAGEDY_BLUNDER_PENALTY: 7,

  // Помреж
  SCRIPT_LOOKAHEAD_SEC: 30, // лента сценария на 30 секунд вперёд
  SCENE_GO_GRACE_SEC: 4, // сколько актёры ждут без штрафа перед началом сцены
  SCENE_GO_LATE_PENALTY_PER_SEC: 1.5, // падение веры зала в секунду при задержке «ПОШЁЛ»
  PROMPTER_COOLDOWN_SEC: 20, // кулдаун «Суфлёра»

  // Осветитель
  STAGE_X_MIN: -5.2,
  STAGE_X_MAX: 5.2,
  STAGE_Z_MIN: -2.6,
  STAGE_Z_MAX: 2.4,
  SPOT_SPEED: 6.5, // скорость перемещения пятна клавишами
  SPOT_RADIUS_MIN: 0.9,
  SPOT_RADIUS_MAX: 3.2,
  SPOT_RADIUS_DEFAULT: 1.7,
  SPOT_HIT_PADDING: 0.45, // небольшой допуск попадания на актёра

  // Реквизитор
  PROP_DELIVERY_SEC: 1.0, // задержка подачи предмета через дверь
  PROP_CUE_WINDOW_SEC: 6.0, // окно на подачу (5 с + запас на доставку 1 с)
  PROP_SPARE_HOLD_SEC: 3.0, // зажатие кнопки ящика для запасного реквизита

  // Хаос
  ACTOR_FORGOT_PENALTY_PER_SEC: 0.8, // падение веры пока актёр молчит
  ACTOR_MOVE_SPEED: 2.3, // скорость ходьбы актёров между метками

  // Звёзды в финале (пороги веры зала)
  STAR_THRESHOLDS: [20, 40, 60, 78, 90] as const,

  // Поведение ботов (человеческие задержки и шанс ошибки)
  BOT_STAGE_MANAGER_DELAY_MIN: 0.8,
  BOT_STAGE_MANAGER_DELAY_MAX: 2.2,
  BOT_LIGHTING_REACTION_SEC: 0.75,
  BOT_LIGHTING_SPEED_MULT: 0.78,
  BOT_PROPS_DELAY_MIN: 1.1,
  BOT_PROPS_DELAY_MAX: 2.6,
  BOT_MISTAKE_CHANCE: 0.08,
} as const;

export const STAGE_MARKS = {
  center: { x: 0, z: 0.2, label: 'Центр' },
  left: { x: -3.0, z: 0.4, label: 'Слева' },
  right: { x: 3.0, z: 0.4, label: 'Справа' },
  upstage_left: { x: -2.2, z: -1.5, label: 'Глубь слева' },
  upstage_right: { x: 2.2, z: -1.5, label: 'Глубь справа' },
  downstage: { x: 0, z: 1.7, label: 'Авансцена' },
  door_left: { x: -4.4, z: -0.4, label: 'Левая дверь' },
  door_right: { x: 4.4, z: -0.4, label: 'Правая дверь' },
} as const;

export type StageMarkId = keyof typeof STAGE_MARKS;

export const ROLE_INFO = {
  stage_manager: {
    id: 'stage_manager',
    name: 'Помреж',
    short: 'Сценарий и команды',
    description: 'Видит сценарий на 30 с вперёд, запускает сцены, суфлирует и командует по рации.',
  },
  lighting: {
    id: 'lighting',
    name: 'Осветитель',
    short: 'Свет и фильтры',
    description: 'Управляет прожектором, размером пятна и цветными фильтрами.',
  },
  props: {
    id: 'props',
    name: 'Реквизитор',
    short: 'Предметы и двери',
    description: 'Подаёт нужный реквизит в левую или правую дверь и ищет пропажи.',
  },
} as const;

export const LIGHT_COLORS = {
  warm: { id: 'warm', name: 'Тёплый', key: '1', hex: '#ffcf7d', threeHex: 0xffcf7d },
  cold: { id: 'cold', name: 'Холодный', key: '2', hex: '#88ccff', threeHex: 0x88ccff },
  red: { id: 'red', name: 'Красный', key: '3', hex: '#ff5252', threeHex: 0xff5252 },
} as const;

export const PROP_ITEMS = {
  dagger: { id: 'dagger', name: 'Кинжал', icon: '🗡️' },
  bouquet: { id: 'bouquet', name: 'Букет', icon: '💐' },
  skull: { id: 'skull', name: 'Череп', icon: '💀' },
  letter: { id: 'letter', name: 'Письмо', icon: '✉️' },
  chalice: { id: 'chalice', name: 'Чаша', icon: '🏆' },
  crown: { id: 'crown', name: 'Корона', icon: '👑' },
} as const;

export const DOORS = {
  left: { id: 'left', name: 'Левая дверь' },
  right: { id: 'right', name: 'Правая дверь' },
} as const;
