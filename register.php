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
        $error = 'Security token expired. Please refresh.';
    } else {
        $name  = trim($_POST['name'] ?? '');
        $email = strtolower(trim($_POST['email'] ?? ''));
        $pass  = $_POST['password'] ?? '';
        $pass2 = $_POST['confirm_password'] ?? '';

        if (empty($name) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $error = 'Please enter a valid name and email address.';
        } elseif (strlen($pass) < 6) {
            $error = 'Password must be at least 6 characters.';
        } elseif ($pass !== $pass2) {
            $error = 'Passwords do not match.';
        } else {
            $exists = $pdo->prepare("SELECT id FROM users WHERE email = ?");
            $exists->execute([$email]);
            if ($exists->fetch()) {
                $error = 'An account with this email already exists.';
            } else {
                $colors = ['#10B981', '#6366F1', '#F59E0B', '#EC4899', '#06B6D4', '#8B5CF6'];
                $color  = $colors[array_rand($colors)];
                $hash   = password_hash($pass, PASSWORD_DEFAULT);

                $stmt = $pdo->prepare("INSERT INTO users (name, email, password_hash, role, status, avatar_color, last_login) VALUES (?, ?, ?, 'user', 'active', ?, ?)");
                $stmt->execute([$name, $email, $hash, $color, date('Y-m-d H:i:s')]);
                $userId = (int)$pdo->lastInsertId();

                mm_create_default_user_settings($pdo, $userId);
                mm_log_event($pdo, 'USER_REGISTERED', 'New User Registered', "User {$name} ({$email}) created a new account.", $userId, $email, true);

                session_regenerate_id(true);
                $_SESSION['user_id'] = $userId;
                header('Location: index.php');
                exit;
            }
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Create Account – MoneyManager</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>body { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }</style>
</head>
<body class="min-h-screen bg-[#0B1323] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
  <div class="fixed -top-40 -right-40 w-[28rem] h-[28rem] bg-emerald-500/20 rounded-full blur-3xl pointer-events-none"></div>
  <div class="fixed -bottom-40 -left-40 w-[28rem] h-[28rem] bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"></div>

  <div class="w-full max-w-md bg-[#14213D]/80 backdrop-blur-xl border border-slate-700/60 rounded-3xl shadow-2xl p-7 sm:p-9 relative z-10">
    <div class="flex flex-col items-center text-center mb-6">
      <svg width="52" height="52" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" class="mb-3">
        <rect width="100" height="100" rx="26" fill="#0B1323" stroke="#1E293B" stroke-width="2"/>
        <path d="M 22 74 L 22 30 L 50 56 L 78 30 L 78 74" stroke="#10B981" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 33 74 L 33 46 L 50 61 L 67 46 L 67 74" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="50" cy="27" r="3.5" fill="#34D399"/>
      </svg>
      <h1 class="text-2xl font-extrabold text-white tracking-tight">Create Your Account</h1>
      <p class="text-xs text-slate-400 mt-1">Start tracking expenses, budgets &amp; savings goals</p>
    </div>

    <?php if ($error): ?>
      <div class="mb-4 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium">
        <?= mm_h($error) ?>
      </div>
    <?php endif; ?>

    <form method="POST" class="space-y-4">
      <input type="hidden" name="csrf_token" value="<?= mm_h(mm_csrf_token()) ?>">
      <div>
        <label class="block text-xs font-semibold text-slate-300 mb-1">Full Name</label>
        <input type="text" name="name" required value="<?= mm_h($_POST['name'] ?? '') ?>" placeholder="John Doe" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
        <input type="email" name="email" required value="<?= mm_h($_POST['email'] ?? '') ?>" placeholder="you@example.com" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-300 mb-1">Password (min 6 chars)</label>
        <input type="password" name="password" required minlength="6" placeholder="••••••••" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-300 mb-1">Confirm Password</label>
        <input type="password" name="confirm_password" required minlength="6" placeholder="••••••••" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
      </div>

      <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-extrabold text-sm shadow-lg shadow-emerald-500/25 transition-all">
        Create Account
      </button>
    </form>

    <div class="mt-5 pt-4 border-t border-slate-700/60 text-center text-xs text-slate-400">
      Already have an account?
      <a href="login.php" class="text-emerald-400 font-bold hover:text-emerald-300 ml-1">Sign In</a>
    </div>
  </div>
</body>
</html>
