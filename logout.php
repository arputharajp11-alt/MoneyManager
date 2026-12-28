<?php
require_once __DIR__ . '/includes/bootstrap.php';

if (mm_is_installed()) {
    $pdo = mm_get_db();
    $user = mm_current_user($pdo);
    if ($user) {
        mm_log_event($pdo, 'AUTH_LOGOUT', 'User Signed Out', "{$user['name']} signed out.", (int)$user['id'], $user['email']);
    }
}

$_SESSION = [];
session_destroy();
header('Location: login.php');
exit;
