/* ── State & Multi-Room Logic ──────────────────────── */
let rooms = [
  { id: 1, name: "Sala Principal", width: 6, length: 8, items: {}, wallWindows: {} }
];
let activeRoomId = 1;
let globalSun = 0;
let globalRegion = 'norte';
let currentTool = null;
let itemBeingMoved = null;

const btuPerItem = { person: 600, electronic: 600, server: 1500, desk: 0, sofa: 0, plant: 0 };
const BTU_PER_WINDOW = 800;

/* ── DOM refs ───────────────────────────────────── */
const $grid = document.getElementById('grid');
const $wallBack = document.getElementById('wallBack');
const $wallLeft = document.getElementById('wallLeft');
const $inWidth = document.getElementById('inWidth');
const $inLength = document.getElementById('inLength');
const $selSun = document.getElementById('selSun');
const $selRegion = document.getElementById('selRegion');
const $tip = document.getElementById('tip');
const $roomTabs = document.getElementById('roomTabs');
const $btnAddRoom = document.getElementById('btnAddRoom');
const $currentRoomName = document.getElementById('currentRoomName');

const $sysBtu = document.getElementById('sysBtu');
const $sysName = document.getElementById('sysName');
const $roomLabelBtu = document.getElementById('roomLabelBtu');
const $roomExactBtu = document.getElementById('roomExactBtu');
const $roomName = document.getElementById('roomName');

const $btnAiPitch = document.getElementById('btnAiPitch');
const $btnProductLink = document.getElementById('btnProductLink');
const $aiResponse = document.getElementById('aiResponse');
const $colorFloor = document.getElementById('colorFloor');
const $colorWall = document.getElementById('colorWall');
const $camRotate = document.getElementById('camRotate');
const $moveIndicator = document.getElementById('moveIndicator');
const $stageArea = document.getElementById('stageArea');

const $btnAudio = document.getElementById('btnAudio');
const $lblAudio = document.getElementById('lblAudio');
const $audioLofi = document.getElementById('audioLofi');

/* ── Audio Context ──────────────────────── */
let audioCtx;
let noiseNode;
let gainNode;
let audioState = 0; // 0 = Off, 1 = AC Sound, 2 = LoFi Music

function initACAudio() {
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const bufferSize = audioCtx.sampleRate * 2; 
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) { data[i] = Math.random() * 2 - 1; }
  noiseNode = audioCtx.createBufferSource();
  noiseNode.buffer = buffer;
  noiseNode.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 350;

  gainNode = audioCtx.createGain();
  gainNode.gain.value = 0.5;

  noiseNode.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  noiseNode.start();
}

function toggleAudio() {
  audioState = (audioState + 1) % 3;
  
  if (audioState === 1) {
    if (!audioCtx) initACAudio();
    else if(audioCtx.state === 'suspended') audioCtx.resume();
    gainNode.gain.value = 0.6; 
    $audioLofi.pause();
    
    $btnAudio.className = 'audio-btn playing';
    $btnAudio.innerHTML = '<span class="icon">❄️</span> <span id="lblAudio">Som: Ar Condicionado</span>';
    
  } else if (audioState === 2) {
    gainNode.gain.value = 0.08; 
    $audioLofi.volume = 0.6;
    $audioLofi.play().catch(e => console.log("Áudio bloqueado pelo browser"));
    
    $btnAudio.className = 'audio-btn playing lofi';
    $btnAudio.innerHTML = '<span class="icon">🎵</span> <span id="lblAudio">Som: Rádio Lo-Fi</span>';
    
  } else {
    if (audioCtx && audioCtx.state === 'running') audioCtx.suspend();
    $audioLofi.pause();
    
    $btnAudio.className = 'audio-btn';
    $btnAudio.innerHTML = '<span class="icon">🔇</span> <span id="lblAudio">Som Desligado</span>';
  }
}
$btnAudio.addEventListener('click', toggleAudio);

/* ── Camera & Colors ──────────────────────── */
$camRotate.addEventListener('input', e => {
  document.documentElement.style.setProperty('--cam-z', `${e.target.value}deg`);
});

function adjustColor(color, amount) {
  return '#' + color.replace(/^#/, '').replace(/../g, color => ('0'+Math.min(255, Math.max(0, parseInt(color, 16) + amount)).toString(16)).substr(-2));
}
$colorFloor.addEventListener('input', e => {
  const hex = e.target.value;
  document.documentElement.style.setProperty('--floor-dark', hex);
  document.documentElement.style.setProperty('--floor-light', adjustColor(hex, 15));
});
$colorWall.addEventListener('input', e => {
  const hex = e.target.value;
  document.documentElement.style.setProperty('--wall-color-1', hex);
  document.documentElement.style.setProperty('--wall-color-2', adjustColor(hex, -10));
});

/* ── Mouse Tracker ──────────────────────── */
document.addEventListener('mousemove', (e) => {
  if (itemBeingMoved) {
    $moveIndicator.style.left = e.clientX + 'px';
    $moveIndicator.style.top = e.clientY + 'px';
  }
});
function cancelMove() {
  if(itemBeingMoved) {
    getActiveRoom().items[`${itemBeingMoved.r}-${itemBeingMoved.c}`] = itemBeingMoved.type;
    itemBeingMoved = null;
    $moveIndicator.classList.remove('show');
    $stageArea.classList.remove('cursor-moving');
    buildGrid();
  }
}
document.addEventListener('keydown', (e) => { if(e.key === 'Escape') cancelMove(); });

/* ── Portfolio Info ──────────────────────── */
const portfolioInfo = [
  { cap: 12000, line: 'WindFree™ High Wall', url: 'https://www.samsung.com/br/air-conditioners/wall-mount/', pitch: 'O <b>WindFree™ High Wall</b> garante um arrefecimento ultrarrápido, mas a magia acontece quando a temperatura estabiliza: ele dispersa o ar através de milhares de microfuros, criando um ambiente perfeito sem aquela corrente de ar gelada.' },
  { cap: 18000, line: 'Cassette 1 Via (WindFree™)', url: 'https://www.samsung.com/br/system-air-conditioners/packed-multi-air-conditioner/bundle-1-way-windfree-cassette-inverter-air-conditioner-with-wifi-f-cac-018dn1dk/', pitch: 'O <b>Cassette de 1 Via WindFree™</b> é a escolha perfeita de design e eficiência. Ele encaixa perfeitamente em tetos falsos rasos, distribuindo o ar com uma lâmina otimizada, mantendo o seu ambiente corporativo com um aspeto totalmente limpo, sofisticado e livre de ventos desconfortáveis.' },
  { cap: 24000, line: 'Cassette 4 Vias', url: 'https://www.samsung.com/br/air-conditioners/cassette/', pitch: 'O <b>Cassette de 4 Vias</b> permite cobrir áreas maiores dividindo o fluxo de ar em 4 direções independentes. Se a sala estiver cheia, ele garante que ninguém fica com calor, mantendo a temperatura homogénea.' },
  { cap: 48000, line: 'Cassette 360 WindFree™', url: 'https://www.samsung.com/br/system-air-conditioners/ceiling-air-conditioner/bundle-360-windfree-cassette-inverter-air-conditioner-with-wifi-f-cac-036dn6dx/', pitch: 'O revolucionário <b>Cassette 360 WindFree™</b> não possui as tradicionais lâminas direcionais. O seu design circular único projeta o ar em todas as direções (360 graus) sem perdas de pressão, eliminando completamente as zonas quentes e frias da sua sala open-space. É verdadeiramente o topo de gama do conforto climático.' },
  { cap: 60000, line: 'Cassette 360 Alta Capacidade', url: 'https://www.samsung.com/br/business/air-conditioners/commercial/', pitch: 'Para cargas térmicas altíssimas como a desta sala, precisamos de potência bruta. O sistema <b>Cassette 360 de alta capacidade</b> atinge todos os cantos do espaço, garantindo que mesmo nos dias mais quentes do ano ou com os servidores no máximo, a temperatura nunca sobe.' },
];

/* ── Helpers ──────────────────────── */
function getActiveRoom() { return rooms.find(r => r.id === activeRoomId); }

function renderTabs() {
  $roomTabs.innerHTML = '';
  rooms.forEach((room) => {
    const btn = document.createElement('div');
    btn.className = `room-tab ${room.id === activeRoomId ? 'active' : ''}`;
    btn.innerHTML = `<span>${room.name}</span>`;
    
    if (rooms.length > 1) {
      const del = document.createElement('button');
      del.className = 'del-btn'; del.innerHTML = '×';
      del.onclick = (e) => {
        e.stopPropagation(); cancelMove();
        rooms = rooms.filter(r => r.id !== room.id);
        if (activeRoomId === room.id) activeRoomId = rooms[0].id;
        loadActiveRoom();
      };
      btn.appendChild(del);
    }
    btn.onclick = () => { cancelMove(); activeRoomId = room.id; loadActiveRoom(); };
    $roomTabs.appendChild(btn);
  });
}

$btnAddRoom.onclick = () => {
  cancelMove();
  const newId = Date.now();
  rooms.push({ id: newId, name: `Sala ${rooms.length + 1}`, width: 5, length: 6, items: {}, wallWindows: {} });
  activeRoomId = newId; loadActiveRoom();
};

function loadActiveRoom() {
  const room = getActiveRoom();
  $inWidth.value = room.width; $inLength.value = room.length;
  $currentRoomName.textContent = `da ${room.name}`;
  renderTabs(); buildGrid(); $aiResponse.classList.remove('show');
}

/* ── Sprite Logic ──────────────────────── */
function createSpriteItem(type, r, c) {
  const img = document.createElement('img');
  img.className = 'item-sprite sprite-' + type;
  const manSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 160"><defs><linearGradient id="sF" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#1e40af"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient><linearGradient id="sS" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#172554"/></linearGradient><linearGradient id="sk" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fcd34d"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs><path d="M 40 100 L 40 145 L 48 150 L 48 105 Z" fill="#0f172a" /><path d="M 52 105 L 52 150 L 60 145 L 60 100 Z" fill="#1e293b" /><path d="M 35 50 L 50 58 L 50 105 L 35 97 Z" fill="url(#sS)" /><path d="M 50 58 L 65 50 L 65 97 L 50 105 Z" fill="url(#sF)" /><path d="M 35 50 L 50 42 L 65 50 L 50 58 Z" fill="#3b82f6" /><path d="M 35 50 L 25 80 L 32 85 L 42 55 Z" fill="url(#sS)" /><path d="M 65 50 L 75 80 L 68 85 L 58 55 Z" fill="url(#sF)" /><circle cx="28" cy="83" r="4" fill="url(#sk)" /><circle cx="72" cy="83" r="4" fill="url(#sk)" /><circle cx="50" cy="25" r="14" fill="url(#sk)" /><path d="M 38 22 Q 50 -2 62 22 Q 58 30 50 20 Q 42 30 38 22 Z" fill="#020617" /><path d="M 50 58 L 52 75 L 50 80 L 48 75 Z" fill="#dc2626" /></svg>`;
  const womanSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 160"><defs><linearGradient id="skF" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#ef4444"/><stop offset="100%" stop-color="#b91c1c"/></linearGradient><linearGradient id="skS" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#dc2626"/><stop offset="100%" stop-color="#991b1b"/></linearGradient><linearGradient id="sk2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fed7aa"/><stop offset="100%" stop-color="#ea580c"/></linearGradient></defs><path d="M 43 115 L 43 150 L 47 155 L 47 120 Z" fill="url(#sk2)" /><path d="M 53 120 L 53 155 L 57 150 L 57 115 Z" fill="url(#sk2)" /><path d="M 35 90 L 50 98 L 50 125 L 35 117 Z" fill="url(#skS)" /><path d="M 50 98 L 65 90 L 65 117 L 50 125 Z" fill="url(#skF)" /><path d="M 35 50 L 50 58 L 50 90 L 35 82 Z" fill="#cbd5e1" /><path d="M 50 58 L 65 50 L 65 82 L 50 90 Z" fill="#e2e8f0" /><path d="M 35 50 L 50 42 L 65 50 L 50 58 Z" fill="#f8fafc" /><path d="M 35 50 L 25 80 L 32 85 L 42 55 Z" fill="#cbd5e1" /><path d="M 65 50 L 75 80 L 68 85 L 58 55 Z" fill="#e2e8f0" /><circle cx="28" cy="83" r="4" fill="url(#sk2)" /><circle cx="72" cy="83" r="4" fill="url(#sk2)" /><circle cx="50" cy="25" r="13" fill="url(#sk2)" /><path d="M 38 25 Q 50 -5 62 25 Q 65 35 55 25 Q 45 35 38 25 Z" fill="#9a3412" /></svg>`;
  const laptopSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M 20 75 L 50 90 L 80 75 L 50 60 Z" fill="#94a3b8" /><path d="M 20 75 L 50 90 L 50 93 L 20 78 Z" fill="#475569" /><path d="M 50 90 L 80 75 L 80 78 L 50 93 Z" fill="#334155" /><path d="M 30 73 L 50 83 L 70 73 L 50 63 Z" fill="#cbd5e1" /><path d="M 20 75 L 50 60 L 50 30 L 20 45 Z" fill="#1e293b" /><path d="M 22 72 L 48 59 L 48 33 L 22 46 Z" fill="#0ea5e9" /><path d="M 22 72 L 48 59 L 35 45 Z" fill="rgba(255,255,255,0.2)" /></svg>`;
  const deskSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M 25 50 L 25 90 L 30 92 L 30 52 Z" fill="#cbd5e1" /><path d="M 70 50 L 70 90 L 75 88 L 75 48 Z" fill="#cbd5e1" /><path d="M 10 50 L 50 30 L 90 50 L 50 70 Z" fill="#fef08a" /><path d="M 10 50 L 50 70 L 50 75 L 10 55 Z" fill="#eab308" /><path d="M 50 70 L 90 50 L 90 55 L 50 75 Z" fill="#ca8a04" /></svg>`;
  const sofaSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M 10 65 L 50 45 L 90 65 L 50 85 Z" fill="#b45309" /><path d="M 10 65 L 50 85 L 50 95 L 10 75 Z" fill="#78350f" /><path d="M 50 85 L 90 65 L 90 75 L 50 95 Z" fill="#92400e" /><path d="M 10 65 L 50 45 L 50 25 L 10 45 Z" fill="#d97706" /><path d="M 50 45 L 90 65 L 90 45 L 50 25 Z" fill="#b45309" /><path d="M 10 45 L 50 25 L 50 15 L 10 35 Z" fill="#f59e0b" /><path d="M 10 65 L 20 60 L 20 50 L 10 55 Z" fill="#f59e0b" /><path d="M 90 65 L 80 60 L 80 50 L 90 55 Z" fill="#f59e0b" /></svg>`;
  const plantSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><path d="M 40 85 L 60 75 L 60 100 L 40 110 Z" fill="#64748b" /><path d="M 40 85 L 60 75 L 50 70 L 30 80 Z" fill="#94a3b8" /><path d="M 40 110 L 60 100 L 60 105 L 40 115 Z" fill="#475569" /><path d="M 50 75 L 50 40" stroke="#451a03" stroke-width="3" /><circle cx="50" cy="35" r="22" fill="#22c55e" /><circle cx="45" cy="25" r="15" fill="#4ade80" /><circle cx="60" cy="40" r="18" fill="#16a34a" /></svg>`;
  const serverSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 160"><path d="M 20 40 L 50 25 L 80 40 L 50 55 Z" fill="#475569" /><path d="M 20 40 L 50 55 L 50 135 L 20 120 Z" fill="#0f172a" /><path d="M 50 55 L 80 40 L 80 120 L 50 135 Z" fill="#1e293b" /><circle cx="35" cy="65" r="2" fill="#22c55e" /><circle cx="40" cy="68" r="2" fill="#3b82f6" /><circle cx="35" cy="85" r="2" fill="#22c55e" /><circle cx="35" cy="105" r="2" fill="#ef4444" /></svg>`;

  let finalSVG = '';
  switch(type) {
    case 'person': finalSVG = ((r * 3 + c * 7) % 2 === 0) ? womanSVG : manSVG; break;
    case 'electronic': finalSVG = laptopSVG; break;
    case 'desk': finalSVG = deskSVG; break;
    case 'sofa': finalSVG = sofaSVG; break;
    case 'plant': finalSVG = plantSVG; break;
    case 'server': finalSVG = serverSVG; break;
  }
  img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(finalSVG);
  return img;
}

function createWindowElement() {
  const win = document.createElement('div');
  win.className = 'wall-window';
  const crossV = document.createElement('div');
  crossV.className = 'window-cross-v';
  win.appendChild(crossV);
  return win;
}

function renderACUnitVisual() {
  const oldAc = document.getElementById('acUnitVisual');
  if(oldAc) oldAc.remove();
  
  const room = getActiveRoom();
  let btu = (room.width * room.length * 600) + globalSun;
  Object.values(room.items).forEach(type => { btu += btuPerItem[type]; });
  btu += Object.keys(room.wallWindows).length * BTU_PER_WINDOW;
  
  if (btu > 0) {
    const acDiv = document.createElement('div');
    acDiv.id = 'acUnitVisual';
    acDiv.className = 'ac-unit-visual';
    acDiv.innerHTML = `
      <div class="ac-air-flow">
        <div class="ac-air-line"></div>
        <div class="ac-air-line"></div>
        <div class="ac-air-line"></div>
      </div>
    `;
    $wallBack.appendChild(acDiv);
  }
}

function buildWalls() {
  const room = getActiveRoom();
  $wallBack.innerHTML = '';
  for (let c = 0; c < room.width; c++) {
    const slot = document.createElement('div');
    slot.className = 'wall-slot';
    const key = `back-${c}`;
    if (room.wallWindows[key]) {
      slot.classList.add('has-window');
      slot.appendChild(createWindowElement());
    }
    slot.addEventListener('click', () => onWallSlotClick(key));
    slot.addEventListener('mouseenter', () => onWallSlotHover(key, slot));
    slot.addEventListener('mouseleave', () => $tip.classList.remove('show'));
    $wallBack.appendChild(slot);
  }

  $wallLeft.innerHTML = '';
  for (let r = 0; r < room.length; r++) {
    const slot = document.createElement('div');
    slot.className = 'wall-slot';
    const key = `left-${r}`;
    if (room.wallWindows[key]) {
      slot.classList.add('has-window');
      slot.appendChild(createWindowElement());
    }
    slot.addEventListener('click', () => onWallSlotClick(key));
    slot.addEventListener('mouseenter', () => onWallSlotHover(key, slot));
    slot.addEventListener('mouseleave', () => $tip.classList.remove('show'));
    $wallLeft.appendChild(slot);
  }
  
  renderACUnitVisual();
}

function onWallSlotClick(key) {
  const room = getActiveRoom();
  if (!currentTool || itemBeingMoved) return;
  if (currentTool === 'window') { room.wallWindows[key] = true; } 
  else if (currentTool === 'eraser') { delete room.wallWindows[key]; }
  buildWalls(); recalc();
}

function onWallSlotHover(key, slot) {
  if (itemBeingMoved) return;
  const room = getActiveRoom();
  if (!room.wallWindows[key]) { $tip.classList.remove('show'); return; }
  $tip.textContent = 'Janela na parede (+800 BTU)';
  const rect = slot.getBoundingClientRect();
  $tip.style.left = rect.left + rect.width / 2 - 80 + 'px';
  $tip.style.top  = rect.top - 40 + 'px';
  $tip.classList.add('show');
}

function buildGrid() {
  const room = getActiveRoom();
  $grid.innerHTML = '';
  $grid.style.setProperty('--grid-w', room.width);
  $grid.style.setProperty('--grid-l', room.length);
  $grid.style.width = `calc(var(--tile) * ${room.width})`;
  $grid.style.height = `calc(var(--tile) * ${room.length})`;

  Object.keys(room.items).forEach(k => {
    const [r, c] = k.split('-').map(Number);
    if (r >= room.length || c >= room.width) delete room.items[k];
  });
  Object.keys(room.wallWindows).forEach(k => {
    const [side, idx] = k.split('-');
    if (side === 'back' && Number(idx) >= room.width) delete room.wallWindows[k];
    if (side === 'left' && Number(idx) >= room.length) delete room.wallWindows[k];
  });

  for (let r = 0; r < room.length; r++) {
    for (let c = 0; c < room.width; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.classList.add((r + c) % 2 === 0 ? 'even' : 'odd');
      cell.dataset.r = r;
      cell.dataset.c = c;
      cell.style.top = `calc(var(--tile) * ${r})`;
      cell.style.left = `calc(var(--tile) * ${c})`;

      const key = `${r}-${c}`;
      if (room.items[key]) {
        cell.classList.add('occupied');
        cell.appendChild(createSpriteItem(room.items[key], r, c));
      } else if (itemBeingMoved && currentTool === 'move') {
        cell.addEventListener('mouseenter', () => cell.classList.add('drop-target'));
        cell.addEventListener('mouseleave', () => cell.classList.remove('drop-target'));
      }
      
      cell.addEventListener('click', onCellClick);
      cell.addEventListener('mouseenter', onCellHover);
      cell.addEventListener('mouseleave', () => $tip.classList.remove('show'));
      $grid.appendChild(cell);
    }
  }
  buildWalls();
  recalc();
}

function onCellClick(e) {
  const room = getActiveRoom();
  const r = +this.dataset.r;
  const c = +this.dataset.c;
  const key = `${r}-${c}`;

  if (!currentTool || currentTool === 'window') return;

  if (currentTool === 'move') {
    if (!itemBeingMoved) {
      if (room.items[key]) {
        itemBeingMoved = { type: room.items[key], r, c };
        delete room.items[key];
        $moveIndicator.innerHTML = `<span style="font-size:1.2rem">📦</span> A mover item... <br><span style="font-size:0.6rem; color:#f59e0b">Clique para soltar ou ESC para cancelar</span>`;
        $moveIndicator.classList.add('show');
        $stageArea.classList.add('cursor-moving');
        buildGrid();
      }
    } else {
      if (!room.items[key]) {
        room.items[key] = itemBeingMoved.type;
        itemBeingMoved = null;
        $moveIndicator.classList.remove('show');
        $stageArea.classList.remove('cursor-moving');
        buildGrid();
        $aiResponse.classList.remove('show');
      }
    }
    return;
  }

  if (itemBeingMoved) cancelMove();

  if (currentTool === 'eraser') { delete room.items[key]; } 
  else { room.items[key] = currentTool; }
  
  buildGrid();
  $aiResponse.classList.remove('show');
}

function onCellHover(e) {
  if (itemBeingMoved) return; 
  const room = getActiveRoom();
  const key = `${this.dataset.r}-${this.dataset.c}`;
  const item = room.items[key];
  if (!item) { $tip.classList.remove('show'); return; }
  
  const names = { person: 'Pessoa (+600 BTU)', electronic: 'Computador (+600 BTU)', server: 'Bastidor IT (+1500 BTU)', desk: 'Mesa (0 BTU)', sofa: 'Sofá (0 BTU)', plant: 'Planta (0 BTU)' };
  $tip.textContent = names[item];
  const rect = this.getBoundingClientRect();
  $tip.style.left = rect.left + rect.width / 2 - 60 + 'px';
  $tip.style.top  = rect.top - 40 + 'px';
  $tip.classList.add('show');
}

/* ── UI Eventos ──────────────────────── */
document.querySelectorAll('.tool-btn:not(#btnMove):not(#btnAiPitch)').forEach(btn => {
  btn.addEventListener('click', () => {
    cancelMove();
    const tool = btn.dataset.tool;
    if (currentTool === tool) { currentTool = null; btn.classList.remove('active'); return; }
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active', 'move-active'));
    currentTool = tool;
    btn.classList.add('active');
  });
});

document.getElementById('btnMove').addEventListener('click', function() {
  if (currentTool === 'move') { cancelMove(); currentTool = null; this.classList.remove('move-active'); return; }
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active', 'move-active'));
  currentTool = 'move';
  this.classList.add('move-active');
});

$inWidth.addEventListener('input', () => { getActiveRoom().width = clamp(+$inWidth.value, 1, 30); cancelMove(); buildGrid(); });
$inLength.addEventListener('input', () => { getActiveRoom().length = clamp(+$inLength.value, 1, 30); cancelMove(); buildGrid(); });
$selSun.addEventListener('change', () => { globalSun = +$selSun.value; recalc(); });
$selRegion.addEventListener('change', () => { globalRegion = $selRegion.value; recalc(); });

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

/* ── BTU Logic ──────────────────────── */
let currentInnerUnit = null;

function getEvaporatorObj(btu) {
  if (btu === 0) return { line: "Sem Carga / Apenas Decorativo", cap: 0, url: null };
  for(let i=0; i<portfolioInfo.length; i++) {
    if(btu <= portfolioInfo[i].cap) return portfolioInfo[i];
  }
  return { line: "Múltiplas Unidades Necessárias", cap: btu, url: null };
}

function getCondenserName(totalBtu, roomCount) {
  if (totalBtu === 0) return "---";
  if (roomCount === 1) {
    return totalBtu <= 36000 ? "Sistema Split Individual (1x1)" : "Sistema Comercial Individual";
  }
  if (totalBtu <= 40000) return "Multi Split (FJM - Free Joint Multi)";
  return "Sistema Comercial VRF (DVM S)";
}

function recalc() {
  let totalSystemBtu = 0;
  let activeRoomBtu = 0;

  rooms.forEach(room => {
    let roomBtu = (room.width * room.length * 600) + globalSun;
    Object.values(room.items).forEach(type => { roomBtu += btuPerItem[type]; });
    roomBtu += Object.keys(room.wallWindows).length * BTU_PER_WINDOW;
    
    totalSystemBtu += roomBtu;
    if (room.id === activeRoomId) activeRoomBtu = roomBtu;
  });

  $sysBtu.innerHTML = `${totalSystemBtu.toLocaleString('pt-PT')} <span style="font-size:.9rem">BTU</span>`;
  $sysName.textContent = getCondenserName(totalSystemBtu, rooms.length);

  const room = getActiveRoom();
  $roomLabelBtu.textContent = `UNIDADE INTERIOR (${room.name.toUpperCase()})`;
  $roomExactBtu.textContent = `Carga Térmica da Sala: ${activeRoomBtu.toLocaleString('pt-PT')} BTU`;
  
  currentInnerUnit = getEvaporatorObj(activeRoomBtu);
  $roomName.textContent = currentInnerUnit.line;
  
  if(currentInnerUnit.url) {
    $btnProductLink.href = currentInnerUnit.url;
    $btnProductLink.style.display = 'flex';
  } else {
    $btnProductLink.style.display = 'none';
  }
}

/* ── AI Pitch ──────────────────────── */
function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function getFinalPitchText() {
  const roomCount = rooms.length;
  let totalBtu = 0; let totalArea = 0; let hasServers = false;

  rooms.forEach(r => {
    totalArea += (r.width * r.length);
    let roomBtu = (r.width * r.length * 600) + globalSun;
    Object.values(r.items).forEach(type => { roomBtu += btuPerItem[type]; if(type === 'server') hasServers = true; });
    roomBtu += Object.keys(r.wallWindows).length * BTU_PER_WINDOW;
    totalBtu += roomBtu;
  });

  const condName = getCondenserName(totalBtu, roomCount);

  let pitch = `<b>Proposta de Climatização Integrada Samsung</b><br><br>`;
  pitch += `Para o seu projeto abrangendo <b>${roomCount} ambiente(s)</b> (Total: ${totalArea}m²), a solução mais eficiente é a instalação de um <b>${condName}</b>, dimensionado para ${totalBtu.toLocaleString('pt-PT')} BTUs. `;

  if (roomCount > 1) {
    pitch += `Este sistema centralizado liga várias unidades interiores a apenas um motor exterior, poupando espaço na fachada e reduzindo os custos de manutenção.<br><br>`;
  } else {
    pitch += `A nossa tecnologia Digital Inverter garante um arrefecimento ultrarrápido e consumo otimizado.<br><br>`;
  }

  if(currentInnerUnit && currentInnerUnit.pitch) {
    pitch += `<b>Foco na unidade desta sala:</b> ` + currentInnerUnit.pitch;
  }

  if (hasServers) {
    pitch += `<br><br><span style="color:#ef4444"><b>⚠️ Atenção IT:</b></span> Detetámos bastidores de servidor na planta. A nossa solução técnica acautela essa carga térmica crítica (1.500 BTUs p/ Rack), garantindo refrigeração contínua ao hardware da sua empresa.`;
  }

  return pitch;
}

$btnAiPitch.addEventListener('click', async () => {
  $btnAiPitch.disabled = true;
  $aiResponse.className = 'ai-box show';
  $aiResponse.innerHTML = '';

  const steps = [
    "A iniciar análise térmica do edifício...",
    `A verificar medições para ${rooms.length} sala(s)...`,
    "A injetar especificações técnicas do catálogo Samsung...",
    "A gerar argumento de venda personalizado..."
  ];

  try {
    for (let step of steps) {
      $aiResponse.innerHTML = `<div class="ai-step">▶ ${step}</div>`;
      await sleep(700); 
    }
    const finalHtml = getFinalPitchText();
    $aiResponse.innerHTML = `<div class="ai-final-text">${finalHtml}</div>`;
  } catch (error) {
    $aiResponse.innerHTML = '<span style="color:#ef4444">⚠️ Ocorreu um erro. Tente novamente.</span>';
  } finally {
    $btnAiPitch.disabled = false;
  }
});

/* ── Init ──────────────────────── */
buildGrid();
