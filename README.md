# Закулисье

Браузерный кооператив (1–3 игрока) в стиле «театр теней» на Three.js + TypeScript + WebSocket.

## Запуск
```bash
npm install
npm run dev
# Откройте http://localhost:5173 (кооператив по ссылке ?room=ABCD)
```

## Архитектура
- `/shared` — чистая игровая логика без DOM и Three.js (`config.ts`, `engine.ts`, `bots.ts`, `acts/act1.json`).
- `/client` — процедурная 3D-диорама Three.js, Web Audio синтез, HUD трёх ролей, лобби и экран итогов.
- `/server` — авторитетный WebSocket-сервер (20 Гц), комнаты по 4-буквенному коду.
