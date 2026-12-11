# Смертельный спуск (Scrap Downhill)

3D боевая рогалик-гонка на самоделках (Three.js + TypeScript + WebSocket).
Несись с 5 безумных трасс, сбивай соперников гаджетами (ракеты, мины, гарпун, ударная волна, орбитальный лазер) и выбирай апгрейды прямо на корпус тачки после каждого раунда!

## Запуск
```bash
npm install
npm run dev
# Открой http://localhost:5173 (или играй в соло-режим на GitHub Pages)
```

## Тесты и сборка
```bash
npm test
npm run build
```

## Архитектура
- `/shared` — чистая симуляция без DOM и Three.js (`config.ts`, `engine.ts`, `bots.ts`, `trackMath.ts`, `tracks/track1..5.json`).
- `/client` — процедурная 3D-графика Three.js, Web Audio синтез звука и музыки, HUD, лобби, рогалик-драфт, экран итогов.
- `/server` — авторитетный WebSocket-сервер (20 Гц), комнаты по коду / `?room=ABCD`, 1v1 / FFA / 2×2, реконнект по токену, валидация пакетов.
