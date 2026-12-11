import {
  DOORS,
  GAME_CONFIG,
  LIGHT_COLORS,
  PROP_ITEMS,
  STAGE_MARKS,
  type StageMarkId,
} from './config.js';
import { SeededRng } from './rng.js';
import type {
  ActDef,
  ActiveChaosState,
  ActiveCueState,
  ActorId,
  ActorState,
  AudienceEvent,
  AudienceReactionType,
  DoorId,
  GameSnapshot,
  GameSummary,
  MomentLogEntry,
  PlayerAction,
  PropDelivery,
  PropId,
  RadioMessage,
  RoleId,
  RoleStats,
  SpotlightState,
  UpcomingScriptItem,
} from './types.js';

interface ScheduledChaos {
  id: string;
  sceneIndex: number;
  triggerTime: number;
  type: 'ACTOR_FORGOT' | 'PROP_LOST' | 'ACTOR_IMPROV';
  actor?: ActorId;
  prop?: PropId;
  improvMark?: StageMarkId;
  triggered: boolean;
}

export class GameEngine {
  private act: ActDef;
  private rng: SeededRng;

  private phase: GameSnapshot['phase'] = 'waiting_go';
  private actTime = 0;
  private totalActDuration = 0;
  private sceneIndex = 0;
  private sceneTime = 0;
  private waitingGoTimer = 0;
  private lastCoughTimer = 0;

  private faith: number = GAME_CONFIG.FAITH_START;
  private actors!: Record<ActorId, ActorState>;
  private spotlight: SpotlightState = {
    x: 0,
    z: 0.2,
    radius: GAME_CONFIG.SPOT_RADIUS_DEFAULT,
    color: 'warm',
    onTarget: false,
  };

  private triggeredBeats = new Set<string>();
  private triggeredCues = new Set<string>();
  private activeCues: ActiveCueState[] = [];
  private scheduledChaos: ScheduledChaos[] = [];
  private activeChaos: ActiveChaosState[] = [];

  private lostProps = new Set<PropId>();
  private spareSearchProp: PropId | null = null;
  private spareSearchHolding = false;
  private spareSearchProgress = 0;
  private deliveries: PropDelivery[] = [];
  private doorAnim: Record<DoorId, number> = { left: 0, right: 0 };

  private prompterCooldown = 0;
  private improvClearTimer: Record<ActorId, number> = { actorA: 0, actorB: 0 };

  private radio: RadioMessage[] = [];
  private nextRadioId = 1;
  private recentEvents: AudienceEvent[] = [];
  private nextEventId = 1;
  private moments: MomentLogEntry[] = [];

  private roleCounters: Record<RoleId, { completed: number; failed: number }> = {
    stage_manager: { completed: 0, failed: 0 },
    lighting: { completed: 0, failed: 0 },
    props: { completed: 0, failed: 0 },
  };

  private summary: GameSummary | null = null;

  constructor(act: ActDef, seed = Date.now()) {
    this.act = act;
    this.rng = new SeededRng(seed);
    this.totalActDuration = act.scenes.reduce((sum, s) => sum + s.duration, 0);
    this.initActors();
    this.initChaosSchedule();
    this.pushRadio('Система', 'system', `Спектакль «${act.title}». Помреж, жми «ПОШЁЛ»!`, true);
  }

  private initActors(): void {
    const map = {} as Record<ActorId, ActorState>;
    for (const def of this.act.actors) {
      const mark = STAGE_MARKS[def.startMark];
      map[def.id] = {
        id: def.id,
        name: def.name,
        costumeHex: def.costumeHex,
        x: mark.x,
        z: mark.z,
        targetX: mark.x,
        targetZ: mark.z,
        targetMark: def.startMark,
        line: null,
        lineTimer: 0,
        heldProp: null,
        heldPropFunny: false,
        heldPropTimer: 0,
        forgotText: false,
        improvActive: false,
      };
    }
    this.actors = map;
  }

  private initChaosSchedule(): void {
    this.scheduledChaos = [];
    this.act.scenes.forEach((scene, sceneIndex) => {
      for (const ch of scene.chaos) {
        const jitter = ch.jitter ? this.rng.range(-ch.jitter, ch.jitter) : 0;
        const triggerTime = Math.max(4, Math.min(scene.duration - 6, ch.time + jitter));
        this.scheduledChaos.push({
          id: ch.id,
          sceneIndex,
          triggerTime,
          type: ch.type,
          actor: ch.actor,
          prop: ch.prop,
          improvMark: ch.improvMark,
          triggered: false,
        });
      }
    });
  }

  public getAct(): ActDef {
    return this.act;
  }

  public isFinished(): boolean {
    return this.phase === 'finished';
  }

  // Применить действие от игрока или бота
  public applyAction(role: RoleId, senderName: string, action: PlayerAction): void {
    if (this.phase === 'finished') return;

    switch (action.type) {
      case 'SPOT_MOVE': {
        if (role !== 'lighting') return;
        this.spotlight.x = clamp(action.x, GAME_CONFIG.STAGE_X_MIN, GAME_CONFIG.STAGE_X_MAX);
        this.spotlight.z = clamp(action.z, GAME_CONFIG.STAGE_Z_MIN, GAME_CONFIG.STAGE_Z_MAX);
        break;
      }
      case 'SPOT_RADIUS': {
        if (role !== 'lighting') return;
        this.spotlight.radius = clamp(
          action.radius,
          GAME_CONFIG.SPOT_RADIUS_MIN,
          GAME_CONFIG.SPOT_RADIUS_MAX,
        );
        break;
      }
      case 'SPOT_COLOR': {
        if (role !== 'lighting') return;
        this.spotlight.color = action.color;
        break;
      }
      case 'PROP_DELIVER': {
        if (role !== 'props') return;
        if (this.lostProps.has(action.prop)) {
          this.pushRadio('Система', 'system', `${PROP_ITEMS[action.prop].name} пропал! Достань запасной из ящика.`);
          return;
        }
        // Не дублируем одинаковую доставку в полёте
        if (this.deliveries.some((d) => d.prop === action.prop && d.door === action.door)) {
          return;
        }
        this.deliveries.push({
          prop: action.prop,
          door: action.door,
          remainingSec: GAME_CONFIG.PROP_DELIVERY_SEC,
          totalSec: GAME_CONFIG.PROP_DELIVERY_SEC,
        });
        this.doorAnim[action.door] = 1.0;
        this.emitEvent('door', 0.65);
        break;
      }
      case 'PROP_SPARE_HOLD': {
        if (role !== 'props') return;
        if (!action.holding || !action.prop || !this.lostProps.has(action.prop)) {
          this.spareSearchHolding = false;
          this.spareSearchProp = null;
          this.spareSearchProgress = 0;
        } else {
          if (this.spareSearchProp !== action.prop) {
            this.spareSearchProp = action.prop;
            this.spareSearchProgress = 0;
          }
          this.spareSearchHolding = true;
        }
        break;
      }
      case 'SM_GO': {
        if (role !== 'stage_manager') return;
        if (this.phase === 'waiting_go') {
          this.startCurrentScene();
        }
        break;
      }
      case 'SM_PROMPTER': {
        if (role !== 'stage_manager') return;
        if (this.prompterCooldown > 0) return;
        const forgotIdx = this.activeChaos.findIndex((c) => c.type === 'ACTOR_FORGOT');
        if (forgotIdx >= 0) {
          const ch = this.activeChaos[forgotIdx];
          this.activeChaos.splice(forgotIdx, 1);
          if (ch.actor && this.actors[ch.actor]) {
            this.actors[ch.actor].forgotText = false;
            this.actors[ch.actor].line = 'Ах, да! Продолжаем!';
            this.actors[ch.actor].lineTimer = 2.5;
          }
          this.prompterCooldown = GAME_CONFIG.PROMPTER_COOLDOWN_SEC;
          this.roleCounters.stage_manager.completed++;
          this.adjustFaith(2, 'Суфлёр спас паузу на сцене!', 'stage_manager');
          this.emitEvent('applause', 0.35);
          this.pushRadio(senderName, 'stage_manager', 'Подсказал реплику — играем дальше!');
        }
        break;
      }
      case 'SM_SKIP_CUE': {
        if (role !== 'stage_manager') return;
        const active = this.activeCues.find((c) => c.status === 'active');
        if (active) {
          active.status = 'skipped';
          this.roleCounters.stage_manager.failed++;
          this.adjustFaith(
            -GAME_CONFIG.CUE_SKIP_PENALTY,
            `Пропущен cue: ${active.label}`,
            'stage_manager',
          );
          this.emitEvent('cough', 0.5);
          this.pushRadio(senderName, 'stage_manager', `Пропускаем: ${active.label}`);
        }
        break;
      }
      case 'RADIO_MSG': {
        const clean = action.text.trim().slice(0, 120);
        if (!clean) return;
        this.pushRadio(senderName, role, clean, action.urgent);
        this.emitEvent('radio', 0.4);
        break;
      }
    }
  }

  private startCurrentScene(): void {
    const scene = this.act.scenes[this.sceneIndex];
    const wasLate = this.waitingGoTimer > GAME_CONFIG.SCENE_GO_GRACE_SEC;
    this.phase = 'playing';
    this.sceneTime = 0;
    this.waitingGoTimer = 0;
    this.triggeredBeats.clear();
    this.triggeredCues.clear();
    this.activeCues = [];

    if (!wasLate) {
      this.roleCounters.stage_manager.completed++;
    } else {
      this.roleCounters.stage_manager.failed++;
    }

    this.emitEvent('gong', 0.9, scene.title);
    this.pushRadio(
      'Система',
      'system',
      `Началась ${scene.title} (${scene.tone === 'comedy' ? 'Комедия' : 'Трагедия'})`,
    );
  }

  // Основной тик симуляции
  public tick(dt: number): void {
    if (this.phase === 'finished') return;

    // Очищаем старые звуковые события (держим ~0.6 с чтобы клиент/сеть точно поймали)
    const now = this.actTime;
    this.recentEvents = this.recentEvents.filter((e) => now - e.time < 0.6);

    // Анимация дверей
    this.doorAnim.left = Math.max(0, this.doorAnim.left - dt * 1.4);
    this.doorAnim.right = Math.max(0, this.doorAnim.right - dt * 1.4);

    // Кулдаун суфлёра
    if (this.prompterCooldown > 0) {
      this.prompterCooldown = Math.max(0, this.prompterCooldown - dt);
    }

    // Движение актёров и таймеры реплик/реквизита
    this.updateActors(dt);

    // Поиск запасного реквизита в ящике (зажатие 3 с)
    this.updateSpareSearch(dt);

    // Доставка реквизита через двери
    this.updateDeliveries(dt);

    if (this.phase === 'waiting_go') {
      this.actTime += dt;
      this.waitingGoTimer += dt;
      if (this.waitingGoTimer > GAME_CONFIG.SCENE_GO_GRACE_SEC) {
        this.faith = clamp(
          this.faith - GAME_CONFIG.SCENE_GO_LATE_PENALTY_PER_SEC * dt,
          GAME_CONFIG.FAITH_MIN,
          GAME_CONFIG.FAITH_MAX,
        );
        this.lastCoughTimer += dt;
        if (this.lastCoughTimer >= 3.2) {
          this.lastCoughTimer = 0;
          this.emitEvent('cough', 0.65);
          this.actors.actorA.line = '...кхм, помреж, мы начинаем?';
          this.actors.actorA.lineTimer = 2.4;
        }
      }
      this.checkFailure();
      return;
    }

    // Фаза playing
    this.actTime += dt;
    const scene = this.act.scenes[this.sceneIndex];

    // Плавный дрейф веры зала к 50
    const driftDir = Math.sign(GAME_CONFIG.FAITH_DRIFT_TARGET - this.faith);
    if (Math.abs(GAME_CONFIG.FAITH_DRIFT_TARGET - this.faith) > 0.05) {
      this.faith += driftDir * GAME_CONFIG.FAITH_DRIFT_RATE * dt;
    }

    // Проверяем активный хаос ACTOR_FORGOT — он ставит таймлайн сцены на паузу
    const hasForgot = this.activeChaos.some((c) => c.type === 'ACTOR_FORGOT');
    if (hasForgot) {
      this.faith = clamp(
        this.faith - GAME_CONFIG.ACTOR_FORGOT_PENALTY_PER_SEC * dt,
        GAME_CONFIG.FAITH_MIN,
        GAME_CONFIG.FAITH_MAX,
      );
      this.lastCoughTimer += dt;
      if (this.lastCoughTimer >= 3.5) {
        this.lastCoughTimer = 0;
        this.emitEvent('cough', 0.6);
      }
    } else {
      this.sceneTime += dt;
      this.processBeats(scene);
      this.processCues(scene, dt);
      this.processChaosSchedule();
    }

    // Проверяем провал по вере зала
    if (this.checkFailure()) return;

    // Проверяем завершение сцены
    const hasActiveCues = this.activeCues.some((c) => c.status === 'active');
    if (this.sceneTime >= scene.duration && (!hasActiveCues || this.sceneTime >= scene.duration + 3)) {
      // Закрываем оставшиеся cue если были
      for (const cue of this.activeCues) {
        if (cue.status === 'active') {
          this.failCue(cue);
        }
      }
      this.activeCues = [];

      if (this.sceneIndex + 1 < this.act.scenes.length) {
        this.sceneIndex++;
        this.sceneTime = 0;
        this.phase = 'waiting_go';
        this.waitingGoTimer = 0;
        this.emitEvent('applause', 0.7, 'Конец сцены');
        this.pushRadio(
          'Система',
          'system',
          `Сцена завершена! Помреж, жми «ПОШЁЛ» для «${this.act.scenes[this.sceneIndex].title}».`,
          true,
        );
      } else {
        this.finishGame(true);
      }
    }
  }

  private updateActors(dt: number): void {
    for (const id of ['actorA', 'actorB'] as ActorId[]) {
      const a = this.actors[id];
      if (!a.forgotText) {
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.04) {
          const step = Math.min(dist, GAME_CONFIG.ACTOR_MOVE_SPEED * dt);
          a.x += (dx / dist) * step;
          a.z += (dz / dist) * step;
        }
      }

      if (a.lineTimer > 0) {
        a.lineTimer -= dt;
        if (a.lineTimer <= 0 && !a.forgotText) {
          a.line = null;
        }
      }

      if (a.heldPropTimer > 0) {
        a.heldPropTimer -= dt;
        if (a.heldPropTimer <= 0) {
          a.heldProp = null;
          a.heldPropFunny = false;
        }
      }

      if (this.improvClearTimer[id] > 0) {
        this.improvClearTimer[id] -= dt;
        if (this.improvClearTimer[id] <= 0) {
          a.improvActive = false;
          this.activeChaos = this.activeChaos.filter(
            (c) => !(c.type === 'ACTOR_IMPROV' && c.actor === id),
          );
        }
      }
    }
  }

  private updateSpareSearch(dt: number): void {
    if (!this.spareSearchHolding || !this.spareSearchProp) return;
    if (!this.lostProps.has(this.spareSearchProp)) {
      this.spareSearchHolding = false;
      this.spareSearchProp = null;
      this.spareSearchProgress = 0;
      return;
    }
    this.spareSearchProgress += dt / GAME_CONFIG.PROP_SPARE_HOLD_SEC;
    if (this.spareSearchProgress >= 1) {
      const recovered = this.spareSearchProp;
      this.lostProps.delete(recovered);
      this.activeChaos = this.activeChaos.filter(
        (c) => !(c.type === 'PROP_LOST' && c.prop === recovered),
      );
      this.spareSearchHolding = false;
      this.spareSearchProp = null;
      this.spareSearchProgress = 0;
      this.emitEvent('knock', 0.7);
      this.pushRadio(
        'Система',
        'system',
        `Запасной реквизит найден: ${PROP_ITEMS[recovered].name} снова на стеллаже!`,
      );
    }
  }

  private updateDeliveries(dt: number): void {
    const arrived: PropDelivery[] = [];
    this.deliveries = this.deliveries.filter((d) => {
      d.remainingSec -= dt;
      if (d.remainingSec <= 0) {
        arrived.push(d);
        return false;
      }
      return true;
    });

    for (const del of arrived) {
      this.resolvePropDelivery(del);
    }
  }

  private resolvePropDelivery(del: PropDelivery): void {
    const scene = this.act.scenes[this.sceneIndex];
    const propCue = this.activeCues.find((c) => c.status === 'active' && c.type === 'PROP');
    const propName = PROP_ITEMS[del.prop].name;
    const doorName = DOORS[del.door].name;

    if (propCue && propCue.prop === del.prop && propCue.door === del.door) {
      // Идеальная подача!
      propCue.status = 'done';
      this.roleCounters.props.completed++;
      const recipient = propCue.recipient ?? 'actorA';
      this.actors[recipient].heldProp = del.prop;
      this.actors[recipient].heldPropFunny = false;
      this.actors[recipient].heldPropTimer = 8;
      this.adjustFaith(propCue.reward, `Точно подан реквизит: ${propName} (${doorName})`, 'props');
      this.emitEvent('applause', 0.65);
      return;
    }

    // Неверный предмет, неверная дверь или подача не вовремя -> смешной эффект!
    const recipient = propCue?.recipient ?? (del.door === 'left' ? 'actorA' : 'actorB');
    const actor = this.actors[recipient];
    actor.heldProp = del.prop;
    actor.heldPropFunny = true;
    actor.heldPropTimer = 7;

    const expectedName = propCue?.prop ? PROP_ITEMS[propCue.prop].name : null;
    if (expectedName) {
      actor.line = `Э-э... это ${propName.toLowerCase()} вместо ${expectedName.toLowerCase()}?!`;
    } else {
      actor.line = `Откуда здесь ${propName.toLowerCase()}?!`;
    }
    actor.lineTimer = 4;

    if (scene.tone === 'comedy') {
      // В комедии нелепый реквизит вызывает восторг и хохот зала!
      if (propCue) {
        propCue.status = 'done';
      }
      this.roleCounters.props.completed++;
      this.adjustFaith(
        GAME_CONFIG.COMEDY_BLUNDER_BONUS,
        `Комедийный хит! ${actor.name} вышел с «${propName}» — зал в восторге!`,
        'props',
      );
      this.emitEvent('laugh', 0.95);
      this.emitEvent('applause', 0.7);
    } else {
      // В трагедии это провал
      if (propCue) {
        propCue.status = 'failed';
      }
      this.roleCounters.props.failed++;
      this.adjustFaith(
        -GAME_CONFIG.TRAGEDY_BLUNDER_PENALTY,
        `Конфуз в трагедии: ${actor.name} получил «${propName}» в ${doorName.toLowerCase()}`,
        'props',
      );
      this.emitEvent('gasp', 0.85);
    }
  }

  private processBeats(scene: ActDef['scenes'][number]): void {
    for (const beat of scene.beats) {
      if (this.triggeredBeats.has(beat.id)) continue;
      if (this.sceneTime >= beat.time) {
        this.triggeredBeats.add(beat.id);
        const actor = this.actors[beat.actor];
        if (!actor) continue;
        if (beat.mark && !actor.improvActive) {
          const pos = STAGE_MARKS[beat.mark];
          actor.targetX = pos.x;
          actor.targetZ = pos.z;
          actor.targetMark = beat.mark;
        }
        if (beat.line) {
          actor.line = beat.line;
          actor.lineTimer = beat.lineDuration ?? 4.5;
        }
      }
    }
  }

  private processCues(scene: ActDef['scenes'][number], dt: number): void {
    // Активируем наступившие cue
    for (const cue of scene.cues) {
      if (this.triggeredCues.has(cue.id)) continue;
      if (this.sceneTime >= cue.time) {
        this.triggeredCues.add(cue.id);
        const windowSec =
          cue.type === 'PROP'
            ? GAME_CONFIG.PROP_CUE_WINDOW_SEC
            : (cue.window ?? 10);
        this.activeCues.push({
          id: cue.id,
          type: cue.type,
          label: cue.label,
          sceneIndex: this.sceneIndex,
          startTime: this.sceneTime,
          deadline: this.sceneTime + windowSec,
          targetActor: cue.targetActor,
          color: cue.color,
          requiredHoldSec: cue.duration ?? 4,
          heldSec: 0,
          prop: cue.prop,
          door: cue.door,
          recipient: cue.recipient,
          reward: cue.reward ?? 5,
          penalty: cue.penalty ?? 7,
          status: 'active',
        });
      }
    }

    // Обновляем активные cue
    this.spotlight.onTarget = false;
    for (const cue of this.activeCues) {
      if (cue.status !== 'active') continue;

      if (cue.type === 'LIGHT' && cue.targetActor && cue.color) {
        const actor = this.actors[cue.targetActor];
        const dist = Math.hypot(actor.x - this.spotlight.x, actor.z - this.spotlight.z);
        const hit =
          dist <= this.spotlight.radius + GAME_CONFIG.SPOT_HIT_PADDING &&
          this.spotlight.color === cue.color;

        if (hit) {
          this.spotlight.onTarget = true;
          cue.heldSec += dt;
          if (cue.heldSec >= (cue.requiredHoldSec ?? 4)) {
            cue.status = 'done';
            this.roleCounters.lighting.completed++;
            this.adjustFaith(cue.reward, `Идеальный свет: ${cue.label}`, 'lighting');
            this.emitEvent('applause', 0.55);
            continue;
          }
        }
      }

      // Проверка дедлайна (для PROP даём небольшой запас, если предмет уже в полёте)
      const deliveryInFlight =
        cue.type === 'PROP' &&
        this.deliveries.some((d) => d.prop === cue.prop && d.door === cue.door);

      if (this.sceneTime >= cue.deadline && !deliveryInFlight) {
        this.failCue(cue);
      }
    }

    // Убираем завершённые cue старше 3 секунд
    this.activeCues = this.activeCues.filter(
      (c) => c.status === 'active' || this.sceneTime - c.deadline < 3,
    );
  }

  private failCue(cue: ActiveCueState): void {
    cue.status = 'failed';
    const role: RoleId = cue.type === 'LIGHT' ? 'lighting' : 'props';
    this.roleCounters[role].failed++;
    this.adjustFaith(-cue.penalty, `Сорван cue: ${cue.label}`, role);
    this.emitEvent('cough', 0.7);
  }

  private processChaosSchedule(): void {
    for (const ch of this.scheduledChaos) {
      if (ch.triggered || ch.sceneIndex !== this.sceneIndex) continue;
      if (this.sceneTime >= ch.triggerTime) {
        ch.triggered = true;
        this.triggerChaos(ch);
      }
    }
  }

  private triggerChaos(ch: ScheduledChaos): void {
    if (ch.type === 'ACTOR_FORGOT' && ch.actor) {
      const actor = this.actors[ch.actor];
      actor.forgotText = true;
      actor.line = 'Э-э... забыл текст! (Помреж, жми «Суфлёр»!)';
      actor.lineTimer = 99;
      this.activeChaos.push({
        id: ch.id,
        type: 'ACTOR_FORGOT',
        actor: ch.actor,
        message: `${actor.name} забыл текст! Нужен «Суфлёр»`,
      });
      this.emitEvent('gasp', 0.65);
      this.pushRadio('Хаос', 'system', `⚠ ${actor.name} забыл реплику! Помреж, суфлируй!`, true);
    } else if (ch.type === 'PROP_LOST' && ch.prop) {
      this.lostProps.add(ch.prop);
      const name = PROP_ITEMS[ch.prop].name;
      this.activeChaos.push({
        id: ch.id,
        type: 'PROP_LOST',
        prop: ch.prop,
        message: `Пропал реквизит: ${name}! Достать из ящика (3 с)`,
      });
      this.emitEvent('knock', 0.75);
      this.pushRadio('Хаос', 'system', `⚠ Пропал «${name}»! Реквизитор, достань запасной из ящика!`, true);
    } else if (ch.type === 'ACTOR_IMPROV' && ch.actor && ch.improvMark) {
      const actor = this.actors[ch.actor];
      const mark = STAGE_MARKS[ch.improvMark];
      actor.improvActive = true;
      actor.targetX = mark.x;
      actor.targetZ = mark.z;
      actor.targetMark = ch.improvMark;
      actor.line = 'Импровизация! Взгляните сюда!';
      actor.lineTimer = 4;
      this.improvClearTimer[ch.actor] = 10;
      this.activeChaos.push({
        id: ch.id,
        type: 'ACTOR_IMPROV',
        actor: ch.actor,
        improvMark: ch.improvMark,
        message: `${actor.name} импровизирует — ушёл в «${mark.label}»!`,
      });
      this.emitEvent('gasp', 0.5);
      this.pushRadio(
        'Хаос',
        'system',
        `⚠ ${actor.name} ушёл не туда («${mark.label}»)! Осветитель, перенацель свет!`,
        true,
      );
    }
  }

  private adjustFaith(delta: number, description: string, role: RoleId | 'general'): void {
    this.faith = clamp(this.faith + delta, GAME_CONFIG.FAITH_MIN, GAME_CONFIG.FAITH_MAX);
    const scene = this.act.scenes[this.sceneIndex];
    this.moments.push({
      time: this.actTime,
      sceneTitle: scene.title,
      delta,
      description,
      role,
    });
  }

  private checkFailure(): boolean {
    if (this.faith <= 0) {
      this.faith = 0;
      this.finishGame(false);
      return true;
    }
    return false;
  }

  private finishGame(victory: boolean): void {
    this.phase = 'finished';
    const finalFaith = Math.round(this.faith);
    let stars = 1;
    if (victory) {
      stars = 1;
      for (let i = 0; i < GAME_CONFIG.STAR_THRESHOLDS.length; i++) {
        if (finalFaith >= GAME_CONFIG.STAR_THRESHOLDS[i]) {
          stars = i + 1;
        }
      }
    }

    let bestMoment: MomentLogEntry | null = null;
    let worstMoment: MomentLogEntry | null = null;
    for (const m of this.moments) {
      if (m.delta > 0 && (!bestMoment || m.delta > bestMoment.delta)) {
        bestMoment = m;
      }
      if (m.delta < 0 && (!worstMoment || m.delta < worstMoment.delta)) {
        worstMoment = m;
      }
    }

    const roleStats = {} as Record<RoleId, RoleStats>;
    for (const r of ['stage_manager', 'lighting', 'props'] as RoleId[]) {
      const c = this.roleCounters[r];
      const total = c.completed + c.failed;
      roleStats[r] = {
        completed: c.completed,
        failed: c.failed,
        accuracy: total > 0 ? Math.round((c.completed / total) * 100) : 100,
      };
    }

    this.summary = {
      victory,
      finalFaith,
      stars,
      bestMoment,
      worstMoment,
      roleStats,
      durationSec: Math.round(this.actTime),
    };

    if (victory) {
      this.emitEvent('applause', 1.0, 'Финал!');
    } else {
      this.emitEvent('cough', 1.0, 'Зал опустел...');
    }
  }

  private pushRadio(sender: string, role: RoleId | 'system', text: string, urgent = false): void {
    this.radio.push({
      id: this.nextRadioId++,
      time: this.actTime,
      sender,
      role,
      text,
      urgent,
    });
    if (this.radio.length > 25) {
      this.radio.shift();
    }
  }

  private emitEvent(type: AudienceReactionType, intensity: number, text?: string): void {
    this.recentEvents.push({
      id: this.nextEventId++,
      time: this.actTime,
      type,
      intensity,
      text,
    });
  }

  // Лента сценария на ближайшие 30 секунд (только для помрежа)
  private buildUpcomingScript(): UpcomingScriptItem[] {
    const scene = this.act.scenes[this.sceneIndex];
    const items: UpcomingScriptItem[] = [];
    const horizon = GAME_CONFIG.SCRIPT_LOOKAHEAD_SEC;

    for (const beat of scene.beats) {
      const delta = beat.time - this.sceneTime;
      if (delta >= -1 && delta <= horizon && beat.line) {
        const actorName = this.actors[beat.actor]?.name ?? beat.actor;
        items.push({
          id: beat.id,
          inSeconds: Math.max(0, Math.round(delta)),
          kind: 'beat',
          text: `${actorName}: «${beat.line}»`,
        });
      }
    }

    for (const cue of scene.cues) {
      const delta = cue.time - this.sceneTime;
      if (delta >= -4 && delta <= horizon) {
        const active = this.activeCues.find((a) => a.id === cue.id);
        if (active && active.status !== 'active') continue;
        const colorLabel = cue.color ? ` [${LIGHT_COLORS[cue.color].name}]` : '';
        items.push({
          id: cue.id,
          inSeconds: Math.max(0, Math.round(delta)),
          kind: 'cue',
          cueType: cue.type,
          text: `${cue.type === 'LIGHT' ? '💡' : '🎭'} ${cue.label}${colorLabel}`,
          urgent: delta <= 4,
        });
      }
    }

    const endDelta = scene.duration - this.sceneTime;
    if (endDelta >= 0 && endDelta <= horizon) {
      items.push({
        id: `${scene.id}_end`,
        inSeconds: Math.round(endDelta),
        kind: 'scene_end',
        text: `Конец «${scene.title}»`,
      });
    }

    items.sort((a, b) => a.inSeconds - b.inSeconds);
    return items.slice(0, 10);
  }

  public getSnapshot(): GameSnapshot {
    const scene = this.act.scenes[this.sceneIndex];
    const audienceCount =
      this.faith >= GAME_CONFIG.FAITH_LEAVE_THRESHOLD
        ? 100
        : Math.max(0, Math.round((this.faith / GAME_CONFIG.FAITH_LEAVE_THRESHOLD) * 100));

    return {
      phase: this.phase,
      actTitle: this.act.title,
      actTime: this.actTime,
      totalActDuration: this.totalActDuration,
      sceneIndex: this.sceneIndex,
      sceneCount: this.act.scenes.length,
      sceneTitle: scene.title,
      sceneTone: scene.tone,
      sceneTime: this.sceneTime,
      sceneDuration: scene.duration,
      waitingGoTimer: this.waitingGoTimer,
      faith: Math.round(this.faith * 10) / 10,
      audienceCount,
      actors: {
        actorA: { ...this.actors.actorA },
        actorB: { ...this.actors.actorB },
      },
      spotlight: { ...this.spotlight },
      activeCues: this.activeCues.map((c) => ({ ...c })),
      activeChaos: this.activeChaos.map((c) => ({ ...c })),
      lostProps: Array.from(this.lostProps),
      spareSearchProp: this.spareSearchProp,
      spareSearchProgress: this.spareSearchProgress,
      deliveries: this.deliveries.map((d) => ({ ...d })),
      prompterCooldown: this.prompterCooldown,
      doorAnim: { ...this.doorAnim },
      radio: this.radio.slice(-12),
      recentEvents: this.recentEvents.slice(),
      upcomingScript: this.buildUpcomingScript(),
      summary: this.summary,
    };
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
