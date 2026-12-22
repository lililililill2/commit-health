const api = window.widgetAPI;

// 점수 구간마다 구슬의 빛이 바뀐다. Commit Health 컨디션 바처럼 진한 파랑에서
// 밝은 하늘색으로 밝아진다.
const MOOD_STEPS = [
  { glow: '#3a6f96', glowSize: 30, glowSpread: 6 },
  { glow: '#4a8fbf', glowSize: 37, glowSpread: 7 },
  { glow: '#5fb4e6', glowSize: 44, glowSpread: 9 },
  { glow: '#7fcdf2', glowSize: 52, glowSpread: 11 },
  { glow: '#a6e6ff', glowSize: 62, glowSpread: 14 },
];
const stepOf = (score) => MOOD_STEPS[Math.min(4, Math.floor(score / 20))];

function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const $ = (id) => document.getElementById(id);
const appEl = $('app');
const views = {
  loading: $('loadingView'),
  auth: $('authView'),
  main: $('mainView'),
  settings: $('settingsView'),
};

let loggedIn = false;
let showingSettings = false;
let dayEndsAt = null;
let dirty = false;
let saving = false;

function show(name) {
  for (const [key, view] of Object.entries(views)) view.classList.toggle('hidden', key !== name);
}

function render() {
  $('logoutBtn').classList.toggle('hidden', !loggedIn);
  $('lockBtn').classList.toggle('hidden', !loggedIn || showingSettings);
  if (showingSettings) return show('settings');
  show(loggedIn ? 'main' : 'auth');
}

function applyServer(state) {
  const badge = $('serverBadge');
  badge.textContent = state.server === 'production' ? '' : state.serverLabel;
  badge.classList.toggle('hidden', state.server === 'production');
  $('serverSelect').value = state.server;
}

// ---- 창 조작 ----
$('minimizeBtn').addEventListener('click', () => api.minimizeWidget());
$('closeBtn').addEventListener('click', () => api.closeWidget());
$('title').addEventListener('click', () => api.openSite());

// ---- 잠금 모드: 구슬과 한마디만 남기고 창 전체를 끌어 옮길 수 있다 ----
function setLockMode(locked) {
  appEl.classList.toggle('lock-mode', locked);
  $('noteInput').readOnly = locked;
  api.setLockMode(locked);
}
$('lockBtn').addEventListener('click', () => setLockMode(true));
$('unlockBtn').addEventListener('click', () => setLockMode(false));

// ---- 로그인 ----
function setAuthError(message) {
  $('authError').textContent = message || '';
}

function setWaiting(waiting) {
  $('browserIdle').classList.toggle('hidden', waiting);
  $('browserWaiting').classList.toggle('hidden', !waiting);
}

$('browserLoginBtn').addEventListener('click', async () => {
  setAuthError('');
  const result = await api.loginWithBrowser();
  if (result.ok) setWaiting(true);
  else setAuthError('브라우저 로그인을 시작하지 못했어요.');
});
$('reopenBtn').addEventListener('click', () => api.reopenBrowser());
$('cancelLoginBtn').addEventListener('click', () => {
  api.cancelBrowserLogin();
  setWaiting(false);
});

$('codeForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.submitter;
  setAuthError('');
  button.disabled = true;
  const result = await api.loginWithCode($('codeInput').value);
  button.disabled = false;
  if (!result.ok) setAuthError(result.error);
});

$('codeInput').addEventListener('input', (event) => {
  const raw = event.target.value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  event.target.value = raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
});

api.onAuthChanged((state) => {
  loggedIn = state.loggedIn;
  applyServer(state);
  dirty = false;
  setWaiting(false);
  setAuthError('');
  $('codeInput').value = '';
  if (loggedIn) {
    showingSettings = false;
    loadCondition();
  } else {
    setLockMode(false);
  }
  render();
});
api.onAuthError((message) => {
  setWaiting(false);
  setAuthError(message);
});

$('logoutBtn').addEventListener('click', async () => {
  if (!window.confirm('위젯 연결을 해제할까요? 이미 남긴 기록은 그대로 있어요.')) return;
  await api.logout();
});

// ---- 컨디션 ----
function applyScore(score) {
  const step = stepOf(score);
  appEl.style.setProperty('--glow', step.glow);
  appEl.style.setProperty('--glow-soft', hexToRgba(step.glow, 0.35));
  $('moodOrb').style.setProperty('--glow-size', `${step.glowSize}px`);
  $('moodOrb').style.setProperty('--glow-spread', `${step.glowSpread}px`);
}

let statusTimer = null;
function setStatus(text, kind = '') {
  clearTimeout(statusTimer);
  const status = $('saveStatus');
  status.textContent = text;
  status.className = `status ${kind}`;
  if (text && kind !== 'error') statusTimer = setTimeout(() => (status.textContent = ''), 2500);
}

async function loadCondition() {
  const result = await api.getCondition();
  if (!result.ok) return setStatus(result.error, 'error');
  dayEndsAt = result.data.dayEndsAt;
  const condition = result.data.condition;
  // 입력 중인 값은 덮어쓰지 않는다.
  if (dirty) return;
  const score = condition ? condition.score : 50;
  $('scoreSlider').value = String(score);
  $('noteInput').value = (condition && condition.note) || '';
  applyScore(score);
}

async function save() {
  if (saving) return;
  saving = true;
  $('moodOrb').disabled = true;
  setStatus('저장 중…');
  const result = await api.saveCondition({
    score: Number($('scoreSlider').value),
    note: $('noteInput').value,
  });
  saving = false;
  $('moodOrb').disabled = false;
  if (!result.ok) return setStatus(result.error, 'error');
  dirty = false;
  dayEndsAt = result.data.dayEndsAt;
  setStatus('저장했어요!');
}

$('moodOrb').addEventListener('click', save);
$('scoreSlider').addEventListener('input', (event) => {
  dirty = true;
  applyScore(Number(event.target.value));
});
$('noteInput').addEventListener('input', () => {
  dirty = true;
});
$('noteInput').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.isComposing) save();
});

applyScore(50);

// 창을 다시 볼 때와 자정이 지났을 때 오늘 기록을 다시 불러온다.
api.onWindowFocus(() => {
  if (loggedIn && !showingSettings) loadCondition();
});
setInterval(() => {
  if (loggedIn && dayEndsAt && Date.now() >= Date.parse(dayEndsAt)) {
    dirty = false;
    loadCondition();
  }
}, 60_000);

// ---- 설정 ----
$('settingsBtn').addEventListener('click', () => {
  showingSettings = !showingSettings;
  render();
});
$('settingsBackBtn').addEventListener('click', () => {
  showingSettings = false;
  render();
});

$('serverSelect').addEventListener('change', (event) => {
  // 서버마다 계정과 기록이 따로라서, 바꾸면 그 서버의 연결 상태로 다시 그린다.
  api.setServer(event.target.value);
});

api.getAutoLaunch().then((enabled) => ($('autoLaunchToggle').checked = enabled));
$('autoLaunchToggle').addEventListener('change', (event) =>
  api.setAutoLaunch(event.target.checked),
);

api.getSettings().then(({ opacity, server, servers }) => {
  for (const item of servers) {
    const option = document.createElement('option');
    option.value = item.key;
    option.textContent = item.label;
    option.title = item.url;
    $('serverSelect').append(option);
  }
  $('serverSelect').value = server;
  $('opacitySlider').value = String(Math.round(opacity * 100));
  $('appBg').style.opacity = String(opacity);
});
$('opacitySlider').addEventListener('input', (event) => {
  const opacity = Number(event.target.value) / 100;
  $('appBg').style.opacity = String(opacity);
  api.setOpacity(opacity);
});

// ---- 시작 ----
api.authState().then((state) => {
  loggedIn = state.loggedIn;
  applyServer(state);
  render();
  if (loggedIn) loadCondition();
});
