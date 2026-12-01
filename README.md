# 🎉 Lucky Draw Winner Picker

A simple, colorful "wheel of fortune" style lucky draw picker.
Names are stored in a plain text file — **no database required**.

## Files

```
lucky-draw/
├── index.php     ← main page (open this in your browser)
├── api.php       ← backend: reads/writes the text files, always returns JSON
├── style.css     ← colorful styling
├── script.js     ← wheel drawing, spin animation, sounds
├── names.txt     ← the current list of names (one per line) — comes with 6 sample names
├── winners.txt   ← visible winners history log (auto-created, safe to clear)
├── winners_archive.txt  ← PERMANENT winner log, never cleared by the app — powers "Restore all"
└── README.md
```

## Requirements

- Any web host / server with **PHP 7.4+** (shared cPanel hosting is fine — no MySQL needed).
- The folder must be **writable** by PHP so it can save `names.txt`, `winners.txt`, and `winners_archive.txt`.

## Setup

1. Upload the whole `lucky-draw` folder to your server (e.g. `public_html/lucky-draw/`).
2. Make sure the text files are writable:
   ```
   chmod 664 names.txt winners.txt winners_archive.txt
   chmod 775 .
   ```
   (If your host uses a different PHP user, you may instead need `666`/`777` — try 664/775 first.)
3. Open `index.php` in your browser, e.g. `https://yourdomain.com/lucky-draw/`.

## How to use

- Click the **⚙️ gear icon** (top-right) to open Settings.
- Paste your list of names — **one name per line** — and click **Save List**. This replaces the current list.
- Click **SPIN THE WHEEL** to spin. A wheel-of-fortune tick sound plays as it slows down.
- When it stops, the winner is announced with confetti 🎊, and is **automatically removed** from the wheel and logged in `winners.txt`.
- Click **Show winners history** to see everyone who has been drawn so far.
- In Settings you can also:
  - **Restore all past winners into list** — puts everyone ever drawn back onto the wheel, using the **permanent archive** (`winners_archive.txt`), so this works even if you've already cleared the visible history below.
  - **Clear winners history** — empties the *visible* winners log (`winners.txt`) only. It never touches the permanent archive, so nothing is ever truly lost.

### Winners history vs. the permanent archive

There are two winner logs, on purpose:

| File | Cleared by "Clear winners history"? | Used by "Restore all"? |
|---|---|---|
| `winners.txt` | ✅ Yes | ❌ No (not read anymore) |
| `winners_archive.txt` | ❌ Never | ✅ Yes |

This means you can safely clear the visible history for a clean display between
draws, without ever losing the ability to restore everyone back onto the
wheel. The archive is append-only and grows forever — feel free to open it in
a text editor via FTP/cPanel File Manager if you ever want the full raw record.

## About the "JSON.parse: unexpected character" error

This error normally happens when the server sends back something that
**isn't** valid JSON (like an HTML error page or a PHP warning) but the
front-end tries to `JSON.parse()` it anyway. This app avoids that by:

- `api.php` disables direct error output (`display_errors = 0`) and wraps
  every action in a `try/catch`, so PHP errors never leak into the response —
  they're always converted into a clean `{"success": false, "error": "..."}` JSON reply.
- `api.php` uses output buffering to strip out any accidental stray output
  (warnings, whitespace, BOM characters) before sending the JSON.
- The front-end (`script.js`) never calls `response.json()` directly. It reads
  the raw response text first, and parses it in its own `try/catch` — if the
  server ever does return something unexpected, you'll get a friendly on-screen
  error message (and the raw response logged to your browser console) instead
  of a crash.

If you ever do see a "server returned invalid response" message, check your
PHP error log — it's almost always a permissions issue (`names.txt` or
`winners.txt` not writable) or an incorrect PHP version.

## Customizing

- **Colors:** edit the `PALETTE` array at the top of `script.js`.
- **Spin duration / number of spins:** edit `duration` and `fullSpins` inside
  the `spin()` function in `script.js`.
- **Sounds:** the tick and fanfare sounds are generated in-browser with the
  Web Audio API (no audio files needed) — tweak `playTick()` / `playWinFanfare()`
  in `script.js` if you want a different tone.
