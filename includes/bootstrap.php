<?php
/**
 * Application Bootstrap: Sessions, CSRF, Auth, and Helpers
 */

function mm_is_https(): bool {
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }
    if ((int)($_SERVER['SERVER_PORT'] ?? 80) === 443) {
        return true;
    }
    if (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') {
        return true;
    }
    if (strtolower((string)($_SERVER['HTTP_X_FORWARDED_SSL'] ?? '')) === 'on') {
        return true;
    }
    return false;
}

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 86400 * 7,
        'path' => '/',
        'secure' => mm_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/events.php';

function mm_base_url(): string {
    $cfg = mm_get_config();
    if (!empty($cfg['app_url'])) {
        return rtrim($cfg['app_url'], '/');
    }
    $scheme = mm_is_https() ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');
    return "{$scheme}://{$host}{$scriptDir}";
}

function mm_csrf_token(): string {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function mm_verify_csrf(?string $token = null): bool {
    $token = $token ?? ($_POST['csrf_token'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    return !empty($_SESSION['csrf_token']) && is_string($token) && hash_equals($_SESSION['csrf_token'], $token);
}

function mm_current_user(?PDO $pdo = null): ?array {
    if (empty($_SESSION['user_id'])) {
        return null;
    }
    if ($pdo === null) {
        if (!mm_is_installed()) return null;
        $pdo = mm_get_db();
    }
    $stmt = $pdo->prepare("SELECT id, name, email, role, status, avatar_color, last_login, created_at FROM users WHERE id = ?");
    $stmt->execute([(int)$_SESSION['user_id']]);
    $user = $stmt->fetch();
    if (!$user || $user['status'] !== 'active') {
        unset($_SESSION['user_id']);
        return null;
    }
    return $user;
}

function mm_require_auth(): array {
    if (!mm_is_installed()) {
        header('Location: install.php');
        exit;
    }
    $pdo = mm_get_db();
    $user = mm_current_user($pdo);
    if (!$user) {
        header('Location: login.php');
        exit;
    }
    return $user;
}

function mm_json(array $data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function mm_create_default_user_settings(PDO $pdo, int $userId): void {
    $defaultCats = json_encode([
        'Food' => 12000,
        'Transportation' => 5000,
        'Shopping' => 6000,
        'Education' => 3000,
        'Entertainment' => 4000,
        'Bills' => 8000,
        'Health' => 3000,
        'Travel' => 5000,
        'Personal' => 3000,
        'Other' => 2000,
    ]);
    $stmt = $pdo->prepare("INSERT INTO user_settings (user_id, currency, theme, date_format, overall_monthly_budget, category_budgets) VALUES (?, 'INR', 'light', 'DD/MM/YYYY', 50000, ?)");
    $stmt->execute([$userId, $defaultCats]);
}

function mm_h(string $str): string {
    return htmlspecialchars($str, ENT_QUOTES, 'UTF-8');
}
