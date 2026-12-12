import { describe, expect, it } from 'vitest';
import { DownhillBotAI } from '../shared/bots.js';
import { computeBuildStats, createEmptyBuild } from '../shared/buildStats.js';
import { GAME_CONFIG } from '../shared/config.js';
import { DownhillEngine } from '../shared/engine.js';
import { ALL_TRACKS } from '../shared/tracks/index.js';

describe('Scrap Downhill — /shared simulation', () => {
  it('computes vehicle build budget, weight tradeoff, and stats', () => {
    const bare = createEmptyBuild('cart');
    const bareStats = computeBuildStats(bare);
    expect(bareStats.cost).toBe(0);

    const heavy = {
      ...bare,
      front: 'ram_plow' as const,
      top: 'steel_cage' as const,
      sideL: 'armor_plate' as const,
      sideR: 'armor_plate' as const,
    };
    const heavyStats = computeBuildStats(heavy);
    expect(heavyStats.cost).toBe(7);
    expect(heavyStats.overBudget).toBe(false);
    expect(heavyStats.ramPower).toBeGreaterThan(bareStats.ramPower);
    expect(heavyStats.hpMult).toBeGreaterThan(bareStats.hpMult);
    expect(heavyStats.accelMult).toBeLessThan(bareStats.accelMult);
  });
  it('loads all 5 tracks with valid data', () => {
    expect(ALL_TRACKS.length).toBe(5);
    for (const t of ALL_TRACKS) {
      expect(t.length).toBeGreaterThan(800);
      expect(t.halfWidth).toBeGreaterThan(10);
      expect(t.crates.length).toBeGreaterThanOrEqual(6);
      expect(t.ramps.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('transitions countdown -> racing and accelerates downhill', () => {
    const setups = DownhillEngine.createSoloSetups('Тест', 'bathtub', 'duel', 1, 123);
    const engine = new DownhillEngine(setups, 'duel', 123);
    expect(engine.getSnapshot().phase).toBe('countdown');

    // Проматываем 3.2 секунды отсчёта
    for (let i = 0; i < 65; i++) {
      engine.tick(GAME_CONFIG.TICK_DT);
    }
    expect(engine.getSnapshot().phase).toBe('racing');

    // Жмём газ 2 секунды
    for (let i = 0; i < 40; i++) {
      engine.setInput('player1', { throttle: 1, steer: 0, useGadget: false, jump: false, drift: false });
      engine.tick(GAME_CONFIG.TICK_DT);
    }
    const p1 = engine.getSnapshot().racers.find((r) => r.id === 'player1')!;
    expect(p1.z).toBeGreaterThan(30);
    expect(p1.vz).toBeGreaterThan(20);
  });

  it('charges drift-turbo and fires dash on command', () => {
    const setups = DownhillEngine.createSoloSetups('Дрифтер', 'cart', 'duel', 1, 202);
    const engine = new DownhillEngine(setups, 'duel', 202);
    for (let i = 0; i < 65; i++) engine.tick(GAME_CONFIG.TICK_DT);

    // Разгоняемся и держим дрифт с поворотом 1.2 секунды
    for (let i = 0; i < 25; i++) {
      engine.setInput('player1', { throttle: 1, steer: 0, useGadget: false, jump: false, drift: false });
      engine.tick(GAME_CONFIG.TICK_DT);
    }
    for (let i = 0; i < 22; i++) {
      engine.setInput('player1', { throttle: 1, steer: 1, useGadget: false, jump: false, drift: true });
      engine.tick(GAME_CONFIG.TICK_DT);
    }
    let p1 = engine.getSnapshot().racers.find((r) => r.id === 'player1')!;
    expect(p1.driftCharge).toBeGreaterThanOrEqual(0.7);

    // Отпускаем дрифт -> срабатывает мини-турбо, плюс жмём таран-рывок (dash)
    engine.setInput('player1', { throttle: 1, steer: 0, useGadget: false, jump: false, drift: false, dash: true });
    engine.tick(GAME_CONFIG.TICK_DT);
    p1 = engine.getSnapshot().racers.find((r) => r.id === 'player1')!;
    expect(p1.boostTimer).toBeGreaterThan(0.5);
    expect(p1.dashCooldown).toBeGreaterThan(2.5);
  });

  it('completes a full 5-round tournament with draft upgrades in teams2v2', () => {
    const setups = [
      { id: 'b1', name: 'Бот1', vehicle: 'bathtub' as const, isBot: true, team: 0 as const },
      { id: 'b2', name: 'Бот2', vehicle: 'sofa' as const, isBot: true, team: 1 as const },
      { id: 'b3', name: 'Бот3', vehicle: 'cart' as const, isBot: true, team: 0 as const },
      { id: 'b4', name: 'Бот4', vehicle: 'coffin' as const, isBot: true, team: 1 as const },
    ];
    const engine = new DownhillEngine(setups, 'teams2v2', 777);
    const bots = new DownhillBotAI(777);

    let sawDraft = false;
    for (let i = 0; i < 12000 && !engine.isFinished(); i++) {
      bots.tick(engine, GAME_CONFIG.TICK_DT);
      engine.tick(GAME_CONFIG.TICK_DT);
      if (engine.getSnapshot().phase === 'draft') sawDraft = true;
    }

    const snap = engine.getSnapshot();
    expect(sawDraft).toBe(true);
    expect(snap.phase).toBe('tournament_end');
    expect(snap.teamScores[0] + snap.teamScores[1]).toBeGreaterThan(0);
    for (const r of snap.racers) {
      expect(r.upgrades.length).toBe(GAME_CONFIG.TOTAL_ROUNDS - 1);
      expect(r.hp).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(r.x)).toBe(true);
      expect(Number.isFinite(r.y)).toBe(true);
      expect(Number.isFinite(r.z)).toBe(true);
    }
  });

  it('completes a 1v1 duel 5-round tournament cleanly', () => {
    const setups = DownhillEngine.createSoloSetups('Дуэлянт', 'cart', 'duel', 1, 555);
    expect(setups.length).toBe(2);
    setups[0].isBot = true;
    const engine = new DownhillEngine(setups, 'duel', 555);
    const bots = new DownhillBotAI(556);

    for (let i = 0; i < 12000 && !engine.isFinished(); i++) {
      bots.tick(engine, GAME_CONFIG.TICK_DT);
      engine.tick(GAME_CONFIG.TICK_DT);
    }

    const snap = engine.getSnapshot();
    expect(snap.phase).toBe('tournament_end');
    expect(snap.racers[0].score + snap.racers[1].score).toBeGreaterThanOrEqual(70);
  });

  it('stress-tests 30 seeds of full 5-round bot tournaments without hangs or NaN', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const setups = [
        { id: 'b1', name: 'A', vehicle: 'bathtub' as const, isBot: true },
        { id: 'b2', name: 'B', vehicle: 'sofa' as const, isBot: true },
        { id: 'b3', name: 'C', vehicle: 'cart' as const, isBot: true },
        { id: 'b4', name: 'D', vehicle: 'coffin' as const, isBot: true },
      ];
      const engine = new DownhillEngine(setups, 'ffa', seed * 101);
      const bots = new DownhillBotAI(seed * 313);

      for (let i = 0; i < 12000 && !engine.isFinished(); i++) {
        bots.tick(engine, GAME_CONFIG.TICK_DT);
        engine.tick(GAME_CONFIG.TICK_DT);
      }

      const snap = engine.getSnapshot();
      expect(snap.phase).toBe('tournament_end');
      for (const r of snap.racers) {
        expect(Number.isNaN(r.x)).toBe(false);
        expect(Number.isNaN(r.y)).toBe(false);
        expect(Number.isNaN(r.z)).toBe(false);
        expect(r.score).toBeGreaterThan(0);
      }
    }
  });
});
