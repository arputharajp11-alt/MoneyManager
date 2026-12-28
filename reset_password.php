<?php
require_once __DIR__ . '/includes/bootstrap.php';

if (!mm_is_installed()) {
    header('Location: install.php');
    exit;
}

$pdo = mm_get_db();
$token = trim($_GET['token'] ?? $_POST['token'] ?? '');
$err = '';
$done = false;

$stmt = $pdo->prepare("SELECT * FROM password_resets WHERE token = ? AND used = 0 LIMIT 1");
$stmt->execute([$token]);
$reset = $stmt->fetch();

$isValid = $reset && strtotime($reset['expires_at']) >= time();

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $isValid) {
    if (!mm_verify_csrf()) {
        $err = 'Security token expired.';
    } else {
        $pass  = $_POST['password'] ?? '';
        $pass2 = $_POST['confirm_password'] ?? '';
        if (strlen($pass) < 6) {
            $err = 'Password must be at least 6 characters.';
        } elseif ($pass !== $pass2) {
            $err = 'Passwords do not match.';
        } else {
            $hash = password_hash($pass, PASSWORD_DEFAULT);
            $pdo->prepare("UPDATE users SET password_hash = ? WHERE id = ?")->execute([$hash, (int)$reset['user_id']]);
            $pdo->prepare("UPDATE password_resets SET used = 1 WHERE id = ?")->execute([(int)$reset['id']]);
            mm_log_event($pdo, 'PASSWORD_RESET_COMPLETED', 'Password Reset Completed', "User {$reset['email']} reset their password via email link.", (int)$reset['user_id'], $reset['email'], true);
            $done = true;
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Password – MoneyManager</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>body { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }</style>
</head>
<body class="min-h-screen bg-[#0B1323] text-slate-100 flex items-center justify-center p-4">
  <div class="w-full max-w-md bg-[#14213D]/80 backdrop-blur-xl border border-slate-700/60 rounded-3xl shadow-2xl p-7 sm:p-9">
    <h1 class="text-2xl font-extrabold text-white tracking-tight mb-2">Set New Password</h1>

    <?php if ($done): ?>
      <div class="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-medium mb-5">
        Your password has been updated! You can now sign in with your new password.
      </div>
      <a href="login.php" class="block w-full text-center py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm">Go to Sign In</a>
    <?php elseif (!$isValid): ?>
      <div class="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium mb-5">
        This password reset link is invalid or has expired.
      </div>
      <a href="forgot_password.php" class="block w-full text-center py-3 rounded-2xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-sm">Request New Link</a>
    <?php else: ?>
      <?php if ($err): ?>
        <div class="mb-4 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium"><?= mm_h($err) ?></div>
      <?php endif; ?>
      <form method="POST" class="space-y-4 mt-4">
        <input type="hidden" name="csrf_token" value="<?= mm_h(mm_csrf_token()) ?>">
        <input type="hidden" name="token" value="<?= mm_h($token) ?>">
        <div>
          <label class="block text-xs font-semibold text-slate-300 mb-1">New Password (min 6 chars)</label>
          <input type="password" name="password" required minlength="6" class="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-300 mb-1">Confirm New Password</label>
          <input type="password" name="confirm_password" required minlength="6" class="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
        </div>
        <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-extrabold text-sm">Update Password</button>
      </form>
    <?php endif; ?>
  </div>
</body>
</html>
