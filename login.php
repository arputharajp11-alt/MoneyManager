<?php
require_once __DIR__ . '/includes/bootstrap.php';

if (!mm_is_installed()) {
    header('Location: install.php');
    exit;
}

$pdo = mm_get_db();
if (mm_current_user($pdo)) {
    header('Location: index.php');
    exit;
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!mm_verify_csrf()) {
        $error = 'Security token expired. Please refresh and try again.';
    } else {
        $email = strtolower(trim($_POST['email'] ?? ''));
        $pass  = $_POST['password'] ?? '';

        $stmt = $pdo->prepare("SELECT * FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($pass, $user['password_hash'])) {
            mm_log_event($pdo, 'AUTH_LOGIN_FAILED', 'Failed Login Attempt', "Attempted login for email: {$email}", $user['id'] ?? null, $email);
            $error = 'Invalid email or password.';
        } elseif ($user['status'] !== 'active') {
            mm_log_event($pdo, 'AUTH_LOGIN_BLOCKED', 'Suspended Account Login Attempt', "Suspended user {$email} tried to sign in.", (int)$user['id'], $email);
            $error = 'Your account has been suspended by the administrator.';
        } else {
            session_regenerate_id(true);
            $_SESSION['user_id'] = (int)$user['id'];
            $pdo->prepare("UPDATE users SET last_login = ? WHERE id = ?")->execute([date('Y-m-d H:i:s'), (int)$user['id']]);
            mm_log_event($pdo, 'AUTH_LOGIN_SUCCESS', 'User Signed In', "{$user['name']} ({$user['role']}) signed in.", (int)$user['id'], $user['email']);
            header('Location: index.php');
            exit;
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sign In – MoneyManager</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>body { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }</style>
</head>
<body class="min-h-screen bg-[#0B1323] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
  <div class="fixed -top-40 -left-40 w-[28rem] h-[28rem] bg-emerald-500/20 rounded-full blur-3xl pointer-events-none"></div>
  <div class="fixed -bottom-40 -right-40 w-[28rem] h-[28rem] bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"></div>

  <div class="w-full max-w-md bg-[#14213D]/80 backdrop-blur-xl border border-slate-700/60 rounded-3xl shadow-2xl p-7 sm:p-9 relative z-10">
    <div class="flex flex-col items-center text-center mb-7">
      <svg width="56" height="56" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" class="mb-3 drop-shadow-lg">
        <rect width="100" height="100" rx="26" fill="#0B1323" stroke="#1E293B" stroke-width="2"/>
        <path d="M 22 74 L 22 30 L 50 56 L 78 30 L 78 74" stroke="#10B981" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 33 74 L 33 46 L 50 61 L 67 46 L 67 74" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="50" cy="27" r="3.5" fill="#34D399"/>
      </svg>
      <h1 class="text-2xl font-extrabold text-white tracking-tight">Welcome to MoneyManager</h1>
      <p class="text-xs text-slate-400 mt-1">High-clarity personal finance &amp; expense analytics</p>
    </div>

    <?php if ($error): ?>
      <div class="mb-5 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium">
        <?= mm_h($error) ?>
      </div>
    <?php endif; ?>

    <form method="POST" class="space-y-4">
      <input type="hidden" name="csrf_token" value="<?= mm_h(mm_csrf_token()) ?>">
      <div>
        <label class="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
        <input type="email" name="email" required autofocus value="<?= mm_h($_POST['email'] ?? '') ?>" placeholder="you@example.com" class="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors">
      </div>
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <label class="block text-xs font-semibold text-slate-300">Password</label>
          <a href="forgot_password.php" class="text-xs font-semibold text-emerald-400 hover:text-emerald-300">Forgot password?</a>
        </div>
        <input type="password" name="password" required placeholder="••••••••" class="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors">
      </div>

      <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-extrabold text-sm shadow-lg shadow-emerald-500/25 transition-all active:scale-[0.99]">
        Sign In
      </button>
    </form>

    <div class="mt-6 pt-5 border-t border-slate-700/60 text-center text-xs text-slate-400">
      Don't have an account?
      <a href="register.php" class="text-emerald-400 font-bold hover:text-emerald-300 ml-1">Create Account</a>
    </div>
  </div>
</body>
</html>
