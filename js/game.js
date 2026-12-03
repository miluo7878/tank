/* =========================================================
   坦克大战 · 反弹版
   纯 Canvas 2D 绘制（像素风坦克全部代码画出，无外部素材）
   WASD 移动 / 鼠标瞄准 / 左键开火 / 炮弹反弹
   ========================================================= */
(() => {
  'use strict';

  /* ---------------- 基础常量 ---------------- */
  const TILE = 32;
  const COLS = 30;
  const ROWS = 20;
  const W = COLS * TILE;
  const H = ROWS * TILE;

  const T = { EMPTY: 0, BRICK: 1, STEEL: 2, WATER: 3, TREE: 4 };
  const MAX_BOUNCE = 3;     // 炮弹最多反弹次数
  const TANK_R = 11;

  const BASE = { x: TILE * 14, y: TILE * 18, w: TILE * 2, h: TILE * 2 };
  const PLAYER_SPAWN = { x: TILE * 7 + 16, y: TILE * 18 + 16 };
  const ENEMY_SPAWNS = [
    { x: TILE * 1 + 16, y: 18 },
    { x: TILE * 14 + 16, y: 18 },
    { x: TILE * 28 + 16, y: 18 },
  ];

  const FONT = '"PingFang SC", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif';

  const PLAYER_COLORS = {
    tread: '#3a372f', treadLight: '#837f6d',
    hull: '#e3b62f', hullLight: '#ffd94f', hullDark: '#a97c11',
    turret: '#f3c842', turretLight: '#ffe680',
    barrel: '#7c6a3a', barrelLight: '#b7a878',
  };
  const RIVAL_COLORS = {
    tread: '#2c3a44', treadLight: '#7a95a8',
    hull: '#3f7fb5', hullLight: '#6fb3e0', hullDark: '#2b5c86',
    turret: '#4f93c8', turretLight: '#8fc8ec',
    barrel: '#2f4a5e', barrelLight: '#6f8ba0',
  };

  const ENEMY_KINDS = {
    scout: {
      speed: 96, hp: 1, reload: 1.5, score: 100,
      colors: {
        tread: '#33383a', treadLight: '#8c979a',
        hull: '#b6bec0', hullLight: '#e6edef', hullDark: '#78838a',
        turret: '#c9d2d4', turretLight: '#f2f8f9',
        barrel: '#6f7a7e', barrelLight: '#aeb8bc',
      },
    },
    grunt: {
      speed: 74, hp: 2, reload: 1.15, score: 150,
      colors: {
        tread: '#3d2b25', treadLight: '#9a6a56',
        hull: '#c05a3b', hullLight: '#ee8a68', hullDark: '#8a3320',
        turret: '#d76c4b', turretLight: '#ffa07c',
        barrel: '#7d4433', barrelLight: '#c07a62',
      },
    },
    heavy: {
      speed: 56, hp: 3, reload: 0.95, score: 200,
      colors: {
        tread: '#26301f', treadLight: '#6b7d5c',
        hull: '#527f47', hullLight: '#8fbe80', hullDark: '#2f5230',
        turret: '#67995a', turretLight: '#a8d095',
        barrel: '#405a35', barrelLight: '#7c9a6a',
      },
    },
  };

  /* 难度配置：生命数 / 敌人数 / 敌人速度与射速 / 重型占比 */
  const DIFFICULTY = {
    easy: {
      key: 'easy', name: '简单', desc: '5 条命 · 敌人少而慢',
      lives: 5, baseEnemies: 4, waveStep: 2, maxAlive: 3,
      enemySpeed: 0.85, enemyReload: 1.35, heavy: 0.03, grunt: 0.2,
      playerSpeed: 182,
    },
    normal: {
      key: 'normal', name: '普通', desc: '3 条命 · 原版节奏',
      lives: 3, baseEnemies: 6, waveStep: 3, maxAlive: 4,
      enemySpeed: 1, enemyReload: 1, heavy: 0.1, grunt: 0.24,
      playerSpeed: 168,
    },
    hard: {
      key: 'hard', name: '困难', desc: '2 条命 · 重型成群',
      lives: 2, baseEnemies: 8, waveStep: 4, maxAlive: 6,
      enemySpeed: 1.18, enemyReload: 0.72, heavy: 0.24, grunt: 0.3,
      playerSpeed: 158,
    },
  };
  const DIFF_ORDER = ['easy', 'normal', 'hard'];

  /* 武器配置 */
  const WEAPONS = [
    { key: 'normal', name: '普通炮', short: '普通', cd: 0.45 },
    { key: 'laser', name: '激光炮', short: '激光', cd: 2.0 },
    { key: 'bomb', name: '炸弹', short: '炸弹', cd: 1.5 },
  ];
  const LASER_RANGE = 560;
  const LASER_LIFE = 0.24;
  const BOMB_RADIUS = 58;
  const BOMB_SPEED = 300;

  /* 联机配置 */
  const ROOM_PREFIX = 'tankbounce-v1-';
  const DUEL_TARGET = 3;
  const DUEL_SPAWNS = {
    h: { x: TILE * 7 + 16, y: TILE * 18 + 16 },
    c: { x: TILE * 24 + 16, y: TILE * 1 + 16 },
  };


  /* ---------------- 画布 ---------------- */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let dpr = 1;

  const bgLayer = document.createElement('canvas');
  const staticLayer = document.createElement('canvas');
  let staticDirty = true;

  function fitCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bgLayer.width = Math.round(W * dpr);
    bgLayer.height = Math.round(H * dpr);
    buildBackground();
    staticDirty = true;
  }

  /* ---------------- 输入 ---------------- */
  const keys = Object.create(null);
  const mouse = { x: W / 2, y: H / 2, down: false };

  function updateMouse(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (W / r.width);
    mouse.y = (e.clientY - r.top) * (H / r.height);
  }

  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mousedown', (e) => {
    e.preventDefault();
    updateMouse(e);
    if (game.scene === 'playing') {
      mouse.down = true;
      unlockAudio();
    } else if (game.scene === 'menu') {
      menuClick();
    } else if (game.scene === 'over') {
      if (game.mode === 'duel') backToMenu();
      else startGame();
      mouse.down = false;
    }
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyP', 'KeyR', 'KeyM',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    keys[e.code] = true;
    if (e.repeat) return;
    if (e.code === 'KeyP' && game.scene === 'playing' && game.mode !== 'duel') {
      game.paused = !game.paused;
      if (game.paused) stopEngine();
    }
    if (e.code === 'KeyR' && game.scene === 'over') {
      if (game.mode === 'duel') backToMenu();
      else startGame();
    }
    if (e.code === 'KeyM') toggleMute();
    if (game.scene === 'menu') {
      if (e.code === 'Digit1') setDifficulty('easy');
      else if (e.code === 'Digit2') setDifficulty('normal');
      else if (e.code === 'Digit3') setDifficulty('hard');
      else if (e.code === 'Enter') startGame();
    } else if (game.scene === 'playing' && !game.paused) {
      if (e.code === 'Digit1') selectWeapon(0);
      else if (e.code === 'Digit2') selectWeapon(1);
      else if (e.code === 'Digit3') selectWeapon(2);
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { mouse.down = false; });

  /* ---------------- 音效 ---------------- */
  let actx = null;
  let muted = false;

  function unlockAudio() {
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (err) { actx = null; }
    }
    if (actx && actx.state === 'suspended') actx.resume();
  }

  function tone(freq, dur, type = 'square', vol = 0.05, slide = 0) {
    if (muted) return;
    unlockAudio();
    if (!actx) return;
    const t = actx.currentTime;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + dur);
  }

  function noiseBurst(dur = 0.25, vol = 0.12, cutoff = 1400) {
    if (muted) return;
    unlockAudio();
    if (!actx) return;
    const n = Math.floor(actx.sampleRate * dur);
    const buf = actx.createBuffer(1, n, actx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const k = 1 - i / n;
      data[i] = (Math.random() * 2 - 1) * k * k;
    }
    const src = actx.createBufferSource();
    src.buffer = buf;
    const flt = actx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = cutoff;
    const g = actx.createGain();
    g.gain.value = vol;
    src.connect(flt).connect(g).connect(actx.destination);
    src.start();
  }

  /* ---- 采样音效（用户提供的素材） ---- */
  const SFX_SRC = {
    fire: 'assets/audio/fire-a.mp3',
    fire2: 'assets/audio/fire-b.mp3',
    engine: 'assets/audio/engine.mp3',
    turret: 'assets/audio/turret.mp3',
  };
  const audioPool = Object.create(null);

  function audioEl(name) {
    if (!audioPool[name]) {
      const el = new Audio(SFX_SRC[name]);
      el.preload = 'auto';
      audioPool[name] = el;
    }
    return audioPool[name];
  }

  function playSfx(name, vol = 0.4, rate = 1) {
    if (muted) return;
    try {
      const node = audioEl(name).cloneNode(true);
      node.volume = Math.max(0, Math.min(1, vol));
      node.playbackRate = rate;
      const p = node.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (err) { /* 音频不可用时静默降级 */ }
  }

  function setEngine(on) {
    const el = audioEl('engine');
    if (muted || !on) {
      if (!el.paused) el.pause();
      return;
    }
    if (el.paused) {
      el.loop = true;
      el.volume = 0.28;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  function stopEngine() {
    const el = audioPool.engine;
    if (el && !el.paused) el.pause();
  }

  let turretCd = 0;
  function playTurretSfx() {
    if (turretCd > 0) return;
    turretCd = 0.6;
    playSfx('turret', 0.14, 1);
  }

  function toggleMute() {
    muted = !muted;
    if (muted) stopEngine();
  }

  /* ---------------- 数学工具 ---------------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);

  function angleDiff(a, b) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  function lerpAngle(a, b, t) { return a + angleDiff(a, b) * t; }

  function circleRect(cx, cy, r, rx, ry, rw, rh) {
    const nx = clamp(cx, rx, rx + rw);
    const ny = clamp(cy, ry, ry + rh);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy <= r * r;
  }

  function hash2(c, r) {
    let h = Math.imul(c + 1, 374761393) ^ Math.imul(r + 1, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /* ---------------- 本地存储（最高分 / 难度） ---------------- */
  const LS_KEY = 'tank.bounce.v1';

  function storageGet(k) {
    try { return window.localStorage.getItem(k); } catch (err) { return null; }
  }
  function storageSet(k, v) {
    try { window.localStorage.setItem(k, v); } catch (err) { /* 忽略 */ }
  }
  function bestKey(diff) { return `${LS_KEY}.best.${diff}`; }

  /* ---------------- 地图 ---------------- */
  let grid = [];
  let brickHp = [];

  function buildMap() {
    grid = Array.from({ length: ROWS }, () => new Uint8Array(COLS));

    const set = (c, r, code) => {
      if (c >= 0 && c < COLS && r >= 0 && r < ROWS) grid[r][c] = code;
    };
    const box = (c0, r0, c1, r1, code) => {
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) set(c, r, code);
    };
    const mir = (c0, r0, c1, r1, code) => {
      box(c0, r0, c1, r1, code);
      box(COLS - 1 - c1, r0, COLS - 1 - c0, r1, code);
    };

    // 上方砖墙群
    mir(2, 2, 4, 3, T.BRICK);
    mir(7, 2, 8, 3, T.BRICK);
    mir(11, 2, 12, 2, T.STEEL);

    // 上部纵向墙体
    mir(2, 5, 2, 7, T.BRICK);
    mir(8, 5, 9, 6, T.BRICK);
    mir(12, 5, 13, 5, T.STEEL);

    // 中部树林与砖块
    mir(5, 8, 6, 9, T.TREE);
    mir(9, 8, 10, 8, T.BRICK);

    // 横向墙体
    mir(0, 11, 2, 11, T.STEEL);
    mir(5, 11, 7, 11, T.BRICK);
    mir(11, 11, 13, 11, T.STEEL);

    // 水池
    mir(1, 13, 3, 15, T.WATER);
    mir(10, 13, 12, 14, T.WATER);

    // 下部掩体
    mir(6, 13, 8, 13, T.BRICK);
    mir(6, 15, 8, 15, T.BRICK);
    mir(1, 17, 3, 18, T.TREE);
    mir(5, 17, 6, 17, T.BRICK);

    // 老巢护墙
    box(13, 17, 16, 17, T.BRICK);
    box(13, 18, 13, 19, T.BRICK);
    box(16, 18, 16, 19, T.BRICK);

    brickHp = Array.from({ length: ROWS }, () => new Uint8Array(COLS));
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] === T.BRICK) brickHp[r][c] = 2;
      }
    }
  }

  function tileAt(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return T.EMPTY;
    return grid[r][c];
  }

  function hitsWorld(x, y, r) {
    const c0 = Math.floor((x - r) / TILE);
    const c1 = Math.floor((x + r) / TILE);
    const r0 = Math.floor((y - r) / TILE);
    const r1 = Math.floor((y + r) / TILE);
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        const code = tileAt(cc, rr);
        if (code === T.BRICK || code === T.STEEL || code === T.WATER) {
          if (circleRect(x, y, r, cc * TILE, rr * TILE, TILE, TILE)) return true;
        }
      }
    }
    return false;
  }

  function hitsBase(x, y, r) {
    if (!game.baseActive || game.baseHp <= 0) return false;
    return circleRect(x, y, r, BASE.x, BASE.y, BASE.w, BASE.h);
  }

  /* ---------------- 游戏状态 ---------------- */
  const game = {
    scene: 'menu',
    paused: false,
    mode: 'solo',
    difficulty: 'normal',
    baseActive: true,
    duel: null,
    score: 0,
    lives: 3,
    wave: 1,
    toSpawn: 0,
    maxAlive: 3,
    spawnCd: 0,
    waveCd: 0,
    baseHp: 3,
    baseMax: 3,
    respawn: 0,
    time: 0,
    shake: 0,
    msg: '',
    msgTimer: 0,
    overReason: '',
    overTitle: '',
    notice: '',
    noticeTimer: 0,
  };

  const savedDiff = storageGet(`${LS_KEY}.diff`);
  if (DIFFICULTY[savedDiff]) game.difficulty = savedDiff;

  function setDifficulty(key) {
    if (!DIFFICULTY[key]) return;
    game.difficulty = key;
    storageSet(`${LS_KEY}.diff`, key);
    tone(620, 0.06, 'square', 0.035, 90);
  }

  let player = null;
  let tanks = [];
  let shells = [];
  let particles = [];
  let floaters = [];
  let lasers = [];
  let blasts = [];

  /* ---------------- 联机（WebRTC / PeerJS） ---------------- */
  const net = {
    role: null,
    peer: null,
    conn: null,
    connected: false,
    code: '',
    input: null,
    inputCd: 0,
    stateCd: 0,
    fx: [],
    bricks: new Set(),
  };

  const PEER_OPTIONS = {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' },
      ],
    },
  };

  function noteBrick(c, r) {
    if (net.role === 'host') net.bricks.add(`${c},${r}`);
  }

  function netFx(kind, data) {
    if (net.role !== 'host' || !net.connected) return;
    net.fx.push(Object.assign({ k: kind }, data));
  }

  function sendNet(msg) {
    if (!net.conn || !net.connected) return;
    try { net.conn.send(msg); } catch (err) { /* 忽略发送失败 */ }
  }

  /* ---------------- 联机大厅 ---------------- */
  const lobbyEl = document.getElementById('lobby');
  const codeInput = document.getElementById('room-code');
  const statusEl = document.getElementById('lobby-status');
  const enterBtn = document.getElementById('room-enter');
  const backBtn = document.getElementById('room-back');

  function setLobbyStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function showLobby() {
    if (!lobbyEl) return;
    lobbyEl.hidden = false;
    if (codeInput) {
      codeInput.value = '';
      setTimeout(() => codeInput.focus(), 30);
    }
    setLobbyStatus('输入 4 位数字后点击「进入房间」');
  }

  function hideLobby() {
    if (lobbyEl) lobbyEl.hidden = true;
  }

  function openLobby() {
    game.scene = 'lobby';
    showLobby();
  }

  function errorText(err) {
    const t = err && err.type;
    if (t === 'peer-unavailable') return '房间里没人，换一个号码试试';
    if (t === 'unavailable-id') return '房间号被占用，请重试';
    if (t === 'network' || t === 'server-error') return '联机服务器连接失败，请检查网络后重试';
    if (t === 'browser-incompatible') return '当前浏览器不支持 WebRTC';
    if (t === 'webrtc') return '点对点连接失败，可尝试换网络或手机热点';
    return '连接出错：' + (t || '未知错误');
  }

  function submitRoom() {
    const code = (codeInput && codeInput.value ? codeInput.value : '').replace(/\D/g, '');
    if (code.length !== 4) {
      setLobbyStatus('请输入 4 位数字');
      return;
    }
    if (typeof Peer === 'undefined') {
      setLobbyStatus('联机库未加载，请检查 vendor/peerjs.min.js');
      return;
    }
    game.scene = 'lobby';
    createRoom(code);
  }

  function createRoom(code) {
    closeNet();
    net.code = code;
    setLobbyStatus(`正在进入房间 ${code} …`);

    let peer;
    try {
      peer = new Peer(ROOM_PREFIX + code, PEER_OPTIONS);
    } catch (err) {
      setLobbyStatus('无法创建房间');
      return;
    }
    net.peer = peer;

    peer.on('open', () => {
      net.role = 'host';
      setLobbyStatus(`房间 ${code} 已就绪，等待对手输入同一号码…`);
    });

    peer.on('connection', (conn) => {
      if (net.role !== 'host' || net.conn) {
        try { conn.close(); } catch (err) { /* 忽略 */ }
        return;
      }
      net.conn = conn;
      bindConn(conn);
    });

    peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        // 号码已被占用：说明对手已经开好房间，作为客户端加入
        try { peer.destroy(); } catch (e) { /* 忽略 */ }
        joinRoom(code);
        return;
      }
      if (!net.connected) setLobbyStatus(errorText(err));
    });
  }

  function joinRoom(code) {
    net.role = 'client';
    setLobbyStatus(`房间 ${code} 已存在，正在加入…`);

    const peer = new Peer(PEER_OPTIONS);
    net.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(ROOM_PREFIX + code, { reliable: true });
      net.conn = conn;
      bindConn(conn);
    });

    peer.on('error', (err) => {
      if (!net.connected) setLobbyStatus(errorText(err));
    });
  }

  function bindConn(conn) {
    conn.on('open', () => {
      net.connected = true;
      setLobbyStatus('已连上对手，正在同步战场…');
      if (net.role === 'host') {
        setTimeout(() => { if (net.connected) startDuelHost(); }, 200);
      }
    });
    conn.on('data', onNetData);
    conn.on('close', onNetClose);
    conn.on('error', () => { /* 由 close 统一处理 */ });
  }

  function onNetData(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.ty === 'input' && net.role === 'host') {
      net.input = msg;
    } else if (msg.ty === 'start' && net.role === 'client') {
      hideLobby();
      startDuelClient(msg);
    } else if (msg.ty === 'state' && net.role === 'client' && game.mode === 'duel') {
      applySnapshot(msg);
    }
  }

  function onNetClose() {
    const wasConnected = net.connected;
    net.connected = false;
    net.conn = null;
    if (!wasConnected) return;
    if (game.scene === 'playing' && game.mode === 'duel') {
      backToMenu('对手已离开房间');
    } else if (game.scene === 'lobby') {
      setLobbyStatus('连接断开，请重新输入号码');
    }
  }

  function closeNet() {
    try { if (net.conn) net.conn.close(); } catch (err) { /* 忽略 */ }
    try { if (net.peer) net.peer.destroy(); } catch (err) { /* 忽略 */ }
    net.conn = null;
    net.peer = null;
    net.role = null;
    net.connected = false;
    net.input = null;
    net.inputCd = 0;
    net.stateCd = 0;
    net.fx.length = 0;
    net.bricks.clear();
  }

  if (enterBtn) enterBtn.addEventListener('click', submitRoom);
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      closeNet();
      hideLobby();
      game.scene = 'menu';
    });
  }
  if (codeInput) {
    codeInput.addEventListener('input', () => {
      codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 4);
    });
    codeInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') submitRoom();
      if (e.key === 'Escape') {
        closeNet();
        hideLobby();
        game.scene = 'menu';
      }
    });
  }

  function makePlayer(speed) {
    return {
      isPlayer: true,
      team: 'p',
      kind: 'player',
      x: PLAYER_SPAWN.x,
      y: PLAYER_SPAWN.y,
      r: TANK_R,
      body: -Math.PI / 2,
      aim: -Math.PI / 2,
      speed: speed,
      hp: 1,
      maxHp: 1,
      weapon: 0,
      cds: [0, 0, 0],
      alive: true,
      spawn: 0.9,
      invuln: 2.4,
      hitFlash: 0,
      colors: PLAYER_COLORS,
    };
  }

  function makeDuelTank(team, sp) {
    return {
      isPlayer: true,
      team,
      kind: 'player',
      x: sp.x,
      y: sp.y,
      r: TANK_R,
      body: team === 'h' ? -Math.PI / 2 : Math.PI / 2,
      aim: team === 'h' ? -Math.PI / 2 : Math.PI / 2,
      speed: 168,
      hp: 2,
      maxHp: 2,
      weapon: 0,
      cds: [0, 0, 0],
      alive: true,
      spawn: 1.1,
      invuln: 2.2,
      hitFlash: 0,
      respawnCd: 0,
      colors: team === 'h' ? PLAYER_COLORS : RIVAL_COLORS,
    };
  }

  function startGame() {
    unlockAudio();
    closeNet();
    const d = DIFFICULTY[game.difficulty];
    buildMap();
    staticDirty = true;
    shells = [];
    particles = [];
    floaters = [];
    lasers = [];
    blasts = [];
    game.mode = 'solo';
    game.baseActive = true;
    game.duel = null;
    game.overTitle = '';
    game.scene = 'playing';
    game.paused = false;
    game.score = 0;
    game.lives = d.lives;
    game.baseHp = game.baseMax;
    game.time = 0;
    game.shake = 0;
    game.overReason = '';
    game.waveCd = 0;
    game.respawn = 0;
    player = makePlayer(d.playerSpeed);
    tanks = [player];
    startWave(1);
  }

  function startWave(w) {
    const d = DIFFICULTY[game.difficulty];
    game.wave = w;
    game.toSpawn = d.baseEnemies + (w - 1) * d.waveStep;
    game.maxAlive = Math.min(d.maxAlive + Math.floor((w - 1) / 3), d.maxAlive + 2);
    game.spawnCd = 0.9;
    game.waveCd = 2;
    game.msg = `第 ${w} 波 · 敌军来袭`;
    game.msgTimer = 2.2;
    tone(520, 0.12, 'square', 0.05, 160);
    setTimeout(() => tone(760, 0.16, 'square', 0.05, 120), 130);
  }

  function gameOver(reason) {
    if (game.scene !== 'playing') return;
    game.scene = 'over';
    game.overReason = reason;
    stopEngine();
    const key = bestKey(game.difficulty);
    const best = Number(storageGet(key) || 0);
    if (game.score > best) storageSet(key, String(game.score));
    noiseBurst(0.7, 0.2, 700);
    setTimeout(() => noiseBurst(0.5, 0.14, 500), 220);
  }

  /* ---------------- 坦克移动 ---------------- */
  function blocked(t, x, y) {
    if (x - t.r < 0 || x + t.r > W || y - t.r < 0 || y + t.r > H) return true;
    if (hitsWorld(x, y, t.r)) return true;
    if (hitsBase(x, y, t.r)) return true;
    for (const o of tanks) {
      if (o === t || !o.alive || o.spawn > 0) continue;
      const rr = t.r + o.r;
      const dx = o.x - x;
      const dy = o.y - y;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    return false;
  }

  function moveTank(t, dx, dy) {
    if (dx) {
      const nx = t.x + dx;
      if (!blocked(t, nx, t.y)) t.x = nx;
    }
    if (dy) {
      const ny = t.y + dy;
      if (!blocked(t, t.x, ny)) t.y = ny;
    }
  }

  /* ---------------- 开火与武器 ---------------- */
  function weaponReady(t, idx) {
    return (t.cds[idx] || 0) <= 0;
  }

  function tryFire(t) {
    const idx = t.weapon || 0;
    const w = WEAPONS[idx];
    if (!w || !weaponReady(t, idx)) return false;
    if (w.key === 'laser') fireLaser(t);
    else spawnShell(t, w.key === 'bomb' ? 'bomb' : 'normal');
    t.cds[idx] = w.cd;
    return true;
  }

  function spawnShell(t, type) {
    const speed = type === 'bomb' ? BOMB_SPEED : (t.isPlayer ? 430 : 330);
    const a = t.aim;
    const bx = t.x + Math.cos(a) * 19;
    const by = t.y + Math.sin(a) * 19;
    shells.push({
      type,
      x: bx, y: by,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      owner: t,
      bounces: 0,
      life: type === 'bomb' ? 6 : 5,
      alive: true,
    });
    spawnParticles(bx, by, 3, t.isPlayer ? '#ffe680' : '#ffb68a', 50, 0.18);
    if (type === 'bomb') playSfx('fire2', t.isPlayer ? 0.34 : 0.15, 0.8);
    else if (t.isPlayer) playSfx('fire', 0.5, rand(0.97, 1.03));
    else playSfx('fire2', 0.16, rand(0.88, 1));
  }

  /* 激光：瞬发直线，不反弹，打不穿钢板，射程有限 */
  function fireLaser(t) {
    const a = t.aim;
    const sx = t.x + Math.cos(a) * 19;
    const sy = t.y + Math.sin(a) * 19;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    let ex = sx;
    let ey = sy;
    let hitTank = null;

    for (let d = 4; d <= LASER_RANGE; d += 4) {
      const px = sx + ca * d;
      const py = sy + sa * d;
      ex = px;
      ey = py;
      if (px < 0 || px > W || py < 0 || py > H) break;

      let blocked = false;
      for (const o of tanks) {
        if (!o.alive || o === t || o.team === t.team || o.spawn > 0) continue;
        if ((o.x - px) ** 2 + (o.y - py) ** 2 <= (o.r + 2) ** 2) {
          hitTank = o;
          blocked = true;
          break;
        }
      }
      if (blocked) break;

      const tc = Math.floor(px / TILE);
      const tr = Math.floor(py / TILE);
      const code = tileAt(tc, tr);
      if (code === T.BRICK) {
        damageBrick(tc, tr, 2);
        break;
      }
      if (code === T.STEEL) break;
    }

    lasers.push({ x0: sx, y0: sy, x1: ex, y1: ey, life: LASER_LIFE, max: LASER_LIFE, team: t.team });
    netFx('laser', { x0: sx, y0: sy, x1: ex, y1: ey });
    spawnParticles(ex, ey, 8, '#9fe8ff', 120, 0.3);
    tone(1500, 0.16, 'sawtooth', 0.045, -1150);
    noiseBurst(0.12, 0.05, 4200);
    shakeCamera(0.14);

    if (hitTank) applyDamage(hitTank, t, 1, ex, ey);
  }

  /* 炸弹：直线飞行，碰到掩体或坦克立刻爆炸，范围内伤害 */
  function bombExplode(s) {
    s.alive = false;
    const x = s.x;
    const y = s.y;
    blasts.push({ x, y, life: 0.45, max: 0.45, r: BOMB_RADIUS });
    netFx('blast', { x, y, r: BOMB_RADIUS });
    spawnParticles(x, y, 26, '#ffb15a', 230, 0.65);
    spawnParticles(x, y, 10, '#5b5b50', 110, 0.8);
    noiseBurst(0.5, 0.18, 900);
    shakeCamera(0.5);

    for (const t of tanks) {
      if (!t.alive || t.team === s.owner.team) continue;
      if (Math.hypot(t.x - x, t.y - y) < BOMB_RADIUS + t.r) applyDamage(t, s.owner, 1, x, y);
    }
    destroyBricksInRadius(x, y, BOMB_RADIUS);
  }

  function destroyBricksInRadius(x, y, radius) {
    const c0 = Math.max(0, Math.floor((x - radius) / TILE));
    const c1 = Math.min(COLS - 1, Math.floor((x + radius) / TILE));
    const r0 = Math.max(0, Math.floor((y - radius) / TILE));
    const r1 = Math.min(ROWS - 1, Math.floor((y + radius) / TILE));
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        if (grid[rr][cc] !== T.BRICK) continue;
        if (!circleRect(x, y, radius, cc * TILE, rr * TILE, TILE, TILE)) continue;
        grid[rr][cc] = T.EMPTY;
        brickHp[rr][cc] = 0;
        noteBrick(cc, rr);
        spawnParticles(cc * TILE + 16, rr * TILE + 16, 5, '#d98a5a', 110, 0.4);
      }
    }
    staticDirty = true;
  }

  /* ---------------- 粒子 / 飘字 ---------------- */
  function spawnParticles(x, y, n, color, speed, life = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(speed * 0.3, speed);
      particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: rand(life * 0.6, life),
        max: life,
        size: rand(2, 4.5),
        color,
      });
    }
  }

  function spawnFloater(x, y, text, color) {
    floaters.push({ x, y, text, color, life: 0.9, max: 0.9 });
  }

  function shakeCamera(v) {
    game.shake = Math.max(game.shake, v);
  }

  /* ---------------- 砖块 / 老巢受击 ---------------- */
  function damageBrick(c, r, dmg = 1) {
    if (brickHp[r][c] <= 0) return;
    brickHp[r][c] = Math.max(0, brickHp[r][c] - dmg);
    if (brickHp[r][c] <= 0) {
      grid[r][c] = T.EMPTY;
      noteBrick(c, r);
    }
    staticDirty = true;
    spawnParticles(c * TILE + 16, r * TILE + 16, 6, '#d98a5a', 90, 0.35);
    tone(150, 0.05, 'square', 0.03, -60);
  }

  function hitBase() {
    if (game.baseHp <= 0) return;
    game.baseHp -= 1;
    shakeCamera(0.3);
    spawnParticles(BASE.x + BASE.w / 2, BASE.y + 28, 18, '#ffbf6b', 170, 0.6);
    noiseBurst(0.35, 0.16, 900);
    if (game.baseHp <= 0) gameOver('老巢被摧毁');
  }

  /* ---------------- 炮弹 ---------------- */
  function explodeShell(s) {
    s.alive = false;
    spawnParticles(s.x, s.y, 9, s.owner && s.owner.isPlayer ? '#ffe08a' : '#ffb27a', 120, 0.4);
    noiseBurst(0.16, 0.07, 1800);
  }

  function bounceOffTile(s, c, r) {
    const rx = c * TILE;
    const ry = r * TILE;
    const penX = Math.min(s.x + 3.5 - rx, rx + TILE - (s.x - 3.5));
    const penY = Math.min(s.y + 3.5 - ry, ry + TILE - (s.y - 3.5));
    if (penX < penY) {
      s.x += s.x < rx + TILE / 2 ? -penX : penX;
      s.vx = -s.vx;
    } else {
      s.y += s.y < ry + TILE / 2 ? -penY : penY;
      s.vy = -s.vy;
    }
    s.bounces += 1;
    tone(660, 0.05, 'triangle', 0.025, -180);
    if (s.bounces > MAX_BOUNCE) explodeShell(s);
  }

  function applyDamage(t, owner, dmg, hx, hy) {
    if (!t.alive) return;
    if (t.spawn > 0 || t.invuln > 0) {
      spawnParticles(hx, hy, 8, '#dfe9df', 110, 0.35);
      tone(880, 0.05, 'square', 0.03, -300);
      return;
    }
    t.hp -= dmg;
    t.hitFlash = 0.14;
    spawnParticles(hx, hy, 10, '#ffc46b', 130, 0.4);
    if (t.hp <= 0) killTank(t, owner);
    else { shakeCamera(0.12); tone(200, 0.07, 'square', 0.04, -90); }
  }

  function hitTank(t, s) {
    s.alive = false;
    applyDamage(t, s.owner, 1, s.x, s.y);
  }

  function killTank(t, killer) {
    t.alive = false;
    spawnParticles(t.x, t.y, 22, '#ff9a4a', 210, 0.7);
    spawnParticles(t.x, t.y, 12, '#ffe08a', 150, 0.55);
    noiseBurst(0.42, 0.16, 1100);
    shakeCamera(0.35);
    stopEngine();

    if (game.mode === 'duel') {
      const d = game.duel;
      if (d && killer && killer.team !== t.team) {
        if (killer.team === 'h') d.hostKills += 1;
        else d.clientKills += 1;
      }
      t.respawnCd = 1.5;
      if (d && !d.winner) {
        if (d.hostKills >= DUEL_TARGET) endDuel('h');
        else if (d.clientKills >= DUEL_TARGET) endDuel('c');
      }
      return;
    }

    if (t.isPlayer) {
      game.lives -= 1;
      if (game.lives > 0) {
        game.respawn = 1.4;
      } else {
        gameOver('坦克全部损失');
      }
      return;
    }

    const def = ENEMY_KINDS[t.kind];
    if (killer && killer.isPlayer) {
      game.score += def.score;
      spawnFloater(t.x, t.y - 14, `+${def.score}`, '#ffe066');
    }
  }

  function updateShells(dt) {
    for (const s of shells) {
      if (!s.alive) continue;
      s.life -= dt;
      if (s.life <= 0) { s.alive = false; continue; }

      const speed = Math.hypot(s.vx, s.vy);
      const steps = Math.max(1, Math.ceil((speed * dt) / 4));
      const stepDt = dt / steps;

      if (s.type === 'bomb') { updateBomb(s, dt); continue; }

      for (let i = 0; i < steps && s.alive; i++) {
        s.x += s.vx * stepDt;
        s.y += s.vy * stepDt;

        // 场地边界反弹
        if (s.x < 3.5) { s.x = 3.5; s.vx = Math.abs(s.vx); s.bounces++; }
        else if (s.x > W - 3.5) { s.x = W - 3.5; s.vx = -Math.abs(s.vx); s.bounces++; }
        if (s.y < 3.5) { s.y = 3.5; s.vy = Math.abs(s.vy); s.bounces++; }
        else if (s.y > H - 3.5) { s.y = H - 3.5; s.vy = -Math.abs(s.vy); s.bounces++; }
        if (s.bounces > MAX_BOUNCE) { explodeShell(s); break; }

        // 撞墙
        let hitWall = false;
        const c0 = Math.floor((s.x - 4) / TILE);
        const c1 = Math.floor((s.x + 4) / TILE);
        const r0 = Math.floor((s.y - 4) / TILE);
        const r1 = Math.floor((s.y + 4) / TILE);
        wallScan:
        for (let rr = r0; rr <= r1; rr++) {
          for (let cc = c0; cc <= c1; cc++) {
            const code = tileAt(cc, rr);
            if (code !== T.BRICK && code !== T.STEEL) continue;
            if (!circleRect(s.x, s.y, 4, cc * TILE, rr * TILE, TILE, TILE)) continue;
            if (code === T.BRICK) {
              damageBrick(cc, rr);
              explodeShell(s);
            } else {
              bounceOffTile(s, cc, rr);
            }
            hitWall = true;
            break wallScan;
          }
        }
        if (!s.alive || hitWall) break;

        // 老巢
        if (game.baseActive && game.baseHp > 0 && s.owner && s.owner.team === 'e' &&
          circleRect(s.x, s.y, 4, BASE.x, BASE.y, BASE.w, BASE.h)) {
          hitBase();
          explodeShell(s);
          break;
        }

        // 坦克
        for (const t of tanks) {
          if (!t.alive || t === s.owner) continue;
          if (t.team === s.owner.team) continue;
          const rr = t.r + 4;
          const dx = t.x - s.x;
          const dy = t.y - s.y;
          if (dx * dx + dy * dy <= rr * rr) {
            hitTank(t, s);
            break;
          }
        }
      }
    }
    shells = shells.filter((s) => s.alive);
  }

  /* 炸弹：不反弹，撞到掩体 / 坦克 / 场地边缘立即爆炸 */
  function updateBomb(s, dt) {
    const speed = Math.hypot(s.vx, s.vy) || 1;
    const steps = Math.max(1, Math.ceil((speed * dt) / 3));
    const stepDt = dt / steps;

    for (let i = 0; i < steps && s.alive; i++) {
      s.x += s.vx * stepDt;
      s.y += s.vy * stepDt;

      if (s.x < 4 || s.x > W - 4 || s.y < 4 || s.y > H - 4) { bombExplode(s); break; }

      const code = tileAt(Math.floor(s.x / TILE), Math.floor(s.y / TILE));
      if (code === T.BRICK || code === T.STEEL) { bombExplode(s); break; }

      if (game.baseActive && game.baseHp > 0 &&
        circleRect(s.x, s.y, 3, BASE.x, BASE.y, BASE.w, BASE.h)) {
        bombExplode(s);
        break;
      }

      let hit = null;
      for (const t of tanks) {
        if (!t.alive || t.team === s.owner.team) continue;
        const rr = t.r + 4;
        if ((t.x - s.x) ** 2 + (t.y - s.y) ** 2 <= rr * rr) { hit = t; break; }
      }
      if (hit) { bombExplode(s); break; }
    }
  }

  /* ---------------- 敌人 AI ---------------- */
  const DIRS = [
    { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 },
  ];

  function pickKind() {
    const d = DIFFICULTY[game.difficulty];
    const w = game.wave;
    const r = Math.random();
    const heavyChance = Math.min(d.heavy + w * 0.02, 0.45);
    const gruntChance = Math.min(d.grunt + w * 0.02, 0.4);
    if (r < heavyChance) return 'heavy';
    if (r < heavyChance + gruntChance) return 'grunt';
    return 'scout';
  }

  function spawnPointFree(x, y) {
    if (hitsWorld(x, y, TANK_R)) return false;
    for (const t of tanks) {
      if (!t.alive) continue;
      const rr = t.r + TANK_R + 2;
      const dx = t.x - x;
      const dy = t.y - y;
      if (dx * dx + dy * dy < rr * rr) return false;
    }
    return true;
  }

  function spawnEnemy() {
    const sp = ENEMY_SPAWNS[(Math.random() * ENEMY_SPAWNS.length) | 0];
    if (!spawnPointFree(sp.x, sp.y)) return false;
    const d = DIFFICULTY[game.difficulty];
    const kind = pickKind();
    const def = ENEMY_KINDS[kind];
    tanks.push({
      isPlayer: false,
      team: 'e',
      kind,
      x: sp.x,
      y: sp.y,
      r: TANK_R,
      body: Math.PI / 2,
      aim: Math.PI / 2,
      speed: def.speed * d.enemySpeed,
      hp: def.hp,
      maxHp: def.hp,
      reload: def.reload * d.enemyReload,
      weapon: 0,
      cds: [0, 0, 0],
      fireCd: rand(0.8, 1.6),
      alive: true,
      spawn: 1,
      invuln: 0,
      hitFlash: 0,
      think: 0,
      dir: null,
      targetBase: Math.random() < 0.3,
      colors: def.colors,
    });
    return true;
  }

  function hasLineOfSight(x0, y0, x1, y1) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.ceil(dist / 14);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const code = tileAt(Math.floor(px / TILE), Math.floor(py / TILE));
      if (code === T.BRICK || code === T.STEEL) return false;
    }
    return true;
  }

  function chooseEnemyDir(e, target) {
    const options = DIRS.filter((d) => !blocked(e, e.x + d.x * 26, e.y + d.y * 26));
    if (!options.length) { e.dir = null; return; }

    if (Math.random() < 0.28) {
      e.dir = options[(Math.random() * options.length) | 0];
      return;
    }

    let best = options[0];
    let bestScore = -Infinity;
    for (const d of options) {
      const nx = e.x + d.x * 40;
      const ny = e.y + d.y * 40;
      const score = -Math.hypot(target.x - nx, target.y - ny) + rand(-45, 45);
      if (score > bestScore) { bestScore = score; best = d; }
    }
    e.dir = best;
  }

  function updateEnemy(e, dt) {
    if (e.spawn > 0) { e.spawn -= dt; return; }

    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.fireCd -= dt;
    e.think -= dt;
    tickCooldowns(e, dt);

    const target = (e.targetBase && game.baseHp > 0)
      ? { x: BASE.x + BASE.w / 2, y: BASE.y + BASE.h / 2 }
      : (player && player.alive ? player : { x: BASE.x + 32, y: BASE.y + 32 });

    if (e.think <= 0 || !e.dir) {
      chooseEnemyDir(e, target);
      e.think = rand(0.35, 0.85);
    }

    if (e.dir) {
      const step = e.speed * dt;
      const ox = e.x;
      const oy = e.y;
      moveTank(e, e.dir.x * step, e.dir.y * step);
      const moved = Math.abs(e.x - ox) + Math.abs(e.y - oy);
      if (moved < 0.01) {
        e.think = 0;
        e.dir = null;
      } else {
        const want = Math.atan2(e.dir.y, e.dir.x);
        e.body = lerpAngle(e.body, want, 1 - Math.exp(-12 * dt));
      }
    }

    const aimTarget = (player && player.alive)
      ? { x: player.x, y: player.y }
      : { x: BASE.x + 32, y: BASE.y + 32 };
    const wantAim = Math.atan2(aimTarget.y - e.y, aimTarget.x - e.x);
    e.aim = lerpAngle(e.aim, wantAim, 1 - Math.exp(-7 * dt));

    if (e.fireCd <= 0 &&
      Math.abs(angleDiff(e.aim, wantAim)) < 0.32 &&
      hasLineOfSight(e.x, e.y, aimTarget.x, aimTarget.y)) {
      if (tryFire(e)) e.fireCd = e.reload * rand(0.75, 1.35);
    }
  }

  /* ---------------- 玩家 ---------------- */
  function tickCooldowns(t, dt) {
    if (!t.cds) return;
    for (let i = 0; i < 3; i++) t.cds[i] = Math.max(0, t.cds[i] - dt);
  }

  function aimFor(p) {
    return Math.atan2(mouse.y - p.y, mouse.x - p.x);
  }

  function moveLocalPlayer(p, dt) {
    let dx = 0;
    let dy = 0;
    if (keys.KeyW || keys.ArrowUp) dy -= 1;
    if (keys.KeyS || keys.ArrowDown) dy += 1;
    if (keys.KeyA || keys.ArrowLeft) dx -= 1;
    if (keys.KeyD || keys.ArrowRight) dx += 1;
    if (!dx && !dy) return false;

    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    moveTank(p, dx * p.speed * dt, dy * p.speed * dt);
    const want = Math.atan2(dy, dx);
    p.body = lerpAngle(p.body, want, 1 - Math.exp(-16 * dt));
    return true;
  }

  function updateLocalTank(p, dt, allowFire) {
    if (!p.alive) return;
    p.hitFlash = Math.max(0, p.hitFlash - dt);

    if (p.spawn > 0) {
      p.spawn -= dt;
      p.aim = aimFor(p);
      stopEngine();
      return;
    }

    p.invuln = Math.max(0, p.invuln - dt);
    tickCooldowns(p, dt);

    const moving = moveLocalPlayer(p, dt);
    setEngine(moving && !muted);

    // 准心指向哪里，炮口就指向哪里
    const prevAim = p.aim;
    p.aim = aimFor(p);
    if (Math.abs(angleDiff(prevAim, p.aim)) > 0.08) playTurretSfx();

    if (allowFire && (mouse.down || keys.Space)) tryFire(p);
  }

  function updatePlayer(p, dt) {
    updateLocalTank(p, dt, true);
  }

  function selectWeapon(idx) {
    if (!player || !WEAPONS[idx]) return;
    if (player.weapon === idx) return;
    player.weapon = idx;
    tone(700 + idx * 120, 0.06, 'square', 0.03, 60);
  }

  /* ---------------- 更新总入口 ---------------- */
  function updateEffects(dt) {
    game.shake = Math.max(0, game.shake - dt * 2.4);
    game.msgTimer = Math.max(0, game.msgTimer - dt);
    game.noticeTimer = Math.max(0, game.noticeTimer - dt);
    turretCd = Math.max(0, turretCd - dt);

    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
    }
    particles = particles.filter((p) => p.life > 0);

    for (const f of floaters) {
      f.life -= dt;
      f.y -= 26 * dt;
    }
    floaters = floaters.filter((f) => f.life > 0);

    for (const l of lasers) l.life -= dt;
    lasers = lasers.filter((l) => l.life > 0);

    for (const b of blasts) b.life -= dt;
    blasts = blasts.filter((b) => b.life > 0);
  }

  function update(dt) {
    game.time += dt;

    if (game.mode === 'duel') {
      if (net.role === 'host') updateDuelHost(dt);
      else updateDuelClient(dt);
      updateEffects(dt);
      return;
    }

    updateSolo(dt);
    updateEffects(dt);
  }

  function updateSolo(dt) {
    updatePlayer(player, dt);

    for (const t of tanks) {
      if (!t.isPlayer && t.alive) updateEnemy(t, dt);
    }

    // 阵亡单位清理（玩家保留对象用于复活）
    tanks = tanks.filter((t) => t.alive || t.isPlayer);

    updateShells(dt);

    // 玩家复活
    if (player && !player.alive && game.lives > 0) {
      game.respawn -= dt;
      if (game.respawn <= 0) {
        player.alive = true;
        player.x = PLAYER_SPAWN.x;
        player.y = PLAYER_SPAWN.y;
        player.hp = player.maxHp;
        player.body = -Math.PI / 2;
        player.aim = -Math.PI / 2;
        player.spawn = 0.8;
        player.invuln = 2.4;
      }
    }

    // 刷怪
    const aliveEnemies = tanks.filter((t) => !t.isPlayer && t.alive).length;
    if (game.toSpawn > 0) {
      game.spawnCd -= dt;
      if (game.spawnCd <= 0 && aliveEnemies < game.maxAlive) {
        if (spawnEnemy()) {
          game.toSpawn -= 1;
          game.spawnCd = rand(1.1, 1.9);
        } else {
          game.spawnCd = 0.35;
        }
      }
    } else if (aliveEnemies === 0) {
      game.waveCd -= dt;
      if (game.waveCd <= 0) startWave(game.wave + 1);
    }
  }

  /* ---------------- 联机单挑 ---------------- */
  function serializeGrid() {
    return grid.map((row) => row.join('')).join('|');
  }

  function serializeHp() {
    return brickHp.map((row) => row.join('')).join('|');
  }

  function applyGrid(gStr, hpStr) {
    const rows = String(gStr).split('|');
    const hpRows = String(hpStr).split('|');
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        grid[r][c] = rows[r] ? Number(rows[r][c]) : 0;
        brickHp[r][c] = hpRows[r] ? Number(hpRows[r][c]) : 0;
      }
    }
    staticDirty = true;
  }

  function startDuelHost() {
    buildMap();
    staticDirty = true;
    shells = [];
    particles = [];
    floaters = [];
    lasers = [];
    blasts = [];
    net.fx.length = 0;
    net.bricks.clear();
    net.input = null;

    game.mode = 'duel';
    game.scene = 'playing';
    game.paused = false;
    game.baseActive = false;
    game.baseHp = 0;
    game.playerTeam = 'h';
    game.duel = { hostKills: 0, clientKills: 0, winner: null };
    game.overTitle = '';
    game.overReason = '';

    const host = makeDuelTank('h', DUEL_SPAWNS.h);
    const client = makeDuelTank('c', DUEL_SPAWNS.c);
    tanks = [host, client];
    player = host;
    game.msg = '单挑开始 · 先拿 3 杀获胜';
    game.msgTimer = 2.6;

    hideLobby();
    sendNet({ ty: 'start', grid: serializeGrid(), hp: serializeHp() });
  }

  function startDuelClient(msg) {
    applyGrid(msg.grid, msg.hp);
    shells = [];
    particles = [];
    floaters = [];
    lasers = [];
    blasts = [];

    game.mode = 'duel';
    game.scene = 'playing';
    game.paused = false;
    game.baseActive = false;
    game.baseHp = 0;
    game.playerTeam = 'c';
    game.duel = { hostKills: 0, clientKills: 0, winner: null };
    game.overTitle = '';
    game.overReason = '';

    const host = makeDuelTank('h', DUEL_SPAWNS.h);
    const client = makeDuelTank('c', DUEL_SPAWNS.c);
    tanks = [host, client];
    player = client;
    game.msg = '单挑开始 · 先拿 3 杀获胜';
    game.msgTimer = 2.6;
  }

  function respawnDuelTank(t, dt) {
    if (t.alive || (game.duel && game.duel.winner)) return;
    t.respawnCd -= dt;
    if (t.respawnCd > 0) return;
    const sp = DUEL_SPAWNS[t.team];
    t.alive = true;
    t.x = sp.x;
    t.y = sp.y;
    t.hp = t.maxHp;
    t.body = t.team === 'h' ? -Math.PI / 2 : Math.PI / 2;
    t.aim = t.body;
    t.spawn = 0.9;
    t.invuln = 1.8;
  }

  function applyRemoteInput(t, dt) {
    const inp = net.input;
    if (!inp || !t.alive) return;
    if (t.spawn > 0) { t.spawn -= dt; return; }

    t.invuln = Math.max(0, t.invuln - dt);
    t.weapon = inp.w || 0;

    let dx = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    let dy = (inp.d ? 1 : 0) - (inp.u ? 1 : 0);
    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      moveTank(t, dx * t.speed * dt, dy * t.speed * dt);
      t.body = lerpAngle(t.body, Math.atan2(dy, dx), 1 - Math.exp(-16 * dt));
    }
    if (typeof inp.a === 'number') t.aim = lerpAngle(t.aim, inp.a, 1 - Math.exp(-26 * dt));
    if (inp.f) tryFire(t);
  }

  function updateDuelHost(dt) {
    const host = tanks[0];
    const client = tanks[1];

    updateLocalTank(host, dt, true);
    tickCooldowns(client, dt);
    applyRemoteInput(client, dt);
    respawnDuelTank(host, dt);
    respawnDuelTank(client, dt);
    updateShells(dt);

    net.stateCd -= dt;
    if (net.stateCd <= 0) {
      net.stateCd = 1 / 25;
      sendNet(buildSnapshot());
    }
  }

  function updateDuelClient(dt) {
    updateLocalTank(player, dt, false);

    net.inputCd -= dt;
    if (net.inputCd <= 0) {
      net.inputCd = 1 / 30;
      const firing = !!(mouse.down || keys.Space);
      sendNet({
        ty: 'input',
        u: !!(keys.KeyW || keys.ArrowUp),
        d: !!(keys.KeyS || keys.ArrowDown),
        l: !!(keys.KeyA || keys.ArrowLeft),
        r: !!(keys.KeyD || keys.ArrowRight),
        a: +player.aim.toFixed(3),
        f: firing,
        w: player.weapon,
      });
      if (firing && weaponReady(player, player.weapon)) {
        player.cds[player.weapon] = WEAPONS[player.weapon].cd;
      }
    }

    // 对手坦克 / 炮弹都来自房主快照，这里只做插值平滑
    for (const s of shells) {
      s.x += (s.tx - s.x) * 0.45;
      s.y += (s.ty - s.y) * 0.45;
    }
  }

  function buildSnapshot() {
    const h = tanks[0];
    const c = tanks[1];
    const pack = (t) => ({
      x: Math.round(t.x), y: Math.round(t.y),
      a: +t.body.toFixed(2), ai: +t.aim.toFixed(2),
      hp: t.hp, al: t.alive ? 1 : 0,
      sp: +t.spawn.toFixed(2), iv: +t.invuln.toFixed(2),
      w: t.weapon,
    });
    const br = [...net.bricks].map((k) => k.split(',').map(Number));
    net.bricks.clear();
    const fx = net.fx.splice(0, net.fx.length);

    return {
      ty: 'state',
      h: pack(h),
      c: pack(c),
      sh: shells.filter((s) => s.alive).map((s) => ({
        x: Math.round(s.x), y: Math.round(s.y),
        vx: Math.round(s.vx), vy: Math.round(s.vy),
        t: s.type || 'normal',
        tm: s.owner ? s.owner.team : 'h',
      })),
      br,
      fx,
      k: [game.duel.hostKills, game.duel.clientKills],
      w: game.duel.winner,
    };
  }

  function applySnapshot(m) {
    if (m.br && m.br.length) {
      for (const pair of m.br) {
        const c = pair[0];
        const r = pair[1];
        if (grid[r] && grid[r][c] !== T.EMPTY) {
          grid[r][c] = T.EMPTY;
          brickHp[r][c] = 0;
          staticDirty = true;
        }
      }
    }

    if (m.fx && m.fx.length) {
      for (const f of m.fx) {
        if (f.k === 'laser') {
          lasers.push({ x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1, life: LASER_LIFE, max: LASER_LIFE });
        } else if (f.k === 'blast') {
          blasts.push({ x: f.x, y: f.y, r: f.r, life: 0.45, max: 0.45 });
          spawnParticles(f.x, f.y, 16, '#ffb15a', 200, 0.6);
          shakeCamera(0.4);
        }
      }
    }

    applyRemoteTank(player, m.c, true);
    if (tanks[0]) applyRemoteTank(tanks[0], m.h, false);

    if (m.sh) {
      shells = m.sh.map((s, i) => {
        const old = shells[i];
        return {
          type: s.t,
          x: old ? old.x : s.x,
          y: old ? old.y : s.y,
          tx: s.x,
          ty: s.y,
          vx: s.vx,
          vy: s.vy,
          owner: s.tm === 'c' ? tanks[1] : tanks[0],
          alive: true,
        };
      });
    }

    if (m.k) {
      game.duel.hostKills = m.k[0];
      game.duel.clientKills = m.k[1];
    }

    if (m.w && !game.duel.winner) {
      game.duel.winner = m.w;
      duelOver();
    }
  }

  function applyRemoteTank(t, d, isMine) {
    if (!t || !d) return;
    t.hp = d.hp;
    t.spawn = d.sp;
    t.invuln = d.iv;
    if (!isMine) t.weapon = d.w;
    t.alive = !!d.al;
    if (!t.alive) return;

    if (isMine) {
      const dist = Math.hypot(t.x - d.x, t.y - d.y);
      if (dist > 46) {
        t.x = d.x;
        t.y = d.y;
        t.body = d.a;
      } else {
        t.x += (d.x - t.x) * 0.22;
        t.y += (d.y - t.y) * 0.22;
        t.body = lerpAngle(t.body, d.a, 0.25);
      }
    } else {
      t.x += (d.x - t.x) * 0.35;
      t.y += (d.y - t.y) * 0.35;
      t.body = lerpAngle(t.body, d.a, 0.35);
      t.aim = lerpAngle(t.aim, d.ai, 0.5);
    }
  }

  function endDuel(winner) {
    if (!game.duel || game.duel.winner) return;
    game.duel.winner = winner;
    sendNet(buildSnapshot());
    duelOver();
  }

  function duelOver() {
    game.scene = 'over';
    const iWon = game.duel.winner === game.playerTeam;
    game.overTitle = iWon ? '你赢了！' : '你输了';
    game.overReason = game.duel.winner
      ? `单挑比分 ${game.duel.hostKills} : ${game.duel.clientKills}`
      : '对手已离开';
    stopEngine();
  }

  function backToMenu(notice) {
    closeNet();
    game.mode = 'solo';
    game.scene = 'menu';
    game.duel = null;
    game.paused = false;
    tanks = [];
    player = null;
    shells = [];
    particles = [];
    floaters = [];
    lasers = [];
    blasts = [];
    buildMap();
    staticDirty = true;
    if (notice) {
      game.notice = notice;
      game.noticeTimer = 2.6;
    }
  }

  /* ---------------- 绘制：静态层 ---------------- */
  function buildBackground() {
    const c = bgLayer.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#4b564a';
    c.fillRect(0, 0, W, H);

    // 细网格
    c.strokeStyle = 'rgba(255,255,255,0.035)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= W; x += TILE) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, H); }
    for (let y = 0; y <= H; y += TILE) { c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); }
    c.stroke();

    // 地面颗粒
    for (let i = 0; i < 520; i++) {
      const x = hash2(i, 7) * W;
      const y = hash2(i, 19) * H;
      const s = hash2(i, 31) * 2 + 1;
      c.fillStyle = hash2(i, 43) > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(20,30,20,0.06)';
      c.fillRect(x, y, s, s);
    }
  }

  function rebuildStatic() {
    staticLayer.width = Math.round(W * dpr);
    staticLayer.height = Math.round(H * dpr);
    const c = staticLayer.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);

    for (let r = 0; r < ROWS; r++) {
      for (let col = 0; col < COLS; col++) {
        const code = grid[r][col];
        const x = col * TILE;
        const y = r * TILE;
        if (code === T.BRICK) drawBrickTile(c, x, y, brickHp[r][col]);
        else if (code === T.STEEL) drawSteelTile(c, x, y);
      }
    }
    staticDirty = false;
  }

  function drawBrickTile(c, x, y, hp) {
    c.fillStyle = '#6f3418';
    c.fillRect(x, y, TILE, TILE);
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? 8 : 0;
      for (let i = -1; i < 3; i++) {
        const bx = x + i * 16 + off + 1;
        const by = y + row * 8 + 1;
        const x0 = Math.max(x, bx);
        const x1 = Math.min(x + TILE, bx + 14);
        if (x1 <= x0) continue;
        c.fillStyle = '#bf5c30';
        c.fillRect(x0, by, x1 - x0, 6);
        c.fillStyle = '#e28a52';
        c.fillRect(x0, by, x1 - x0, 2);
      }
    }
    c.strokeStyle = 'rgba(60,22,8,0.35)';
    c.lineWidth = 1;
    c.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
    if (hp <= 1) {
      c.strokeStyle = 'rgba(40,14,6,0.8)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x + 6, y + 3); c.lineTo(x + 15, y + 14); c.lineTo(x + 11, y + 26);
      c.moveTo(x + 24, y + 5); c.lineTo(x + 19, y + 16); c.lineTo(x + 27, y + 27);
      c.stroke();
    }
  }

  function drawSteelTile(c, x, y) {
    c.fillStyle = '#5b666b';
    c.fillRect(x, y, TILE, TILE);
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        const px = x + 1 + i * 15;
        const py = y + 1 + j * 15;
        c.fillStyle = '#a9b4b8';
        c.fillRect(px, py, 14, 14);
        c.fillStyle = '#dbe4e7';
        c.fillRect(px, py, 14, 3);
        c.fillStyle = '#77828a';
        c.fillRect(px, py + 11, 14, 3);
        c.fillStyle = '#eef5f7';
        c.fillRect(px + 2, py + 2, 3, 3);
        c.fillStyle = '#616d73';
        c.fillRect(px + 9, py + 9, 3, 3);
      }
    }
  }

  function drawWater() {
    const t = game.time;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] !== T.WATER) continue;
        const x = c * TILE;
        const y = r * TILE;
        ctx.fillStyle = '#2a659c';
        ctx.fillRect(x, y, TILE, TILE);
        for (let i = 0; i < 3; i++) {
          const yy = y + 6 + i * 9;
          const k = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.6 + x * 0.06 + y * 0.04);
          ctx.fillStyle = `rgba(122,192,240,${0.18 + 0.3 * k})`;
          ctx.fillRect(x + 3 + (i % 2) * 4, yy, TILE - 9 - (i % 2) * 6, 3);
        }
      }
    }
  }

  function drawTrees() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] !== T.TREE) continue;
        const x = c * TILE;
        const y = r * TILE;
        const s = hash2(c, r);
        ctx.fillStyle = 'rgba(24,56,28,0.5)';
        ctx.fillRect(x, y, TILE, TILE);
        const blobs = [
          { x: 9 + s * 4, y: 10 + s * 2, r: 9 },
          { x: 22 - s * 3, y: 9 + s * 3, r: 10 },
          { x: 16 + s * 2, y: 21 - s * 2, r: 10 },
          { x: 5, y: 22, r: 6 },
          { x: 27, y: 23, r: 6 },
        ];
        for (const b of blobs) {
          ctx.fillStyle = '#1f5528';
          ctx.beginPath();
          ctx.arc(x + b.x, y + b.y + 1.5, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
        for (const b of blobs) {
          ctx.fillStyle = '#3f8a3f';
          ctx.beginPath();
          ctx.arc(x + b.x, y + b.y, b.r - 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(140,206,120,0.75)';
        ctx.beginPath();
        ctx.arc(x + blobs[1].x - 2, y + blobs[1].y - 2.5, 3.4, 0, Math.PI * 2);
        ctx.arc(x + blobs[2].x - 2.5, y + blobs[2].y - 3, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* ---------------- 绘制：老巢 ---------------- */
  function drawBase() {
    if (!game.baseActive) return;
    const { x, y, w, h } = BASE;
    const cx = x + w / 2;
    const cy = y + h / 2;

    // 底座
    ctx.fillStyle = 'rgba(20,28,18,0.28)';
    ctx.fillRect(x + 4, y + 6, w - 4, h - 4);
    ctx.fillStyle = '#6d4a26';
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = '#96683a';
    ctx.fillRect(x + 6, y + 6, w - 12, h - 12);

    // 砖纹
    ctx.fillStyle = 'rgba(60,36,16,0.55)';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 6, y + 12 + i * 12, w - 12, 2);
    ctx.fillStyle = 'rgba(226,180,120,0.35)';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 6, y + 14 + i * 12, w - 12, 2);

    if (game.baseHp <= 0) {
      // 废墟
      ctx.fillStyle = '#3b3a33';
      ctx.fillRect(cx - 20, cy - 8, 40, 24);
      ctx.fillStyle = '#57544a';
      ctx.fillRect(cx - 14, cy - 14, 14, 10);
      ctx.fillRect(cx + 2, cy - 18, 12, 14);
      ctx.fillStyle = 'rgba(40,40,36,0.8)';
      ctx.beginPath();
      ctx.arc(cx - 6, cy + 2, 7, 0, Math.PI * 2);
      ctx.arc(cx + 10, cy - 4, 5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // 白鹰标志
    ctx.save();
    ctx.translate(cx, cy - 2);
    ctx.fillStyle = 'rgba(38,26,14,0.6)';
    ctx.fillRect(-19, 14, 38, 5);

    ctx.fillStyle = '#2a2016';
    // 翅膀
    ctx.fillRect(-22, -6, 7, 15);
    ctx.fillRect(15, -6, 7, 15);
    ctx.fillRect(-14, 2, 5, 9);
    ctx.fillRect(9, 2, 5, 9);
    // 身体
    ctx.fillRect(-8, -10, 16, 24);
    // 头
    ctx.fillRect(-7, -20, 14, 12);
    // 尾
    ctx.fillRect(-5, 14, 10, 6);

    ctx.fillStyle = '#f6e7c4';
    ctx.fillRect(-20, -4, 5, 12);
    ctx.fillRect(15, -4, 5, 12);
    ctx.fillRect(-6, -8, 12, 20);
    ctx.fillRect(-5, -18, 10, 10);
    ctx.fillRect(-3, 12, 6, 5);
    // 翅膀羽毛
    ctx.fillStyle = '#d9c49a';
    ctx.fillRect(-12, 0, 4, 8);
    ctx.fillRect(8, 0, 4, 8);
    // 喙
    ctx.fillStyle = '#e8a93a';
    ctx.fillRect(5, -15, 6, 4);
    ctx.fillRect(4, -12, 6, 3);
    // 眼
    ctx.fillStyle = '#2a2016';
    ctx.fillRect(0, -15, 3, 3);
    ctx.restore();

    // 受损裂纹
    if (game.baseHp < game.baseMax) {
      ctx.strokeStyle = 'rgba(30,20,10,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const n = game.baseMax - game.baseHp;
      for (let i = 0; i < n; i++) {
        const px = x + 14 + i * 18;
        ctx.moveTo(px, y + 8);
        ctx.lineTo(px + 7, y + 24);
        ctx.lineTo(px + 2, y + 40);
      }
      ctx.stroke();
    }
  }

  /* ---------------- 绘制：坦克 ---------------- */
  function drawSpawnFlash(t) {
    const k = 1 - t.spawn; // 0 -> 1
    const cx = t.x;
    const cy = t.y;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(game.time * 6);
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(game.time * 22);
    ctx.strokeStyle = t.isPlayer ? '#ffe680' : '#e8f4ff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(4, 0);
      ctx.lineTo(0, 4);
      ctx.lineTo(-4, 0);
      ctx.closePath();
      ctx.translate(0, -10);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(game.time * 18);
    ctx.strokeStyle = t.isPlayer ? '#ffe680' : '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 18 - k * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function tankBodyPath(colors) {
    // 履带
    ctx.fillStyle = colors.tread;
    ctx.fillRect(-13, -14, 7, 28);
    ctx.fillRect(6, -14, 7, 28);
    ctx.fillStyle = colors.treadLight;
    for (let i = -12; i < 14; i += 5) {
      ctx.fillRect(-13, i, 7, 2);
      ctx.fillRect(6, i, 7, 2);
    }
    // 车身
    ctx.fillStyle = colors.hull;
    ctx.fillRect(-6, -14, 12, 28);
    ctx.fillStyle = colors.hullLight;
    ctx.fillRect(-6, -14, 4, 28);
    ctx.fillStyle = colors.hullDark;
    ctx.fillRect(2, -14, 4, 28);
    // 车头装甲
    ctx.fillStyle = colors.hullLight;
    ctx.fillRect(-6, -14, 12, 4);
  }

  function drawTank(t) {
    if (!t.alive) return;
    if (t.spawn > 0) { drawSpawnFlash(t); return; }
    if (t.isPlayer && t.invuln > 0 && Math.floor(game.time * 14) % 2 === 0) return;

    const c = t.colors;

    // 影子
    ctx.fillStyle = 'rgba(18,28,18,0.22)';
    ctx.beginPath();
    ctx.ellipse(t.x + 2, t.y + 4, 14, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.body + Math.PI / 2);
    tankBodyPath(c);
    ctx.restore();

    // 炮塔 + 炮管（朝准心）
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.aim);
    ctx.fillStyle = c.barrel;
    ctx.fillRect(4, -2.5, 15, 5);
    ctx.fillStyle = c.barrelLight;
    ctx.fillRect(4, -2.5, 15, 1.6);
    ctx.fillStyle = c.turret;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.turretLight;
    ctx.beginPath();
    ctx.arc(-1.6, -1.6, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,26,16,0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 受击闪白
    if (t.hitFlash > 0) {
      ctx.save();
      ctx.globalAlpha = t.hitFlash * 5;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 敌人血条
    if (!t.isPlayer && t.maxHp > 1) {
      const w = 24;
      const h = 4;
      const bx = t.x - w / 2;
      const by = t.y - 22;
      ctx.fillStyle = 'rgba(20,26,20,0.55)';
      ctx.fillRect(bx, by, w, h);
      ctx.fillStyle = t.hp / t.maxHp > 0.5 ? '#8fdc6a' : '#f0a13c';
      ctx.fillRect(bx + 1, by + 1, (w - 2) * (t.hp / t.maxHp), h - 2);
    }
  }

  /* ---------------- 绘制：炮弹 / 粒子 ---------------- */
  function drawShell(s) {
    const sp = Math.hypot(s.vx, s.vy) || 1;
    const tx = s.vx / sp;
    const ty = s.vy / sp;
    const team = s.owner ? s.owner.team : 'h';
    const col = team === 'e' ? '255,148,96' : (team === 'c' ? '132,196,255' : '255,226,120');
    const isBomb = s.type === 'bomb';

    const grad = ctx.createLinearGradient(s.x - tx * 20, s.y - ty * 20, s.x, s.y);
    grad.addColorStop(0, `rgba(${col},0)`);
    grad.addColorStop(1, `rgba(${col},0.85)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = isBomb ? 5 : 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x - tx * 20, s.y - ty * 20);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();

    ctx.fillStyle = `rgba(${col},0.28)`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, isBomb ? 11 : 8, 0, Math.PI * 2);
    ctx.fill();

    if (isBomb) {
      // 炸弹：深色球体 + 引线火花
      ctx.fillStyle = '#2f3336';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4d5357';
      ctx.beginPath();
      ctx.arc(s.x - 1.6, s.y - 1.6, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,180,80,${0.55 + 0.45 * Math.sin(game.time * 30)})`;
      ctx.beginPath();
      ctx.arc(s.x + tx * 6, s.y + ty * 6, 2.4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    ctx.fillStyle = `rgb(${col})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLasers() {
    for (const l of lasers) {
      const a = Math.max(0, l.life / l.max);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(140,235,255,${0.18 * a})`;
      ctx.lineWidth = 16 * a;
      ctx.beginPath();
      ctx.moveTo(l.x0, l.y0);
      ctx.lineTo(l.x1, l.y1);
      ctx.stroke();
      ctx.strokeStyle = `rgba(200,248,255,${0.85 * a})`;
      ctx.lineWidth = 4.2 * a;
      ctx.beginPath();
      ctx.moveTo(l.x0, l.y0);
      ctx.lineTo(l.x1, l.y1);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${0.95 * a})`;
      ctx.lineWidth = 1.6 * a;
      ctx.beginPath();
      ctx.moveTo(l.x0, l.y0);
      ctx.lineTo(l.x1, l.y1);
      ctx.stroke();
      ctx.fillStyle = `rgba(180,240,255,${0.7 * a})`;
      ctx.beginPath();
      ctx.arc(l.x1, l.y1, 7 * a + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBlasts() {
    for (const b of blasts) {
      const k = 1 - b.life / b.max;
      const r = b.r * (0.35 + 0.65 * k);
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.85;
      const g = ctx.createRadialGradient(b.x, b.y, r * 0.15, b.x, b.y, r);
      g.addColorStop(0, 'rgba(255,244,200,0.95)');
      g.addColorStop(0.45, 'rgba(255,164,70,0.75)');
      g.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255,214,150,${(1 - k) * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const s = p.size * (0.4 + a * 0.8);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  function drawFloaters() {
    ctx.textAlign = 'center';
    ctx.font = `700 15px ${FONT}`;
    for (const f of floaters) {
      const a = Math.min(1, f.life / f.max * 1.6);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(20,26,20,0.55)';
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  /* ---------------- 绘制：准心 ---------------- */
  function drawCrosshair() {
    if (game.scene !== 'playing' || game.paused) return;
    const x = mouse.x;
    const y = mouse.y;
    const ready = !player || !player.alive || weaponReady(player, player.weapon);

    ctx.save();
    ctx.lineCap = 'round';

    ctx.strokeStyle = 'rgba(18,26,18,0.45)';
    ctx.lineWidth = 4;
    strokeCrosshair(x, y);
    ctx.strokeStyle = ready ? '#fff7cf' : 'rgba(255,178,120,0.85)';
    ctx.lineWidth = 1.8;
    strokeCrosshair(x, y);

    ctx.fillStyle = ready ? '#ffffff' : 'rgba(255,178,120,0.9)';
    ctx.beginPath();
    ctx.arc(x, y, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function strokeCrosshair(x, y) {
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i + Math.PI / 4;
      ctx.moveTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6);
      ctx.lineTo(x + Math.cos(a) * 15, y + Math.sin(a) * 15);
    }
    ctx.stroke();
  }

  /* ---------------- 绘制：HUD ---------------- */
  function panel(x, y, w, h, r = 12, alpha = 0.42) {
    ctx.fillStyle = `rgba(26,34,28,${alpha})`;
    roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawText(text, x, y, size, color, weight = 600, align = 'left') {
    ctx.textAlign = align;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = 'rgba(16,22,16,0.45)';
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.textAlign = 'left';
  }

  function drawMiniTank(x, y, s = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = PLAYER_COLORS.tread;
    ctx.fillRect(-6, -7, 3, 14);
    ctx.fillRect(3, -7, 3, 14);
    ctx.fillStyle = PLAYER_COLORS.hull;
    ctx.fillRect(-2.5, -7, 5, 14);
    ctx.fillStyle = PLAYER_COLORS.turret;
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }

  function drawHUD() {
    if (game.mode === 'duel') drawDuelHUD();
    else drawSoloHUD();
    drawWeaponBar();

    // 操作提示
    ctx.textAlign = 'right';
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = 'rgba(232,240,228,0.55)';
    ctx.fillText(
      game.mode === 'duel'
        ? 'WASD 移动 · 鼠标瞄准 · 左键开火 · 1/2/3 换炮 · 先拿 3 杀'
        : 'WASD 移动 · 鼠标瞄准 · 左键/空格 开火 · 1/2/3 换炮 · P 暂停 · M 静音',
      W - 20, H - 18
    );
    ctx.textAlign = 'left';
  }

  function drawSoloHUD() {
    // 左上面板
    panel(16, 14, 272, 62);
    drawText('分数', 32, 41, 13, 'rgba(232,240,228,0.78)', 600);
    drawText(String(game.score).padStart(5, '0'), 32, 64, 21, '#ffe066', 800);
    drawText('波次', 142, 41, 13, 'rgba(232,240,228,0.78)', 600);
    drawText(`${game.wave}`, 142, 64, 21, '#eaf4e4', 800);
    drawText('难度', 198, 41, 13, 'rgba(232,240,228,0.78)', 600);
    drawText(DIFFICULTY[game.difficulty].name, 198, 64, 17, '#dbe8d3', 700);

    // 右上：剩余敌人
    const remain = game.toSpawn + tanks.filter((t) => !t.isPlayer && t.alive).length;
    panel(W - 176, 14, 160, 62);
    drawText('剩余敌军', W - 160, 41, 13, 'rgba(232,240,228,0.78)', 600);
    drawText(`${remain}`, W - 160, 64, 21, remain > 0 ? '#ffb46b' : '#8fd06a', 800);
    // 老巢耐久
    for (let i = 0; i < game.baseMax; i++) {
      const bx = W - 62 + i * 16;
      ctx.fillStyle = i < game.baseHp ? '#e8c073' : 'rgba(255,255,255,0.18)';
      roundRect(bx, 52, 11, 14, 3);
      ctx.fill();
    }
    drawText('老巢', W - 112, 64, 12, 'rgba(232,240,228,0.7)', 600);

    // 生命
    drawText('剩余坦克', 20, H - 52, 12, 'rgba(232,240,228,0.72)', 600);
    for (let i = 0; i < game.lives; i++) drawMiniTank(28 + i * 24, H - 24, 1.1);
  }

  function drawDuelHUD() {
    const k = game.duel || { hostKills: 0, clientKills: 0 };
    const my = game.playerTeam === 'h' ? k.hostKills : k.clientKills;
    const foe = game.playerTeam === 'h' ? k.clientKills : k.hostKills;

    panel(W / 2 - 104, 14, 208, 84);
    drawText('你', W / 2 - 72, 40, 13, 'rgba(232,240,228,0.75)', 600, 'center');
    drawText(`${my}`, W / 2 - 72, 66, 24, '#ffe066', 800, 'center');
    drawText(':', W / 2, 64, 22, 'rgba(232,240,228,0.55)', 800, 'center');
    drawText(`${foe}`, W / 2 + 72, 66, 24, '#8ecbff', 800, 'center');
    drawText('对手', W / 2 + 72, 40, 13, 'rgba(232,240,228,0.75)', 600, 'center');
    drawText('先拿 3 杀获胜', W / 2, 90, 11, 'rgba(232,240,228,0.55)', 600, 'center');

    // 装甲
    panel(16, 14, 132, 62);
    drawText('装甲', 32, 41, 13, 'rgba(232,240,228,0.78)', 600);
    const hp = player ? Math.max(0, player.hp) : 0;
    const maxHp = player ? player.maxHp : 2;
    for (let i = 0; i < maxHp; i++) {
      ctx.fillStyle = i < hp ? '#8fdc6a' : 'rgba(255,255,255,0.18)';
      roundRect(32 + i * 30, 52, 22, 13, 3);
      ctx.fill();
    }
  }

  function drawWeaponBar() {
    if (!player) return;
    const sw = 76;
    const sh = 46;
    const gap = 8;
    const total = WEAPONS.length * sw + (WEAPONS.length - 1) * gap;
    const x0 = W - 16 - total;
    const y0 = H - 78;

    for (let i = 0; i < WEAPONS.length; i++) {
      const x = x0 + i * (sw + gap);
      const active = player.weapon === i;
      const cd = player.cds ? player.cds[i] : 0;
      const w = WEAPONS[i];
      const ratio = cd > 0 ? cd / w.cd : 0;

      ctx.fillStyle = active ? 'rgba(255,214,84,0.86)' : 'rgba(26,34,28,0.52)';
      roundRect(x, y0, sw, sh, 8);
      ctx.fill();
      ctx.strokeStyle = active ? 'rgba(255,240,180,0.9)' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = active ? 2 : 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `700 12px ${FONT}`;
      ctx.fillStyle = active ? '#3a2d08' : 'rgba(236,242,232,0.9)';
      ctx.fillText(`${i + 1} ${w.short}`, x + sw / 2, y0 + 20);
      ctx.font = `500 10px ${FONT}`;
      ctx.fillStyle = active ? 'rgba(58,45,8,0.7)' : 'rgba(236,242,232,0.5)';
      ctx.fillText(cd > 0 ? `${cd.toFixed(1)}s` : '就绪', x + sw / 2, y0 + 36);
      ctx.textAlign = 'left';

      if (cd > 0) {
        ctx.fillStyle = 'rgba(255,176,104,0.9)';
        ctx.fillRect(x + 5, y0 + sh - 6, (sw - 10) * (1 - ratio), 3);
      }
    }
  }

  /* ---------------- 绘制：弹窗 ---------------- */
  function menuLayout() {
    const w = 580;
    const h = 340;
    const x = (W - w) / 2;
    const y = (H - h) / 2;
    const chipW = 144;
    const chipH = 44;
    const gap = 14;
    const totalW = chipW * 3 + gap * 2;
    const chips = DIFF_ORDER.map((key, i) => ({
      key,
      x: x + (w - totalW) / 2 + i * (chipW + gap),
      y: y + 122,
      w: chipW,
      h: chipH,
    }));
    const btnW = 176;
    const btnH = 46;
    return {
      x, y, w, h, chips,
      solo: { x: W / 2 - btnW - 8, y: y + 244, w: btnW, h: btnH },
      duel: { x: W / 2 + 8, y: y + 244, w: btnW, h: btnH },
    };
  }

  function inRect(r, px = mouse.x, py = mouse.y) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function menuClick() {
    const L = menuLayout();
    for (const chip of L.chips) {
      if (inRect(chip)) { setDifficulty(chip.key); return; }
    }
    if (inRect(L.solo)) { startGame(); return; }
    if (inRect(L.duel)) { openLobby(); }
  }

  function drawMenuButton(r, label, primary) {
    const hover = inRect(r);
    if (primary) ctx.fillStyle = hover ? 'rgba(255,214,84,0.98)' : 'rgba(255,214,84,0.86)';
    else ctx.fillStyle = hover ? 'rgba(120,196,255,0.92)' : 'rgba(120,196,255,0.74)';

    roundRect(r.x, r.y, r.w, r.h, 12);
    ctx.fill();
    ctx.strokeStyle = primary ? 'rgba(120,88,10,0.5)' : 'rgba(24,62,94,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = `800 17px ${FONT}`;
    ctx.fillStyle = primary ? '#3a2d08' : '#0d2738';
    ctx.fillText(label, r.x + r.w / 2, r.y + 29);
  }

  function drawMenu() {
    ctx.fillStyle = 'rgba(22,30,24,0.28)';
    ctx.fillRect(0, 0, W, H);

    const L = menuLayout();
    panel(L.x, L.y, L.w, L.h, 18, 0.64);

    ctx.textAlign = 'center';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillStyle = 'rgba(16,22,16,0.5)';
    ctx.fillText('坦克大战 · 反弹版', W / 2 + 2, L.y + 58 + 2);
    ctx.fillStyle = '#ffe066';
    ctx.fillText('坦克大战 · 反弹版', W / 2, L.y + 58);

    const best = Number(storageGet(bestKey(game.difficulty)) || 0);
    ctx.font = `500 13px ${FONT}`;
    ctx.fillStyle = 'rgba(236,242,232,0.62)';
    ctx.fillText(
      best > 0 ? `当前难度最高分 ${best}` : '炮弹会在墙上弹跳，小心自己的流弹',
      W / 2,
      L.y + 84
    );

    // 难度选择
    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = 'rgba(236,242,232,0.66)';
    ctx.fillText('单机难度（数字键 1 / 2 / 3）', W / 2, L.y + 110);

    for (const chip of L.chips) {
      const d = DIFFICULTY[chip.key];
      const active = game.difficulty === chip.key;
      const hover = inRect(chip);
      ctx.fillStyle = active
        ? 'rgba(255,214,84,0.95)'
        : (hover ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)');
      roundRect(chip.x, chip.y, chip.w, chip.h, 10);
      ctx.fill();
      ctx.strokeStyle = active ? 'rgba(120,88,10,0.55)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = active ? 2 : 1;
      ctx.stroke();

      ctx.font = `800 16px ${FONT}`;
      ctx.fillStyle = active ? '#3a2d08' : '#f2f7ee';
      ctx.fillText(d.name, chip.x + chip.w / 2, chip.y + 20);
      ctx.font = `500 11px ${FONT}`;
      ctx.fillStyle = active ? 'rgba(58,45,8,0.72)' : 'rgba(236,242,232,0.55)';
      ctx.fillText(d.desc, chip.x + chip.w / 2, chip.y + 36);
    }

    // 操作与武器说明
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = 'rgba(236,242,232,0.62)';
    ctx.fillText('WASD 移动 · 鼠标瞄准 · 左键 / 空格 开火 · P 暂停 · M 静音', W / 2, L.y + 190);
    ctx.fillStyle = 'rgba(255,224,102,0.82)';
    ctx.fillText('1 普通炮（反弹 3 次）   2 激光炮（瞬发不反弹）   3 炸弹（触物爆炸）', W / 2, L.y + 212);

    // 两个入口
    drawMenuButton(L.solo, '单机闯关', true);
    drawMenuButton(L.duel, '联机单挑', false);

    const hint = (game.noticeTimer > 0 && game.notice)
      ? game.notice
      : '联机：两人输入同一个 4 位数字即可进入同一房间';
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = (game.noticeTimer > 0 && game.notice)
      ? 'rgba(255,186,120,0.95)'
      : 'rgba(236,242,232,0.5)';
    ctx.fillText(hint, W / 2, L.y + 312);
    ctx.textAlign = 'left';
  }

  function drawGameOver() {
    ctx.fillStyle = 'rgba(22,30,24,0.42)';
    ctx.fillRect(0, 0, W, H);

    const w = 420;
    const h = 260;
    const x = (W - w) / 2;
    const y = (H - h) / 2;
    panel(x, y, w, h, 18, 0.68);

    ctx.textAlign = 'center';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillStyle = game.mode === 'duel'
      ? (game.overTitle === '你赢了！' ? '#ffe066' : '#ff9a6b')
      : '#ff9a6b';
    ctx.fillText(game.mode === 'duel' ? (game.overTitle || '单挑结束') : '战斗结束', W / 2, y + 72);

    ctx.font = `500 15px ${FONT}`;
    ctx.fillStyle = 'rgba(236,242,232,0.75)';
    ctx.fillText(game.overReason, W / 2, y + 102);

    if (game.mode === 'duel') {
      const k = game.duel || { hostKills: 0, clientKills: 0 };
      const my = game.playerTeam === 'h' ? k.hostKills : k.clientKills;
      const foe = game.playerTeam === 'h' ? k.clientKills : k.hostKills;
      ctx.font = `800 40px ${FONT}`;
      ctx.fillStyle = '#ffe066';
      ctx.fillText(`${my} : ${foe}`, W / 2, y + 162);
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = 'rgba(236,242,232,0.6)';
      ctx.fillText('你 : 对手', W / 2, y + 184);

      ctx.font = `500 13px ${FONT}`;
      ctx.fillStyle = 'rgba(236,242,232,0.75)';
      ctx.fillText('联机单挑 · 先拿 3 杀获胜', W / 2, y + 212);
    } else {
      ctx.font = `700 40px ${FONT}`;
      ctx.fillStyle = '#ffe066';
      ctx.fillText(String(game.score), W / 2, y + 160);
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = 'rgba(236,242,232,0.6)';
      ctx.fillText('最终得分', W / 2, y + 182);

      ctx.font = `500 14px ${FONT}`;
      ctx.fillStyle = 'rgba(236,242,232,0.85)';
      ctx.fillText(`${DIFFICULTY[game.difficulty].name}难度 · 坚持到第 ${game.wave} 波`, W / 2, y + 210);
    }

    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = 'rgba(255,224,102,0.9)';
    ctx.fillText(
      game.mode === 'duel' ? '点击画面 或 按 R 返回大厅' : '点击画面 或 按 R 重新开始',
      W / 2, y + 238
    );
    ctx.textAlign = 'left';
  }

  function drawPause() {
    ctx.fillStyle = 'rgba(22,30,24,0.35)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillStyle = '#f4f7ef';
    ctx.fillText('已暂停', W / 2, H / 2);
    ctx.font = `500 14px ${FONT}`;
    ctx.fillStyle = 'rgba(236,242,232,0.7)';
    ctx.fillText('按 P 继续', W / 2, H / 2 + 30);
    ctx.textAlign = 'left';
  }

  function drawMessage() {
    if (game.scene !== 'playing' && game.scene !== 'over') return;
    if (game.msgTimer <= 0 || !game.msg) return;
    const a = Math.min(1, game.msgTimer / 0.6);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = `800 26px ${FONT}`;
    ctx.fillStyle = 'rgba(16,22,16,0.5)';
    ctx.fillText(game.msg, W / 2 + 2, 122 + 2);
    ctx.fillStyle = '#ffe066';
    ctx.fillText(game.msg, W / 2, 122);
    ctx.restore();
    ctx.textAlign = 'left';
  }

  /* ---------------- 主循环 ---------------- */
  function render() {
    ctx.drawImage(bgLayer, 0, 0, W, H);

    ctx.save();
    if (game.shake > 0.01) {
      const k = game.shake * 12;
      ctx.translate(rand(-k, k), rand(-k, k));
    }

    drawWater();
    if (staticDirty) rebuildStatic();
    ctx.drawImage(staticLayer, 0, 0, W, H);
    drawBase();

    for (const t of tanks) if (t.alive) drawTank(t);
    for (const s of shells) if (s.alive) drawShell(s);
    drawBlasts();
    drawLasers();
    drawParticles();
    drawTrees();
    drawFloaters();

    ctx.restore();

    if (game.scene === 'playing' || game.scene === 'over') drawHUD();
    drawCrosshair();
    drawMessage();

    if (game.scene === 'menu') drawMenu();
    else if (game.scene === 'over') drawGameOver();
    else if (game.paused) drawPause();
  }

  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (game.scene === 'playing' && !game.paused) update(dt);
    if (game.noticeTimer > 0) game.noticeTimer = Math.max(0, game.noticeTimer - dt);
    render();
    requestAnimationFrame(frame);
  }

  /* ---------------- 启动 ---------------- */
  buildMap();
  fitCanvas();
  requestAnimationFrame(frame);

  // 调试入口（便于排查联机同步问题）
  window.__tankDebug = {
    game,
    net,
    tanks: () => tanks,
    player: () => player,
    shells: () => shells,
    lasers: () => lasers,
    blasts: () => blasts,
  };
})();
