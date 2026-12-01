/* =========================================================================
   Lucky Draw — front-end logic
   =========================================================================
   Notes on the JSON parsing safety:
   Every server call goes through apiCall(), which:
     1. Reads the response as raw TEXT first (never response.json() directly)
     2. Tries JSON.parse() inside its own try/catch
     3. If parsing fails, shows a friendly error instead of throwing an
        uncaught SyntaxError, and logs the raw server response to the
        console so it's easy to see what actually came back (e.g. a PHP
        warning, a 404 page, etc.)
   ========================================================================= */

const PALETTE = [
  '#F107A3', '#7B2FF7', '#2196F3', '#22C55E',
  '#FFD400', '#FF9D00', '#EF4444', '#14B8A6',
  '#A855F7', '#F59E0B', '#3B82F6', '#10B981'
];

const canvas = document.getElementById('wheelCanvas');
const ctx = canvas.getContext('2d');

let names = [];              // current active names
let currentRotation = 0;     // accumulated rotation in degrees
let spinning = false;
let audioCtx = null;

const spinBtn = document.getElementById('spinBtn');
const statusLine = document.getElementById('statusLine');

/* ---------------------------------------------------------------------
   Safe API helper
   --------------------------------------------------------------------- */
async function apiCall(action, params = {}) {
  const formData = new FormData();
  formData.append('action', action);
  for (const key in params) formData.append(key, params[key]);

  let res;
  try {
    res = await fetch('api.php', { method: 'POST', body: formData });
  } catch (networkErr) {
    throw new Error('Could not reach the server. Check your connection or that api.php is deployed.');
  }

  const rawText = await res.text();

  let data;
  try {
    data = JSON.parse(rawText);
  } catch (parseErr) {
    console.error('Server did not return valid JSON. Raw response was:\n', rawText);
    throw new Error(
      'The server returned an unexpected response instead of JSON. ' +
      'This usually means a PHP error occurred — check your browser console ' +
      'and your server error log for details.'
    );
  }

  if (!res.ok || data.success === false) {
    throw new Error(data.error || `Server error (HTTP ${res.status})`);
  }

  return data;
}

/* ---------------------------------------------------------------------
   Wheel drawing
   --------------------------------------------------------------------- */
function sizeCanvasForDPR() {
  const dpr = window.devicePixelRatio || 1;
  const cssSize = canvas.clientWidth || 520;
  canvas.width = cssSize * dpr;
  canvas.height = cssSize * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return cssSize;
}

function drawWheel(rotationDeg = 0) {
  const size = sizeCanvasForDPR();
  const radius = size / 2 - 6;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  if (names.length === 0) {
    ctx.save();
    ctx.fillStyle = '#f1e9ff';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7b2ff7';
    ctx.font = '600 18px Poppins, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Add names via ⚙️ settings', cx, cy);
    ctx.restore();
    return;
  }

  const segAngle = 360 / names.length;
  const fontSize = names.length > 24 ? 11 : names.length > 14 ? 13 : names.length > 8 ? 16 : 19;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);

  names.forEach((name, i) => {
    // -90deg offset so segment 0 starts at the top (12 o'clock)
    const start = ((i * segAngle - 90) * Math.PI) / 180;
    const end = (((i + 1) * segAngle - 90) * Math.PI) / 180;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, start, end);
    ctx.closePath();
    ctx.fillStyle = PALETTE[i % PALETTE.length];
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // label
    ctx.save();
    ctx.rotate(start + (end - start) / 2);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${fontSize}px Poppins, sans-serif`;
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 3;
    let label = name;
    const maxChars = names.length > 20 ? 12 : 18;
    if (label.length > maxChars) label = label.slice(0, maxChars - 1) + '…';
    ctx.fillText(label, radius - 16, 0);
    ctx.restore();
  });

  ctx.restore();
}

/* ---------------------------------------------------------------------
   Sound — synthesized with the Web Audio API (no external files needed)
   --------------------------------------------------------------------- */
let noiseBuffer = null;

function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  if (!noiseBuffer) noiseBuffer = createNoiseBuffer();
}

// A short buffer of white noise we reuse for both the clacks and the whoosh.
function createNoiseBuffer() {
  const length = audioCtx.sampleRate * 1; // 1 second, looped for the whoosh
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

// The "clack" of the pointer flicking past each wooden peg on the wheel.
function playTick() {
  if (!audioCtx || !noiseBuffer) return;
  const t = audioCtx.currentTime;

  // Sharp filtered-noise click
  const noiseSrc = audioCtx.createBufferSource();
  noiseSrc.buffer = noiseBuffer;
  const bandpass = audioCtx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.value = 1700 + Math.random() * 500;
  bandpass.Q.value = 1.1;
  const noiseGain = audioCtx.createGain();
  noiseGain.gain.setValueAtTime(0.4, t);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
  noiseSrc.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(audioCtx.destination);
  noiseSrc.start(t);
  noiseSrc.stop(t + 0.05);

  // Low "thock" body underneath the click for physical weight
  const osc = audioCtx.createOscillator();
  const oscGain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(200 + Math.random() * 40, t);
  oscGain.gain.setValueAtTime(0.1, t);
  oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  osc.connect(oscGain);
  oscGain.connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + 0.06);
}

// A rising-then-falling "whoosh" bed that runs underneath the ticks for
// the whole spin, mirroring how fast the wheel is actually moving.
function playWhoosh(durationMs) {
  if (!audioCtx || !noiseBuffer) return;
  const dur = durationMs / 1000;
  const t = audioCtx.currentTime;

  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;

  const lowpass = audioCtx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.Q.value = 0.7;
  // Bright/fast at the start, muffled as the wheel slows down
  lowpass.frequency.setValueAtTime(2400, t);
  lowpass.frequency.exponentialRampToValueAtTime(220, t + dur);

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.16, t + 0.3);
  gain.gain.setValueAtTime(0.16, t + Math.max(dur - 0.6, 0.3));
  gain.gain.linearRampToValueAtTime(0.0001, t + dur);

  src.connect(lowpass);
  lowpass.connect(gain);
  gain.connect(audioCtx.destination);

  src.start(t);
  src.stop(t + dur + 0.1);
}

function playWinFanfare() {
  if (!audioCtx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C E G C
  notes.forEach((freq, i) => {
    const t = audioCtx.currentTime + i * 0.13;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  });
}

/* ---------------------------------------------------------------------
   Spin logic
   --------------------------------------------------------------------- */
function easeOutQuint(x) {
  return 1 - Math.pow(1 - x, 5);
}
function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Computes the absolute rotation value needed so that `index` ends up
// under the pointer (top), continuing forward from `fromRotation`.
function computeTargetRotation(fromRotation, index, segAngle, extraSpins) {
  const jitter = (Math.random() - 0.5) * segAngle * 0.7;
  const desiredMod = (((-(index * segAngle + segAngle / 2 + jitter)) % 360) + 360) % 360;
  const currentMod = ((fromRotation % 360) + 360) % 360;
  let delta = desiredMod - currentMod;
  if (delta < 0) delta += 360;
  return fromRotation + extraSpins * 360 + delta;
}

// Animates one leg of the spin (rotation -> rotation) and resolves with
// the final rotation once done. Ticks fire whenever a segment boundary
// is crossed, tracked across legs via the shared tickTracker object.
function animatePhase(fromRotation, toRotation, durationMs, easingFn, tickTracker) {
  return new Promise((resolve) => {
    const segAngle = 360 / names.length;
    const startTime = performance.now();
    function frame(now) {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / durationMs, 1);
      const eased = easingFn(t);
      const rotation = fromRotation + (toRotation - fromRotation) * eased;

      drawWheel(rotation);

      const segIndex = Math.floor((((rotation % 360) + 360) % 360) / segAngle);
      if (segIndex !== tickTracker.last) {
        playTick();
        tickTracker.last = segIndex;
      }

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        resolve(rotation);
      }
    }
    requestAnimationFrame(frame);
  });
}

async function spin() {
  if (spinning || names.length === 0) return;
  spinning = true;
  spinBtn.disabled = true;
  ensureAudio();

  const settings = loadSettings();
  const segAngle = 360 / names.length;
  const winnerIndex = Math.floor(Math.random() * names.length);

  // Clamp reselects to something that actually makes sense for the list size.
  const maxReselects = Math.max(0, names.length - 1);
  const reselectCount = Math.min(settings.suspenseReselects, maxReselects, 3);

  // Pick decoy ("almost winner") indices — different from each other and
  // from the real winner, purely for suspense. The real winner was already
  // decided above, so this never affects fairness.
  const decoyIndices = [];
  let lastPick = winnerIndex;
  for (let i = 0; i < reselectCount; i++) {
    let candidate = winnerIndex;
    let attempts = 0;
    while ((candidate === lastPick || candidate === winnerIndex) && attempts < 20) {
      candidate = Math.floor(Math.random() * names.length);
      attempts++;
    }
    decoyIndices.push(candidate);
    lastPick = candidate;
  }

  const finalDurationMs = Math.max(3, settings.spinSeconds || 15) * 1000;
  const decoyDurationMs = 2200;
  const finalExtraSpins = Math.max(4, Math.round(finalDurationMs / 2500));
  const decoyExtraSpins = 2;

  const tickTracker = { last: Math.floor((((currentRotation % 360) + 360) % 360) / segAngle) };

  // Suspense legs: spin, slow down near a name, pause a beat, then go again.
  for (let i = 0; i < decoyIndices.length; i++) {
    statusLine.textContent = i === 0 ? 'Spinning… 🍀' : 'So close… spinning again! 😮';
    const target = computeTargetRotation(currentRotation, decoyIndices[i], segAngle, decoyExtraSpins);
    playWhoosh(decoyDurationMs);
    currentRotation = await animatePhase(currentRotation, target, decoyDurationMs, easeInOutCubic, tickTracker);
    await sleep(280);
  }

  // The real, final spin — long deceleration for maximum suspense.
  statusLine.textContent = decoyIndices.length ? 'Here we go for real… 🎯' : 'Spinning… good luck! 🍀';
  const finalTarget = computeTargetRotation(currentRotation, winnerIndex, segAngle, finalExtraSpins);
  playWhoosh(finalDurationMs);
  currentRotation = await animatePhase(currentRotation, finalTarget, finalDurationMs, easeOutQuint, tickTracker);

  spinning = false;
  onSpinComplete(winnerIndex);
}

async function onSpinComplete(winnerIndex) {
  const winnerName = names[winnerIndex];
  playWinFanfare();
  showWinnerModal(winnerName);

  try {
    const data = await apiCall('pick_winner', { winner: winnerName });
    names = data.names;
  } catch (err) {
    // Even if saving fails server-side, keep the UI usable — remove locally
    // and surface the error so the user knows to check permissions.
    names = names.filter((n) => n !== winnerName);
    statusLine.textContent = '⚠️ ' + err.message;
  }

  drawWheel(currentRotation);
  updateStatusAfterSpin();
  spinBtn.disabled = names.length === 0;
  refreshWinnersList();
}

function updateStatusAfterSpin() {
  if (names.length === 0) {
    statusLine.textContent = 'All names have been drawn! 🎊 Add more via settings.';
  } else {
    statusLine.textContent = `${names.length} name${names.length === 1 ? '' : 's'} remaining.`;
  }
}

/* ---------------------------------------------------------------------
   Winner modal + confetti
   --------------------------------------------------------------------- */
const winnerOverlay = document.getElementById('winnerOverlay');
const winnerNameEl = document.getElementById('winnerName');
const confettiBurst = document.getElementById('confettiBurst');

function showWinnerModal(name) {
  winnerNameEl.textContent = name;
  spawnConfetti();
  winnerOverlay.classList.remove('hidden');
}

function spawnConfetti() {
  confettiBurst.innerHTML = '';
  const colors = PALETTE;
  for (let i = 0; i < 60; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + '%';
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDuration = 1.6 + Math.random() * 1.4 + 's';
    piece.style.animationDelay = Math.random() * 0.4 + 's';
    piece.style.transform = `rotate(${Math.random() * 360}deg)`;
    confettiBurst.appendChild(piece);
  }
}

document.getElementById('closeWinner').addEventListener('click', () => {
  winnerOverlay.classList.add('hidden');
});

/* ---------------------------------------------------------------------
   Wheel-behavior settings (spin duration / suspense reselects)
   Stored in localStorage — this is a per-browser display preference,
   not draw data, so it doesn't need to live in the text files on the
   server.
   --------------------------------------------------------------------- */
const WHEEL_SETTINGS_KEY = 'luckyDrawWheelSettings';
const DEFAULT_WHEEL_SETTINGS = { spinSeconds: 15, suspenseReselects: 2 };

function loadSettings() {
  try {
    const raw = localStorage.getItem(WHEEL_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_WHEEL_SETTINGS };
    const parsed = JSON.parse(raw);
    const spinSeconds = Number(parsed.spinSeconds);
    const suspenseReselects = Number(parsed.suspenseReselects);
    return {
      spinSeconds: Number.isFinite(spinSeconds) ? Math.min(30, Math.max(3, spinSeconds)) : DEFAULT_WHEEL_SETTINGS.spinSeconds,
      suspenseReselects: Number.isFinite(suspenseReselects) ? Math.min(3, Math.max(0, suspenseReselects)) : DEFAULT_WHEEL_SETTINGS.suspenseReselects,
    };
  } catch (e) {
    return { ...DEFAULT_WHEEL_SETTINGS };
  }
}

function persistSettings(settings) {
  try {
    localStorage.setItem(WHEEL_SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {
    // Storage might be unavailable (e.g. private browsing) — safe to ignore,
    // defaults will just be used again next time.
  }
}

/* ---------------------------------------------------------------------
   Settings modal
   --------------------------------------------------------------------- */
const settingsOverlay = document.getElementById('settingsOverlay');
const settingsBtn = document.getElementById('settingsBtn');
const closeSettingsBtn = document.getElementById('closeSettings');
const cancelSettingsBtn = document.getElementById('cancelSettings');
const saveSettingsBtn = document.getElementById('saveSettings');
const namesTextarea = document.getElementById('namesTextarea');
const nameCountEl = document.getElementById('nameCount');
const settingsMsg = document.getElementById('settingsMsg');
const spinDurationInput = document.getElementById('spinDurationInput');
const suspenseReselectsInput = document.getElementById('suspenseReselectsInput');

function readWheelBehaviorInputs() {
  const spinSeconds = Math.min(30, Math.max(3, Number(spinDurationInput.value) || DEFAULT_WHEEL_SETTINGS.spinSeconds));
  const suspenseReselects = Math.min(3, Math.max(0, Number(suspenseReselectsInput.value) || 0));
  spinDurationInput.value = spinSeconds;
  suspenseReselectsInput.value = suspenseReselects;
  return { spinSeconds, suspenseReselects };
}

// Save immediately whenever these change — no separate button needed.
[spinDurationInput, suspenseReselectsInput].forEach((el) => {
  el.addEventListener('change', () => {
    persistSettings(readWheelBehaviorInputs());
  });
});

function countLines() {
  const lines = namesTextarea.value.split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
  nameCountEl.textContent = `${lines.length} name${lines.length === 1 ? '' : 's'}`;
}
namesTextarea.addEventListener('input', countLines);

async function openSettings() {
  settingsMsg.textContent = '';
  settingsMsg.className = 'settings-msg';

  const wheelSettings = loadSettings();
  spinDurationInput.value = wheelSettings.spinSeconds;
  suspenseReselectsInput.value = wheelSettings.suspenseReselects;

  try {
    const data = await apiCall('get_names');
    namesTextarea.value = data.names.join('\n');
  } catch (err) {
    namesTextarea.value = names.join('\n');
    settingsMsg.textContent = '⚠️ ' + err.message;
    settingsMsg.className = 'settings-msg error';
  }
  countLines();
  settingsOverlay.classList.remove('hidden');
}

settingsBtn.addEventListener('click', openSettings);
closeSettingsBtn.addEventListener('click', () => settingsOverlay.classList.add('hidden'));
cancelSettingsBtn.addEventListener('click', () => settingsOverlay.classList.add('hidden'));

saveSettingsBtn.addEventListener('click', async () => {
  settingsMsg.textContent = 'Saving…';
  settingsMsg.className = 'settings-msg';
  saveSettingsBtn.disabled = true;
  try {
    const data = await apiCall('save_names', { names: namesTextarea.value });
    names = data.names;
    currentRotation = 0;
    drawWheel(currentRotation);
    updateStatusAfterSpin();
    spinBtn.disabled = names.length === 0;
    settingsMsg.textContent = '✅ Saved!';
    settingsMsg.className = 'settings-msg ok';
    setTimeout(() => settingsOverlay.classList.add('hidden'), 600);
  } catch (err) {
    settingsMsg.textContent = '⚠️ ' + err.message;
    settingsMsg.className = 'settings-msg error';
  } finally {
    saveSettingsBtn.disabled = false;
  }
});

document.getElementById('restoreAllBtn').addEventListener('click', async () => {
  if (!confirm('Restore all past winners back into the wheel?')) return;
  try {
    const data = await apiCall('restore_all');
    names = data.names;
    namesTextarea.value = names.join('\n');
    countLines();
    drawWheel(currentRotation);
    updateStatusAfterSpin();
    spinBtn.disabled = names.length === 0;
    refreshWinnersList();
    settingsMsg.textContent = '✅ Restored!';
    settingsMsg.className = 'settings-msg ok';
  } catch (err) {
    settingsMsg.textContent = '⚠️ ' + err.message;
    settingsMsg.className = 'settings-msg error';
  }
});

document.getElementById('resetWinnersBtn').addEventListener('click', async () => {
  if (!confirm('Clear the winners history log? (This does not affect the current wheel names.)')) return;
  try {
    await apiCall('reset_winners');
    refreshWinnersList();
    settingsMsg.textContent = '✅ Winners history cleared.';
    settingsMsg.className = 'settings-msg ok';
  } catch (err) {
    settingsMsg.textContent = '⚠️ ' + err.message;
    settingsMsg.className = 'settings-msg error';
  }
});

/* ---------------------------------------------------------------------
   Winners history panel
   --------------------------------------------------------------------- */
const toggleWinnersBtn = document.getElementById('toggleWinners');
const winnersListEl = document.getElementById('winnersList');

toggleWinnersBtn.addEventListener('click', async () => {
  const isHidden = winnersListEl.classList.contains('hidden');
  if (isHidden) {
    await refreshWinnersList();
    winnersListEl.classList.remove('hidden');
    toggleWinnersBtn.textContent = 'Hide winners history ▴';
  } else {
    winnersListEl.classList.add('hidden');
    toggleWinnersBtn.textContent = 'Show winners history ▾';
  }
});

async function refreshWinnersList() {
  try {
    const data = await apiCall('get_winners');
    if (!data.winners || data.winners.length === 0) {
      winnersListEl.innerHTML = '<div class="winners-empty">No winners drawn yet.</div>';
      return;
    }
    const items = data.winners
      .slice()
      .reverse()
      .map((line) => {
        const [name, when] = line.split('|').map((s) => s.trim());
        return `<li>${escapeHtml(name)} <small style="color:#999; font-weight:400;">— ${escapeHtml(when || '')}</small></li>`;
      })
      .join('');
    winnersListEl.innerHTML = `<ol>${items}</ol>`;
  } catch (err) {
    winnersListEl.innerHTML = `<div class="winners-empty">⚠️ ${escapeHtml(err.message)}</div>`;
  }
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/* ---------------------------------------------------------------------
   Init
   --------------------------------------------------------------------- */
spinBtn.addEventListener('click', spin);
window.addEventListener('resize', () => drawWheel(currentRotation));

async function init() {
  try {
    const data = await apiCall('get_names');
    names = data.names;
    updateStatusAfterSpin();
  } catch (err) {
    names = [];
    statusLine.textContent = '⚠️ ' + err.message;
  }
  drawWheel(currentRotation);
  spinBtn.disabled = names.length === 0;
}

init();
