<?php
require_once __DIR__ . '/includes/bootstrap.php';

if (mm_is_installed()) {
    header('Location: login.php');
    exit;
}

$error = '';
$success = '';
$currentHost = $_SERVER['HTTP_HOST'] ?? '';
$isLocalHost = ($currentHost === '' || stripos($currentHost, 'localhost') !== false || strpos($currentHost, '127.0.0.1') !== false);
$defaultDriver = $isLocalHost && extension_loaded('pdo_sqlite') ? 'sqlite' : 'mysql';
$driver = $_POST['db_driver'] ?? $defaultDriver;
$defaultAppUrl = stripos($currentHost, 'managemoney.my-board.org') !== false ? 'https://managemoney.my-board.org' : ($isLocalHost ? '' : mm_base_url());

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $driver     = $_POST['db_driver'] ?? 'mysql';
    $mysqlHost  = trim($_POST['mysql_host'] ?? 'localhost');
    $mysqlPort  = trim($_POST['mysql_port'] ?? '3306');
    $mysqlDb    = trim($_POST['mysql_db'] ?? '');
    $mysqlUser  = trim($_POST['mysql_user'] ?? '');
    $mysqlPass  = $_POST['mysql_pass'] ?? '';
    $appUrl     = rtrim(trim($_POST['app_url'] ?? $defaultAppUrl), '/');
    $adminName  = trim($_POST['admin_name'] ?? 'Admin');
    $adminEmail = trim($_POST['admin_email'] ?? '');
    $adminPass  = $_POST['admin_pass'] ?? '';

    if (empty($adminName) || !filter_var($adminEmail, FILTER_VALIDATE_EMAIL)) {
        $error = 'Please enter a valid Admin name and email address.';
    } elseif (strlen($adminPass) < 6) {
        $error = 'Admin password must be at least 6 characters.';
    } else {
        $cfg = [
            'db_driver'   => $driver,
            'sqlite_path' => __DIR__ . '/db/moneymanager.sqlite',
            'mysql_host'  => $mysqlHost,
            'mysql_port'  => $mysqlPort,
            'mysql_db'    => $mysqlDb,
            'mysql_user'  => $mysqlUser,
            'mysql_pass'  => $mysqlPass,
            'app_name'    => 'MoneyManager',
            'app_url'     => $appUrl,
        ];

        try {
            $pdo = mm_get_db($cfg);
            mm_init_schema($pdo, $driver);

            // Create the 1 Primary Admin
            $hash = password_hash($adminPass, PASSWORD_DEFAULT);
            $stmt = $pdo->prepare("INSERT INTO users (name, email, password_hash, role, status, avatar_color) VALUES (?, ?, ?, 'admin', 'active', '#10B981')");
            $stmt->execute([$adminName, strtolower($adminEmail), $hash]);
            $adminId = (int)$pdo->lastInsertId();

            mm_create_default_user_settings($pdo, $adminId);

            // Store admin email in smtp_settings
            $upd = $pdo->prepare("UPDATE smtp_settings SET admin_email = ? WHERE id = 1");
            $upd->execute([strtolower($adminEmail)]);

            // Write config.php
            $export = "<?php\nreturn " . var_export($cfg, true) . ";\n";
            if (@file_put_contents(__DIR__ . '/config.php', $export) === false) {
                throw new RuntimeException('Could not write config.php. Please ensure folder permissions are writable.');
            }

            mm_log_event($pdo, 'SYSTEM_INSTALLED', 'MoneyManager Installed', "Database driver: {$driver}. Admin account created: {$adminEmail}", $adminId, $adminEmail);

            $_SESSION['user_id'] = $adminId;
            header('Location: index.php');
            exit;
        } catch (Throwable $e) {
            $error = 'Setup failed: ' . $e->getMessage();
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Install MoneyManager – Setup Wizard</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }
  </style>
</head>
<body class="min-h-screen bg-[#0B1323] text-slate-100 flex items-center justify-center p-4 relative overflow-x-hidden">
  <!-- Ambient Glows -->
  <div class="fixed -top-32 -left-32 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none"></div>
  <div class="fixed -bottom-32 -right-32 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"></div>

  <div class="w-full max-w-xl bg-[#14213D]/80 backdrop-blur-xl border border-slate-700/60 rounded-3xl shadow-2xl p-6 sm:p-8 relative z-10">
    <div class="flex items-center gap-3.5 mb-6">
      <svg width="46" height="46" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0">
        <rect width="100" height="100" rx="26" fill="#0B1323" stroke="#1E293B" stroke-width="2"/>
        <path d="M 22 74 L 22 30 L 50 56 L 78 30 L 78 74" stroke="#10B981" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 33 74 L 33 46 L 50 61 L 67 46 L 67 74" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="50" cy="27" r="3.5" fill="#34D399"/>
      </svg>
      <div>
        <h1 class="text-2xl font-extrabold text-white tracking-tight">MoneyManager Setup</h1>
        <p class="text-xs text-slate-400">1-Click Installer for Free PHP Hosting &amp; Local Servers</p>
      </div>
    </div>

    <?php if ($error): ?>
      <div class="mb-5 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium">
        <?= mm_h($error) ?>
      </div>
    <?php endif; ?>

    <form method="POST" class="space-y-5">
      <div>
        <label class="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">1. Database Engine</label>
        <div class="grid grid-cols-2 gap-3">
          <label class="cursor-pointer">
            <input type="radio" name="db_driver" value="sqlite" class="peer sr-only" <?= $driver === 'sqlite' ? 'checked' : '' ?> onchange="toggleDbFields(this.value)">
            <div class="p-3.5 rounded-2xl border border-slate-700 bg-slate-900/60 peer-checked:border-emerald-500 peer-checked:bg-emerald-500/10 transition-all">
              <div class="font-bold text-sm text-white">SQLite (Zero Config)</div>
              <div class="text-[11px] text-slate-400 mt-0.5">Instant local file DB. <?= extension_loaded('pdo_sqlite') ? '<span class="text-emerald-400">Supported</span>' : '<span class="text-amber-400">Check PHP ext</span>' ?></div>
            </div>
          </label>
          <label class="cursor-pointer">
            <input type="radio" name="db_driver" value="mysql" class="peer sr-only" <?= $driver === 'mysql' ? 'checked' : '' ?> onchange="toggleDbFields(this.value)">
            <div class="p-3.5 rounded-2xl border border-slate-700 bg-slate-900/60 peer-checked:border-emerald-500 peer-checked:bg-emerald-500/10 transition-all">
              <div class="font-bold text-sm text-white">MySQL / MariaDB</div>
              <div class="text-[11px] text-slate-400 mt-0.5">Best for free hosts (InfinityFree, etc).</div>
            </div>
          </label>
        </div>
      </div>

      <div id="mysqlFields" class="space-y-3 p-4 rounded-2xl bg-slate-900/60 border border-slate-700/70 <?= $driver === 'mysql' ? '' : 'hidden' ?>">
        <div class="grid grid-cols-3 gap-3">
          <div class="col-span-2">
            <label class="block text-xs font-semibold text-slate-300 mb-1">MySQL Host</label>
            <input type="text" name="mysql_host" value="<?= mm_h($_POST['mysql_host'] ?? ($isLocalHost ? 'localhost' : '')) ?>" placeholder="e.g. sqlXXX.infinityfree.com" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Port</label>
            <input type="text" name="mysql_port" value="<?= mm_h($_POST['mysql_port'] ?? '3306') ?>" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
          </div>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-300 mb-1">Database Name</label>
          <input type="text" name="mysql_db" value="<?= mm_h($_POST['mysql_db'] ?? '') ?>" placeholder="e.g. if0_12345678_moneymanager" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">MySQL Username</label>
            <input type="text" name="mysql_user" value="<?= mm_h($_POST['mysql_user'] ?? '') ?>" placeholder="e.g. if0_12345678" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">MySQL Password</label>
            <input type="password" name="mysql_pass" value="<?= mm_h($_POST['mysql_pass'] ?? '') ?>" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
          </div>
        </div>
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-300 mb-1">Site URL (optional, used in password reset emails)</label>
        <input type="url" name="app_url" value="<?= mm_h($_POST['app_url'] ?? $defaultAppUrl) ?>" placeholder="https://managemoney.my-board.org" class="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
      </div>

      <div class="space-y-3 pt-2 border-t border-slate-700/60">
        <label class="block text-xs font-bold uppercase tracking-wider text-slate-400">2. Create Master Admin Account (1 Admin Controls Everything)</label>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Admin Name</label>
            <input type="text" name="admin_name" required value="<?= mm_h($_POST['admin_name'] ?? 'Admin') ?>" class="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Admin Email (receives all alerts)</label>
            <input type="email" name="admin_email" required value="<?= mm_h($_POST['admin_email'] ?? '') ?>" placeholder="admin@example.com" class="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
          </div>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-300 mb-1">Admin Password (min 6 chars)</label>
          <input type="password" name="admin_pass" required minlength="6" placeholder="Create a strong password" class="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500">
        </div>
      </div>

      <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-extrabold text-sm shadow-lg shadow-emerald-500/25 transition-all active:scale-[0.99]">
        Install &amp; Launch MoneyManager
      </button>
    </form>
  </div>

  <script>
    function toggleDbFields(val) {
      document.getElementById('mysqlFields').classList.toggle('hidden', val !== 'mysql');
    }
  </script>
</body>
</html>
