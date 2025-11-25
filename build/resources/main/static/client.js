(() => {
  // UI refs
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const statusEl = document.getElementById('status');
  const joinBtn = document.getElementById('join');
  const nameInput = document.getElementById('name');
  const displayName = document.getElementById('displayName');
  const roomInput = document.getElementById('room');
  const roomTag = document.getElementById('roomTag');
  const accountTag = document.getElementById('accountTag');
  const navButtons = document.querySelectorAll('.nav-btn');
  const homeLink = document.getElementById('home-link');
  const logoutBtn = document.getElementById('logout-btn');
  const sections = document.querySelectorAll('.section');
  const shopSkinsEl = document.getElementById('shop-grid');
  const shopAvatarsEl = document.getElementById('shop-grid-avatars');
  const loginForm = document.getElementById('login-form');
  const signupForm = document.getElementById('signup-form');
  const loginMsg = document.getElementById('login-msg');
  const signupMsg = document.getElementById('signup-msg');

  // State
  let socket = null;
  let playerId = null;
  let currentIt = null;
  let lastState = { players: [] };
  let obstacles = [];
  let seq = 1;
  const input = { up: false, down: false, left: false, right: false };

  const STORAGE_KEYS = {
    user: 'tt_user',
    unlockedSkins: 'tt_unlocked_skins',
    unlockedAvatars: 'tt_unlocked_avatars',
    selectedSkin: 'tt_selected_skin',
    selectedAvatar: 'tt_selected_avatar'
  };

  const defaultUnlockedSkins = ['aqua'];
  const defaultUnlockedAvatars = ['knight'];

  const skins = [
    { id: 'aqua', name: 'Aqua', gradient: 'linear-gradient(135deg,#38bdf8,#1ea0d8)', price: 0.99 },
    { id: 'ember', name: 'Ember', gradient: 'linear-gradient(135deg,#f97316,#d85d1f)', price: 0.99 },
    { id: 'mint', name: 'Mint', gradient: 'linear-gradient(135deg,#34e1bc,#1fb89b)', price: 0.99 },
    { id: 'violet', name: 'Violet', gradient: 'linear-gradient(135deg,#a855f7,#7c3aed)', price: 0.99 },
    { id: 'gold', name: 'Gold', gradient: 'linear-gradient(135deg,#facc15,#eab308)', price: 0.99 }
  ];

  const avatars = [
    { id: 'knight', name: 'Knight', price: 0.99, map: [
      '00011000',
      '00122100',
      '00111100',
      '01111110',
      '01122110',
      '01111110',
      '11111111',
      '11011011',
      '11011011',
      '01011010'
    ]},
    { id: 'ninja', name: 'Ninja', price: 0.99, map: [
      '00111100',
      '01122110',
      '11111111',
      '11222111',
      '11111111',
      '11111111',
      '11011011',
      '11011011',
      '11000011',
      '01100110'
    ]},
    { id: 'robot', name: 'Robot', price: 0.99, map: [
      '00111100',
      '01122110',
      '11111111',
      '11211211',
      '11111111',
      '11111111',
      '11111111',
      '11000011',
      '11011011',
      '01100110'
    ]},
    { id: 'mage', name: 'Mage', price: 0.99, map: [
      '00011000',
      '00122100',
      '01111110',
      '11111111',
      '11222111',
      '11111111',
      '11111111',
      '11011011',
      '11011011',
      '01100110'
    ]},
    { id: 'alien', name: 'Alien', price: 0.99, map: [
      '00111100',
      '01122110',
      '11111111',
      '11211211',
      '11211211',
      '11111111',
      '11111111',
      '11100111',
      '11000011',
      '01100110'
    ]}
  ];

  const monsterMap = [
    '000111111000',
    '001122222100',
    '011222222210',
    '0122211122210',
    '0122111122210',
    '0122222222210',
    '0012222222100',
    '0001222221000',
    '0012223322100',
    '0112223332210',
    '0122223332220',
    '0012222222100',
    '000111111000'
  ];

  let unlockedSkins = loadList(STORAGE_KEYS.unlockedSkins, defaultUnlockedSkins);
  let unlockedAvatars = loadList(STORAGE_KEYS.unlockedAvatars, defaultUnlockedAvatars);
  let selectedSkin = localStorage.getItem(STORAGE_KEYS.selectedSkin) || defaultUnlockedSkins[0];
  let selectedAvatar = localStorage.getItem(STORAGE_KEYS.selectedAvatar) || defaultUnlockedAvatars[0];

  const world = { width: 20, height: 12 };
  const scaleX = canvas.width / world.width;
  const scaleY = canvas.height / world.height;

  function connect() {
    if (socket) socket.close(1000);
    socket = new WebSocket(wsUrl());
    socket.onopen = () => {
      setStatus('Connected');
      const current = currentUser();
      const name = current ? current.name : (nameInput.value.trim() || `Player${Math.floor(Math.random() * 900) + 100}`);
      const room = roomInput.value.trim().toUpperCase();
      socket.send(JSON.stringify({ type: 'join', name, room, skin: selectedSkin, avatar: selectedAvatar }));
    };
    socket.onmessage = (ev) => handleMessage(ev.data);
    socket.onclose = () => setStatus('Disconnected');
    socket.onerror = () => setStatus('Error');
  }

  function wsUrl() {
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
    return `${protocol}://${location.host}/ws`;
  }

  function handleMessage(text) {
    const msg = JSON.parse(text);
    if (msg.type === 'joined') {
      playerId = msg.playerId;
      currentIt = msg.it;
      roomInput.value = msg.room;
      roomTag.textContent = `room: ${msg.room.toUpperCase()}`;
      setStatus('Joined');
      return;
    }
    if (msg.type === 'state') {
      currentIt = msg.it;
      lastState = msg;
      obstacles = msg.obstacles || [];
      render();
      return;
    }
    if (msg.type === 'error') {
      setStatus(msg.message || 'Error');
    }
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawObstacles();
    for (const p of lastState.players) {
      const x = p.x * scaleX;
      const y = p.y * scaleY;
      drawPixelCharacter(x, y, p);
      ctx.fillStyle = '#e5e7eb';
      ctx.font = '13px Segoe UI';
      const textWidth = ctx.measureText(p.name).width;
      ctx.fillText(p.name, x - textWidth / 2, y - 30);
    }
  }

  function skinPalette(skinId, isIt) {
    if (isIt) return ['#ff4d4f', '#d62626'];
    const palettes = {
      aqua: ['#38bdf8', '#1ea0d8'],
      ember: ['#f97316', '#d85d1f'],
      mint: ['#34e1bc', '#1fb89b'],
      violet: ['#a855f7', '#7c3aed'],
      gold: ['#facc15', '#eab308']
    };
    return palettes[skinId] || ['#9ca3af', '#6b7280'];
  }

  function spriteForAvatar(avatarId, isIt) {
    if (isIt) return monsterMap;
    const found = avatars.find(a => a.id === avatarId);
    return found ? found.map : avatars[0].map;
  }

  function drawPixelCharacter(x, y, p) {
    const isIt = p.id === currentIt;
    const palette = skinPalette(p.skin, isIt);
    const map = spriteForAvatar(p.avatar, isIt);
    const px = 5;
    const w = map[0].length * px;
    const h = map.length * px;
    const originX = x - w / 2;
    const originY = y - h / 2;
    map.forEach((row, r) => {
      [...row].forEach((cell, c) => {
        if (cell === '0') return;
        const color = cell === '1' ? palette[0] : palette[1];
        ctx.fillStyle = color;
        ctx.fillRect(originX + c * px, originY + r * px, px, px);
      });
    });
  }

  function drawObstacles() {
    ctx.fillStyle = '#111827';
    obstacles.forEach(o => {
      drawObstacleSprite(o);
    });
  }

  function drawObstacleSprite(o) {
    const x = o.x * scaleX;
    const y = o.y * scaleY;
    const w = o.w * scaleX;
    const h = o.h * scaleY;
    const type = (o.type || 'crate').toLowerCase();
    ctx.save();
    ctx.translate(x, y);
    if (type === 'bush') {
      drawSprite(w, h, bushSprite(), bushPalette());
    } else {
      drawSprite(w, h, crateSprite(), cratePalette());
    }
    ctx.restore();
  }

  function darken(hex, percent) {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.max(0, Math.floor((num >> 16) * (1 - percent / 100)));
    const g = Math.max(0, Math.floor(((num >> 8) & 0xff) * (1 - percent / 100)));
    const b = Math.max(0, Math.floor((num & 0xff) * (1 - percent / 100)));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function drawSprite(w, h, sprite, palette) {
    const rows = sprite.length;
    const cols = sprite[0].length;
    const px = Math.max(3, Math.min(Math.floor(w / cols), Math.floor(h / rows)));
    const startX = (w - cols * px) / 2;
    const startY = (h - rows * px) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = sprite[r][c];
        if (val === 0) continue;
        ctx.fillStyle = palette[val] || palette[1];
        ctx.fillRect(startX + c * px, startY + r * px, px, px);
      }
    }
  }

  function bushSprite() {
    return [
      [0,0,0,4,4,4,4,0,0,0,0,0],
      [0,0,4,1,1,2,4,4,0,0,0,0],
      [0,4,3,1,2,2,1,3,4,0,0,0],
      [4,3,1,1,2,1,1,2,3,4,0,0],
      [4,1,1,2,2,2,1,1,2,3,4,0],
      [0,4,3,1,1,2,1,1,1,3,4,0],
      [0,0,4,3,1,1,2,1,3,4,0,0],
      [0,0,0,4,4,4,4,4,0,0,0,0]
    ];
  }

  function bushPalette() {
    return {
      1: '#32c96a', // base
      2: '#5be480', // light
      3: '#248548', // dark
      4: '#0f3b1c'  // outline
    };
  }

  function crateSprite() {
    return [
      [3,3,3,3,3,3,3,3,3,3,3,3],
      [3,1,1,1,1,1,1,1,1,1,1,3],
      [3,2,2,2,2,2,2,2,2,2,2,3],
      [3,1,1,1,1,1,1,1,1,1,1,3],
      [3,2,2,2,2,2,2,2,2,2,2,3],
      [3,1,1,1,1,1,1,1,1,1,1,3],
      [3,2,2,2,2,2,2,2,2,2,2,3],
      [3,1,1,1,1,1,1,1,1,1,1,3],
      [3,2,2,2,2,2,2,2,2,2,2,3],
      [3,1,1,1,1,1,1,1,1,1,1,3],
      [3,2,2,2,2,2,2,2,2,2,2,3],
      [3,3,3,3,3,3,3,3,3,3,3,3]
    ];
  }

  function cratePalette() {
    return {
      1: '#c68b4a', // base
      2: '#a86d2f', // plank
      3: '#603813'  // outline
    };
  }

  function sendInput() {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: 'input', seq: seq++, ...input }));
  }

  function handleKey(e, down) {
    if (e.repeat) return;
    switch (e.key.toLowerCase()) {
      case 'w': input.up = down; break;
      case 's': input.down = down; break;
      case 'a': input.left = down; break;
      case 'd': input.right = down; break;
      default: return;
    }
    sendInput();
  }

  function loadList(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [...fallback];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [...fallback];
    } catch {
      return [...fallback];
    }
  }

  function saveList(key, list) {
    localStorage.setItem(key, JSON.stringify(list));
  }

  function currentUser() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.user);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setAuthUI() {
    const user = currentUser();
    if (logoutBtn) logoutBtn.classList.toggle('hidden', !user);
    navButtons.forEach(btn => {
      if (!btn.dataset.target) return;
      if (btn.dataset.target === 'login' || btn.dataset.target === 'signup') {
        btn.classList.toggle('hidden', !!user);
      } else {
        btn.classList.remove('hidden');
      }
    });
    if (user) {
      if (accountTag) accountTag.textContent = `Logged in as ${user.name} (@${user.user})`;
      if (displayName) {
        displayName.textContent = user.name;
        displayName.classList.remove('hidden');
      }
      if (nameInput) {
        nameInput.classList.add('hidden');
      }
    } else {
      if (accountTag) accountTag.textContent = 'Not logged in';
      if (displayName) displayName.classList.add('hidden');
      if (nameInput) {
        nameInput.classList.remove('hidden');
        nameInput.value = '';
      }
    }
  }

  function requireUser(messageEl) {
    const user = currentUser();
    if (!user) {
      if (messageEl) messageEl.textContent = '';
      showSection('login');
      return null;
    }
    return user;
  }

  function purchaseItem(kind, id, price, messageEl) {
    const user = requireUser(messageEl);
    if (!user) return;
    const list = kind === 'skin' ? unlockedSkins : unlockedAvatars;
    if (list.includes(id)) {
      if (messageEl) messageEl.textContent = '';
      equipItem(kind, id);
      renderShop();
      return;
    }
    // mock transaction
    list.push(id);
    saveList(kind === 'skin' ? STORAGE_KEYS.unlockedSkins : STORAGE_KEYS.unlockedAvatars, list);
    if (messageEl) messageEl.textContent = '';
    equipItem(kind, id);
    renderShop();
  }

  function equipItem(kind, id) {
    if (kind === 'skin') {
      selectedSkin = id;
      localStorage.setItem(STORAGE_KEYS.selectedSkin, id);
    } else {
      selectedAvatar = id;
      localStorage.setItem(STORAGE_KEYS.selectedAvatar, id);
    }
  }

  function renderShop() {
    // skins
    shopSkinsEl.innerHTML = skins.map(s => {
      const owned = unlockedSkins.includes(s.id);
      const active = selectedSkin === s.id;
      const label = owned ? (active ? 'Equipped' : 'Equip') : `Buy $${s.price.toFixed(2)}`;
      return `
        <div class="card shop-item">
          <div class="shop-row">
            <div style="display:flex;align-items:center;gap:10px;">
              <canvas class="preview" data-preview="skin" data-id="${s.id}" width="56" height="56"></canvas>
              <div>
                <div>${s.name}</div>
                <div class="price">${owned ? 'Owned' : '$' + s.price.toFixed(2)}</div>
              </div>
            </div>
            <div class="swatch ${active ? 'active' : ''}" data-kind="skin" data-id="${s.id}" style="background:${s.gradient};"></div>
          </div>
          <button class="ghost-btn" data-kind="skin" data-id="${s.id}">${label}</button>
        </div>
      `;
    }).join('');

    // avatars
    shopAvatarsEl.innerHTML = avatars.map(a => {
      const owned = unlockedAvatars.includes(a.id);
      const active = selectedAvatar === a.id;
      const label = owned ? (active ? 'Equipped' : 'Equip') : `Buy $${a.price.toFixed(2)}`;
      return `
        <div class="card shop-item">
          <div class="shop-row">
            <div style="display:flex;align-items:center;gap:10px;">
              <canvas class="preview" data-preview="avatar" data-id="${a.id}" width="56" height="56"></canvas>
              <div>
                <div>${a.name}</div>
                <div class="price">${owned ? 'Owned' : '$' + a.price.toFixed(2)}</div>
              </div>
            </div>
          </div>
          <button class="ghost-btn" data-kind="avatar" data-id="${a.id}">${label}</button>
        </div>
      `;
    }).join('');

    // attach handlers
    shopSkinsEl.querySelectorAll('button, .swatch').forEach(el => {
      el.onclick = () => {
        const id = el.getAttribute('data-id');
        if (!id) return;
        if (unlockedSkins.includes(id)) {
          equipItem('skin', id);
          renderShop();
        } else {
          purchaseItem('skin', id, findSkin(id).price, document.getElementById('status'));
        }
      };
    });
    shopAvatarsEl.querySelectorAll('button').forEach(el => {
      el.onclick = () => {
        const id = el.getAttribute('data-id');
        if (!id) return;
        if (unlockedAvatars.includes(id)) {
          equipItem('avatar', id);
          renderShop();
        } else {
          purchaseItem('avatar', id, findAvatar(id).price, document.getElementById('status'));
        }
      };
    });

    // preview draws
    shopSkinsEl.querySelectorAll('canvas[data-preview="skin"]').forEach(c => {
      const id = c.getAttribute('data-id');
      const palette = skinPalette(id, false);
      drawPreview(c, spriteForAvatar(selectedAvatar, false), palette);
    });
    shopAvatarsEl.querySelectorAll('canvas[data-preview="avatar"]').forEach(c => {
      const id = c.getAttribute('data-id');
      const map = spriteForAvatar(id, false);
      drawPreview(c, map, skinPalette(selectedSkin, false));
    });
  }

  function findSkin(id) {
    return skins.find(s => s.id === id) || skins[0];
  }
  function findAvatar(id) {
    return avatars.find(a => a.id === id) || avatars[0];
  }

  function drawPreview(canvasEl, map, palette) {
    const cctx = canvasEl.getContext('2d');
    cctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    const px = 3;
    const w = map[0].length * px;
    const h = map.length * px;
    const originX = (canvasEl.width - w) / 2;
    const originY = (canvasEl.height - h) / 2;
    map.forEach((row, r) => {
      [...row].forEach((cell, col) => {
        if (cell === '0') return;
        const color = cell === '1' ? palette[0] : palette[1];
        cctx.fillStyle = color;
        cctx.fillRect(originX + col * px, originY + r * px, px, px);
      });
    });
  }

  // Navigation
  function showSection(id) {
    sections.forEach(sec => sec.classList.toggle('active', sec.id === id));
  }
  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.target;
      showSection(target);
    });
  });
  if (homeLink) {
    homeLink.addEventListener('click', () => showSection('play'));
  }
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEYS.user);
      setAuthUI();
      setStatus('Logged out');
      showSection('login');
    });
  }

  // Auth (local mock)
  if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const username = document.getElementById('login-user').value.trim().toLowerCase();
      const pass = document.getElementById('login-pass').value;
      const user = currentUser();
      if (!user || user.user !== username || user.pass !== pass) {
        loginMsg.style.color = '#f87171';
        loginMsg.textContent = 'Invalid credentials or account not found.';
        return;
      }
      loginMsg.style.color = '#9fc7da';
      loginMsg.textContent = `Logged in as ${user.name}`;
      showSection('play');
      setAuthUI();
    });
  }

  if (signupForm) {
    signupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('signup-name').value.trim();
      const username = document.getElementById('signup-user').value.trim().toLowerCase();
      const pass = document.getElementById('signup-pass').value;
      if (!name || !username || !pass) {
        signupMsg.style.color = '#f87171';
        signupMsg.textContent = 'Fill all fields.';
        return;
      }
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify({ name, user: username, pass }));
      signupMsg.style.color = '#9fc7da';
      signupMsg.textContent = 'Account created. You can login now.';
      showSection('login');
      setAuthUI();
    });
  }

  function initDefaults() {
    // ensure defaults unlocked
    saveList(STORAGE_KEYS.unlockedSkins, Array.from(new Set(unlockedSkins.concat(defaultUnlockedSkins))));
    saveList(STORAGE_KEYS.unlockedAvatars, Array.from(new Set(unlockedAvatars.concat(defaultUnlockedAvatars))));
    renderShop();
  }

  joinBtn.onclick = connect;
  window.addEventListener('keydown', (e) => handleKey(e, true));
  window.addEventListener('keyup', (e) => handleKey(e, false));

  // keep sending inputs at ~15hz to reduce dropouts
  setInterval(sendInput, 66);

  initDefaults();
  setAuthUI();
})();
