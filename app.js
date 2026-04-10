// ─── State ───────────────────────────────────────────────────────────
const State = { IDLE: 'idle', WORK: 'work', REST: 'rest' };

let phase = State.IDLE;
let secondsLeft = 0;
let round = 0;
let timerInterval = null;
let phaseEndTime = 0;       // absolute timestamp when current phase ends
let audioCtx = null;
let wakeLock = null;

// ─── DOM refs ────────────────────────────────────────────────────────
const elPhase     = document.getElementById('phase');
const elCountdown = document.getElementById('countdown');
const elRound     = document.getElementById('round');
const btnStart    = document.getElementById('btn-start');
const btnStop     = document.getElementById('btn-stop');
const btnReset    = document.getElementById('btn-reset');
const settingsToggle = document.getElementById('settings-toggle');
const settingsPanel  = document.getElementById('settings');
const inputWork   = document.getElementById('input-work');
const inputRest   = document.getElementById('input-rest');

// ─── Settings ────────────────────────────────────────────────────────
function getWorkSeconds() {
  return Math.max(1, parseInt(inputWork.value, 10) || 45);
}

function getRestSeconds() {
  return Math.max(1, parseInt(inputRest.value, 10) || 10);
}

function loadSettings() {
  const saved = localStorage.getItem('olivier-settings');
  if (saved) {
    const s = JSON.parse(saved);
    inputWork.value = s.work ?? 45;
    inputRest.value = s.rest ?? 10;
  }
}

function saveSettings() {
  localStorage.setItem('olivier-settings', JSON.stringify({
    work: getWorkSeconds(),
    rest: getRestSeconds()
  }));
}

inputWork.addEventListener('change', saveSettings);
inputRest.addEventListener('change', saveSettings);

// ─── Audio ───────────────────────────────────────────────────────────
function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function playDing() {
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const now = audioCtx.currentTime;

  // Play 3 bright chime strikes for a clear, audible ding
  const freqs = [880, 1108, 1320];
  const delays = [0, 0.12, 0.24];

  freqs.forEach((freq, i) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + delays[i]);
    gain.gain.setValueAtTime(1.0, now + delays[i]);
    gain.gain.exponentialRampToValueAtTime(0.01, now + delays[i] + 1.0);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + delays[i]);
    osc.stop(now + delays[i] + 1.0);
  });
}

// ─── Wake Lock ───────────────────────────────────────────────────────
async function requestWakeLock() {
  if ('wakeLock' in navigator) {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (_) { /* non-critical */ }
  }
}

function releaseWakeLock() {
  if (wakeLock) {
    wakeLock.release();
    wakeLock = null;
  }
}

// Re-acquire wake lock when tab becomes visible again
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && phase !== State.IDLE) {
    requestWakeLock();
  }
});

// ─── Display ─────────────────────────────────────────────────────────
function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m > 0) {
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  return String(s);
}

function render() {
  elPhase.textContent = phase === State.IDLE ? 'Ready' : phase === State.WORK ? 'Work' : 'Rest';
  elPhase.className = phase;
  elCountdown.textContent = formatTime(secondsLeft);
  elCountdown.className = phase;
  elRound.textContent = round > 0 ? `Round ${round}` : '';

  btnStart.disabled = phase !== State.IDLE;
  btnStop.disabled = phase === State.IDLE;
  btnReset.disabled = phase === State.IDLE && round === 0;
}

// ─── Timer engine ────────────────────────────────────────────────────
function startPhase(newPhase) {
  phase = newPhase;

  if (newPhase === State.WORK) {
    round++;
    secondsLeft = getWorkSeconds();
  } else {
    secondsLeft = getRestSeconds();
  }

  phaseEndTime = Date.now() + secondsLeft * 1000;
  render();
}

function tick() {
  const remaining = Math.round((phaseEndTime - Date.now()) / 1000);

  if (remaining <= 0) {
    // Phase complete — ding and switch
    playDing();

    if (phase === State.WORK) {
      startPhase(State.REST);
    } else {
      startPhase(State.WORK);
    }
  } else {
    secondsLeft = remaining;
    render();
  }
}

// ─── Controls ────────────────────────────────────────────────────────
function start() {
  ensureAudio();
  requestWakeLock();
  startPhase(State.WORK);
  timerInterval = setInterval(tick, 200); // tick frequently for accuracy
}

function stop() {
  clearInterval(timerInterval);
  timerInterval = null;
  phase = State.IDLE;
  secondsLeft = 0;
  releaseWakeLock();
  render();
}

function reset() {
  stop();
  round = 0;
  render();
}

btnStart.addEventListener('click', start);
btnStop.addEventListener('click', stop);
btnReset.addEventListener('click', reset);

settingsToggle.addEventListener('click', () => {
  settingsPanel.classList.toggle('open');
  settingsToggle.textContent = settingsPanel.classList.contains('open') ? 'Hide Settings' : 'Settings';
});

// ─── Init ────────────────────────────────────────────────────────────
loadSettings();
render();
