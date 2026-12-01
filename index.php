<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>🎉 Lucky Draw</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700;800&family=Baloo+2:wght@600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css">
</head>
<body>

  <!-- Top bar -->
  <header class="topbar">
    <div class="brand">🎉 <span>Lucky Draw</span></div>
    <button id="settingsBtn" class="icon-btn" title="Settings" aria-label="Settings">
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="3"></circle>
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
      </svg>
    </button>
  </header>

  <main class="main">
    <div class="wheel-wrap">
      <div class="pointer"></div>
      <div class="wheel-shadow"></div>
      <canvas id="wheelCanvas" width="520" height="520"></canvas>
      <div class="hub" id="hub">🎯</div>
    </div>

    <button id="spinBtn" class="spin-btn">SPIN THE WHEEL</button>

    <div class="status" id="statusLine">Loading names…</div>

    <div class="winners-panel">
      <button id="toggleWinners" class="link-btn">Show winners history ▾</button>
      <div id="winnersList" class="winners-list hidden"></div>
    </div>
  </main>

  <!-- Settings modal -->
  <div id="settingsOverlay" class="overlay hidden">
    <div class="modal">
      <div class="modal-head">
        <h2>⚙️ Settings</h2>
        <button id="closeSettings" class="close-btn" aria-label="Close">✕</button>
      </div>
      <p class="modal-hint">Paste one name per line. Saving will <strong>replace</strong> the current list.</p>
      <textarea id="namesTextarea" rows="12" placeholder="Alice&#10;Bob&#10;Charlie&#10;..."></textarea>
      <div class="modal-footer">
        <span id="nameCount" class="name-count">0 names</span>
        <div class="modal-actions">
          <button id="cancelSettings" class="btn-secondary">Cancel</button>
          <button id="saveSettings" class="btn-primary">Save List</button>
        </div>
      </div>
      <div id="settingsMsg" class="settings-msg"></div>

      <hr class="divider">
      <div class="settings-section">
        <h3>🎡 Wheel Behavior</h3>
        <div class="field-row">
          <label for="spinDurationInput">Final spin duration (seconds)</label>
          <input type="number" id="spinDurationInput" min="3" max="30" step="1" value="15">
        </div>
        <div class="field-row">
          <label for="suspenseReselectsInput">Suspense reselects before final pick</label>
          <input type="number" id="suspenseReselectsInput" min="0" max="3" step="1" value="2">
        </div>
        <p class="field-hint">The wheel will slow down on a name, then spin again ("so close!") this many times before landing on the real winner. Set to 0 to disable. Saved automatically.</p>
      </div>

      <hr class="divider">
      <div class="danger-zone">
        <button id="restoreAllBtn" class="btn-secondary small">↺ Restore all past winners into list</button>
        <button id="resetWinnersBtn" class="btn-secondary small">🗑 Clear winners history</button>
      </div>
      <p class="field-hint">Every winner is also kept in a permanent archive on the server, so "Restore all" always works — even after clearing the history above.</p>
    </div>
  </div>

  <!-- Winner modal -->
  <div id="winnerOverlay" class="overlay hidden">
    <div class="winner-modal">
      <div class="confetti-burst" id="confettiBurst"></div>
      <div class="winner-label">🎉 WINNER 🎉</div>
      <div class="winner-name" id="winnerName">—</div>
      <button id="closeWinner" class="btn-primary">Awesome!</button>
    </div>
  </div>

  <script src="script.js"></script>
</body>
</html>
