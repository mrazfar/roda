<?php
/**
 * Lucky Draw API
 * -----------------------------------------------------------------
 * Plain text-file storage (no database needed).
 * IMPORTANT: This endpoint ALWAYS returns valid JSON, even on error.
 * That is what prevents the classic front-end crash:
 *   "SyntaxError: JSON.parse: unexpected character at line 1 column 1"
 * That error normally happens when a PHP notice/warning gets printed
 * as plain HTML *before* the JSON, so the browser tries to parse HTML
 * as JSON. We prevent that by:
 *   1. Turning off direct error display (display_errors = 0)
 *   2. Catching every exception/error ourselves
 *   3. Always setting Content-Type: application/json
 *   4. Cleaning any stray output buffer content before we respond
 * -----------------------------------------------------------------
 */

// Never let PHP print raw HTML errors into our JSON stream.
error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

// Start buffering so if anything DOES leak out (a stray warning, a
// BOM character, whitespace from an included file, etc.) we can wipe
// it before sending our clean JSON response.
ob_start();

header('Content-Type: application/json; charset=utf-8');

define('DATA_DIR', __DIR__);
define('NAMES_FILE', DATA_DIR . '/names.txt');
define('WINNERS_FILE', DATA_DIR . '/winners.txt');
// Permanent, append-only log of every winner ever drawn. Nothing in this
// app ever clears or rewrites this file — it exists specifically so
// "Restore all past winners" still works even after the visible history
// (WINNERS_FILE) has been cleared.
define('ARCHIVE_FILE', DATA_DIR . '/winners_archive.txt');

function respond($data, $code = 200) {
    // Wipe any accidental output (warnings, notices, whitespace) first.
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function read_names($file) {
    if (!file_exists($file)) {
        return [];
    }
    $lines = @file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) return [];
    $names = array_map('trim', $lines);
    $names = array_filter($names, fn($n) => $n !== '');
    return array_values($names);
}

function write_names($file, array $names) {
    $content = implode("\n", $names);
    if (count($names) > 0) $content .= "\n";
    $ok = @file_put_contents($file, $content, LOCK_EX);
    if ($ok === false) {
        throw new Exception('Could not write to ' . basename($file) . '. Check folder/file permissions (try chmod 664 for the file / 775 for the folder).');
    }
}

function append_winner($file, $name) {
    $line = $name . ' | ' . date('Y-m-d H:i:s') . "\n";
    $ok = @file_put_contents($file, $line, FILE_APPEND | LOCK_EX);
    if ($ok === false) {
        throw new Exception('Could not write to ' . basename($file) . '. Check folder/file permissions.');
    }
}

try {
    // Make sure the data files exist so file() / is_writable() behave predictably.
    if (!file_exists(NAMES_FILE)) {
        @touch(NAMES_FILE);
    }
    if (!file_exists(WINNERS_FILE)) {
        @touch(WINNERS_FILE);
    }
    if (!file_exists(ARCHIVE_FILE)) {
        @touch(ARCHIVE_FILE);
    }

    $action = $_REQUEST['action'] ?? '';

    switch ($action) {

        case 'get_names':
            respond([
                'success' => true,
                'names'   => read_names(NAMES_FILE),
            ]);
            break;

        case 'save_names':
            $raw = $_POST['names'] ?? '';
            $lines = preg_split('/\r\n|\r|\n/', $raw);
            $lines = array_map('trim', $lines);
            $lines = array_filter($lines, fn($l) => $l !== '');
            $lines = array_values($lines);
            write_names(NAMES_FILE, $lines);
            respond([
                'success' => true,
                'names'   => $lines,
            ]);
            break;

        case 'pick_winner':
            $winner = trim($_POST['winner'] ?? '');
            if ($winner === '') {
                respond(['success' => false, 'error' => 'No winner name supplied.'], 400);
            }
            $names = read_names(NAMES_FILE);
            $idx = array_search($winner, $names, true);
            if ($idx === false) {
                // Not fatal — maybe list was edited elsewhere. Just report current state.
                respond([
                    'success' => false,
                    'error'   => 'That name was not found in the current list (it may have already been removed).',
                    'names'   => $names,
                ], 404);
            }
            unset($names[$idx]);
            $names = array_values($names);
            write_names(NAMES_FILE, $names);
            append_winner(WINNERS_FILE, $winner);
            append_winner(ARCHIVE_FILE, $winner); // permanent record, never cleared
            respond([
                'success' => true,
                'names'   => $names,
            ]);
            break;

        case 'get_winners':
            $winners = [];
            if (file_exists(WINNERS_FILE)) {
                $lines = @file(WINNERS_FILE, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
                if ($lines !== false) $winners = $lines;
            }
            respond([
                'success' => true,
                'winners' => $winners,
            ]);
            break;

        case 'reset_winners':
            write_names(WINNERS_FILE, []);
            respond(['success' => true]);
            break;

        case 'restore_all':
            // Merge everyone from the PERMANENT archive back into the names
            // list. This deliberately reads ARCHIVE_FILE (not WINNERS_FILE)
            // so it still works correctly even if "Clear winners history"
            // has already emptied the visible history.
            $names = read_names(NAMES_FILE);
            $winnerLines = [];
            if (file_exists(ARCHIVE_FILE)) {
                $winnerLines = @file(ARCHIVE_FILE, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
            }
            foreach ($winnerLines as $line) {
                $parts = explode('|', $line);
                $n = trim($parts[0]);
                if ($n !== '' && !in_array($n, $names, true)) {
                    $names[] = $n;
                }
            }
            write_names(NAMES_FILE, $names);
            write_names(WINNERS_FILE, []);
            // Note: ARCHIVE_FILE is intentionally left untouched — it's a
            // permanent record and stays intact regardless of restores.
            respond(['success' => true, 'names' => $names]);
            break;

        default:
            respond(['success' => false, 'error' => 'Unknown action: ' . $action], 400);
    }

} catch (Throwable $e) {
    error_log('Lucky Draw API error: ' . $e->getMessage());
    respond([
        'success' => false,
        'error'   => 'Server error: ' . $e->getMessage(),
    ], 500);
}
