import { DOORS, GAME_CONFIG, LIGHT_COLORS, PROP_ITEMS } from './config.js';
import type { GameEngine } from './engine.js';
import { SeededRng } from './rng.js';
import type { GameSnapshot, PropId, RoleId } from './types.js';

const ALL_PROPS: PropId[] = ['dagger', 'bouquet', 'skull', 'letter', 'chalice', 'crown'];

// ИИ-боты для свободных ролей: действуют с человеческой задержкой и редкими ошибками
export class BotController {
  private rng: SeededRng;
  private botRoles = new Set<RoleId>();

  // Состояние бота-помрежа
  private smGoDelay = 0;
  private smPrompterDelay = 0;
  private announcedCues = new Set<string>();

  // Состояние бота-осветителя
  private lightReactTimer = 0;
  private lightCurrentCueId: string | null = null;

  // Состояние бота-реквизитора
  private propCueTimers = new Map<string, number>();
  private propHandledCues = new Set<string>();
  private botHoldingSpare: PropId | null = null;

  constructor(seed = Date.now() + 77) {
    this.rng = new SeededRng(seed);
  }

  public setBotRoles(roles: RoleId[]): void {
    this.botRoles = new Set(roles);
  }

  public tick(engine: GameEngine, dt: number): void {
    if (engine.isFinished() || this.botRoles.size === 0) return;
    const snap = engine.getSnapshot();

    if (this.botRoles.has('stage_manager')) {
      this.tickStageManager(engine, snap, dt);
    }
    if (this.botRoles.has('lighting')) {
      this.tickLighting(engine, snap, dt);
    }
    if (this.botRoles.has('props')) {
      this.tickProps(engine, snap, dt);
    }
  }

  private tickStageManager(engine: GameEngine, snap: GameSnapshot, dt: number): void {
    // 1. Запуск сцены «ПОШЁЛ» с человеческой паузой
    if (snap.phase === 'waiting_go') {
      if (this.smGoDelay <= 0) {
        this.smGoDelay = this.rng.range(
          GAME_CONFIG.BOT_STAGE_MANAGER_DELAY_MIN,
          GAME_CONFIG.BOT_STAGE_MANAGER_DELAY_MAX,
        );
      }
      this.smGoDelay -= dt;
      if (this.smGoDelay <= 0) {
        this.smGoDelay = 0;
        engine.applyAction('stage_manager', 'Бот-Помреж', { type: 'SM_GO' });
      }
      return;
    }

    // 2. Суфлёр при ACTOR_FORGOT
    const hasForgot = snap.activeChaos.some((c) => c.type === 'ACTOR_FORGOT');
    if (hasForgot && snap.prompterCooldown <= 0) {
      if (this.smPrompterDelay <= 0) {
        this.smPrompterDelay = this.rng.range(1.4, 3.0);
      }
      this.smPrompterDelay -= dt;
      if (this.smPrompterDelay <= 0) {
        this.smPrompterDelay = 0;
        engine.applyAction('stage_manager', 'Бот-Помреж', { type: 'SM_PROMPTER' });
      }
    } else {
      this.smPrompterDelay = 0;
    }

    // 3. Предупреждения по рации за 4-6 секунд до cue
    for (const item of snap.upcomingScript) {
      if (item.kind !== 'cue') continue;
      if (item.inSeconds <= 5 && !this.announcedCues.has(item.id)) {
        this.announcedCues.add(item.id);
        engine.applyAction('stage_manager', 'Бот-Помреж', {
          type: 'RADIO_MSG',
          text: `Готовность! ${item.text}`,
          urgent: true,
        });
      }
    }

    // Точное объявление активных cue
    for (const cue of snap.activeCues) {
      if (cue.status !== 'active') continue;
      const key = `active_${cue.id}`;
      if (this.announcedCues.has(key)) continue;
      this.announcedCues.add(key);

      if (cue.type === 'LIGHT' && cue.targetActor && cue.color) {
        const actorName = snap.actors[cue.targetActor].name;
        const colorName = LIGHT_COLORS[cue.color].name;
        engine.applyAction('stage_manager', 'Бот-Помреж', {
          type: 'RADIO_MSG',
          text: `Свет (${colorName}) на ${actorName}!`,
          urgent: true,
        });
      } else if (cue.type === 'PROP' && cue.prop && cue.door) {
        const propName = PROP_ITEMS[cue.prop].name;
        const doorName = DOORS[cue.door].name;
        engine.applyAction('stage_manager', 'Бот-Помреж', {
          type: 'RADIO_MSG',
          text: `Реквизит: ${propName} в ${doorName.toLowerCase()}!`,
          urgent: true,
        });
      }
    }
  }

  private tickLighting(engine: GameEngine, snap: GameSnapshot, dt: number): void {
    const lightCue = snap.activeCues.find((c) => c.status === 'active' && c.type === 'LIGHT');
    if (!lightCue || !lightCue.targetActor || !lightCue.color) {
      this.lightCurrentCueId = null;
      return;
    }

    if (this.lightCurrentCueId !== lightCue.id) {
      this.lightCurrentCueId = lightCue.id;
      this.lightReactTimer = GAME_CONFIG.BOT_LIGHTING_REACTION_SEC + this.rng.range(0, 0.7);
    }

    if (this.lightReactTimer > 0) {
      this.lightReactTimer -= dt;
      return;
    }

    // Выбираем нужный фильтр
    if (snap.spotlight.color !== lightCue.color) {
      engine.applyAction('lighting', 'Бот-Осветитель', {
        type: 'SPOT_COLOR',
        color: lightCue.color,
      });
    }

    // Плавно ведём прожектор к актёру
    const target = snap.actors[lightCue.targetActor];
    const dx = target.x - snap.spotlight.x;
    const dz = target.z - snap.spotlight.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.12) {
      const speed = GAME_CONFIG.SPOT_SPEED * GAME_CONFIG.BOT_LIGHTING_SPEED_MULT;
      const step = Math.min(dist, speed * dt);
      engine.applyAction('lighting', 'Бот-Осветитель', {
        type: 'SPOT_MOVE',
        x: snap.spotlight.x + (dx / dist) * step,
        z: snap.spotlight.z + (dz / dist) * step,
      });
    }
  }

  private tickProps(engine: GameEngine, snap: GameSnapshot, dt: number): void {
    // 1. Если какой-то реквизит пропал — зажимаем ящик
    if (snap.lostProps.length > 0) {
      const lost = snap.lostProps[0];
      if (this.botHoldingSpare !== lost) {
        this.botHoldingSpare = lost;
        engine.applyAction('props', 'Бот-Реквизитор', {
          type: 'PROP_SPARE_HOLD',
          prop: lost,
          holding: true,
        });
      }
      return;
    } else if (this.botHoldingSpare) {
      this.botHoldingSpare = null;
      engine.applyAction('props', 'Бот-Реквизитор', {
        type: 'PROP_SPARE_HOLD',
        prop: null,
        holding: false,
      });
    }

    // 2. Подача активного PROP cue
    const propCue = snap.activeCues.find((c) => c.status === 'active' && c.type === 'PROP');
    if (!propCue || !propCue.prop || !propCue.door) return;
    if (this.propHandledCues.has(propCue.id)) return;

    if (!this.propCueTimers.has(propCue.id)) {
      this.propCueTimers.set(
        propCue.id,
        this.rng.range(GAME_CONFIG.BOT_PROPS_DELAY_MIN, GAME_CONFIG.BOT_PROPS_DELAY_MAX),
      );
    }

    const left = (this.propCueTimers.get(propCue.id) ?? 0) - dt;
    this.propCueTimers.set(propCue.id, left);

    if (left <= 0) {
      this.propHandledCues.add(propCue.id);
      let chosenProp = propCue.prop;
      // Редкая человеческая ошибка бота
      if (this.rng.next() < GAME_CONFIG.BOT_MISTAKE_CHANCE) {
        const others = ALL_PROPS.filter((p) => p !== propCue.prop && !snap.lostProps.includes(p));
        if (others.length > 0) {
          chosenProp = this.rng.pick(others);
        }
      }
      engine.applyAction('props', 'Бот-Реквизитор', {
        type: 'PROP_DELIVER',
        prop: chosenProp,
        door: propCue.door,
      });
    }
  }
}
