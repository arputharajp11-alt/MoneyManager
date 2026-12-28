<?php
require_once __DIR__ . '/includes/bootstrap.php';

if (!mm_is_installed()) {
    header('Location: install.php');
    exit;
}

$pdo = mm_get_db();
$msg = '';
$err = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!mm_verify_csrf()) {
        $err = 'Security token expired. Please refresh.';
    } else {
        $email = strtolower(trim($_POST['email'] ?? ''));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $err = 'Please enter a valid email address.';
        } else {
            $stmt = $pdo->prepare("SELECT id, name, email, status FROM users WHERE email = ?");
            $stmt->execute([$email]);
            $user = $stmt->fetch();

            if ($user && $user['status'] === 'active') {
                $token = bin2hex(random_bytes(32));
                $expires = date('Y-m-d H:i:s', time() + 3600); // 1 hour

                $pdo->prepare("INSERT INTO password_resets (user_id, email, token, expires_at) VALUES (?, ?, ?, ?)")
                    ->execute([(int)$user['id'], $email, $token, $expires]);

                $resetUrl = mm_base_url() . '/reset_password.php?token=' . urlencode($token);
                $safeName = mm_h($user['name']);

                $html = SmtpMailer::renderEmailTemplate(
                    'Password Reset Request',
                    'Reset your MoneyManager password',
                    "<p>Hi <strong>{$safeName}</strong>,</p>
                     <p>We received a request to reset the password for your MoneyManager account. Click the button below to choose a new password. This link expires in <strong>1 hour</strong>.</p>
                     <p style='font-size:12px;color:#64748B;'>If you did not request this, you can safely ignore this email.</p>",
                    'Reset My Password',
                    $resetUrl
                );

                $mailRes = mm_send_smtp_email($pdo, $email, 'Reset Your MoneyManager Password', $html);
                mm_log_event(
                    $pdo,
                    'PASSWORD_RESET_REQUESTED',
                    'Password Reset Requested',
                    "User {$email} requested a password reset. Email sent: " . (!empty($mailRes['ok']) ? 'Yes' : 'No (' . ($mailRes['error'] ?? 'SMTP disabled') . ')'),
                    (int)$user['id'],
                    $email,
                    true
                );

                if (!empty($mailRes['ok'])) {
                    $msg = 'A password reset link has been sent to your email address. Please check your inbox (and spam folder).';
                } else {
                    $err = 'Could not send email (' . ($mailRes['error'] ?? 'SMTP not configured') . '). Please ask the Administrator to configure SMTP or reset your password from the Admin Panel.';
                }
            } else {
                // Generic message for privacy if user not found
                $msg = 'If an active account exists for that email, a password reset link has been sent.';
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
  <title>Forgot Password – MoneyManager</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>body { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }</style>
</head>
<body class="min-h-screen bg-[#0B1323] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
  <div class="fixed -top-40 -left-40 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none"></div>
  <div class="w-full max-w-md bg-[#14213D]/80 backdrop-blur-xl border border-slate-700/60 rounded-3xl shadow-2xl p-7 sm:p-9 relative z-10">
    <h1 class="text-2xl font-extrabold text-white tracking-tight">Forgot Password</h1>
    <p class="text-xs text-slate-400 mt-1 mb-6">Enter your email address and we'll send you a reset link via SMTP.</p>

    <?php if ($msg): ?>
      <div class="mb-4 p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-medium"><?= mm_h($msg) ?></div>
    <?php endif; ?>
    <?php if ($err): ?>
      <div class="mb-4 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium"><?= mm_h($err) ?></div>
    <?php endif; ?>

    <form method="POST" class="space-y-4">
      <input type="hidden" name="csrf_token" value="<?= mm_h(mm_csrf_token()) ?>">
      <div>
        <label class="block text-xs font-semibold text-slate-300 mb-1.5">Registered Email</label>
        <input type="email" name="email" required placeholder="you@example.com" class="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
      </div>
      <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-extrabold text-sm shadow-lg">
        Send Reset Link
      </button>
    </form>

    <div class="mt-6 text-center text-xs">
      <a href="login.php" class="text-slate-400 hover:text-white">&larr; Back to Sign In</a>
    </div>
  </div>
</body>
</html>
