<?php
require_once __DIR__ . '/includes/bootstrap.php';
$user = mm_require_auth();
$csrf = mm_csrf_token();
$isAdmin = ($user['role'] === 'admin');
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#14213D">
  <title>MoneyManager – Smart Expense &amp; Finance Suite</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><rect width=%22100%22 height=%22100%22 rx=%2226%22 fill=%22%2314213D%22/><path d=%22M 22 74 L 22 30 L 50 56 L 78 30 L 78 74%22 stroke=%22%2310B981%22 stroke-width=%2210%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22/><path d=%22M 33 74 L 33 46 L 50 61 L 67 46 L 67 74%22 stroke=%22%23FFFFFF%22 stroke-width=%225%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22/><circle cx=%2250%22 cy=%2227%22 r=%224%22 fill=%22%2334D399%22/></svg>">
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            navy: { 800: '#1B2B4B', 900: '#14213D', 950: '#0B1323' }
          }
        }
      }
    };
  </script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js"></script>
  <script src="https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js"></script>
  <link rel="stylesheet" href="assets/css/app.css?v=<?= @filemtime(__DIR__ . '/assets/css/app.css') ?: '1' ?>">
</head>
<body class="min-h-screen bg-slate-50 dark:bg-navy-950 text-slate-800 dark:text-slate-100 flex flex-col transition-colors selection:bg-emerald-500 selection:text-white">
  <!-- Ambient Background Blobs -->
  <div class="fixed inset-0 overflow-hidden pointer-events-none z-0">
    <div class="absolute -top-40 -left-40 w-96 h-96 bg-emerald-500/10 dark:bg-emerald-500/10 rounded-full blur-3xl"></div>
    <div class="absolute top-1/3 -right-40 w-96 h-96 bg-indigo-500/10 dark:bg-indigo-500/10 rounded-full blur-3xl"></div>
  </div>

  <!-- Top Navbar -->
  <header class="sticky top-0 z-30 bg-white/80 dark:bg-navy-950/80 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <svg width="38" height="38" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0">
          <rect width="100" height="100" rx="26" fill="#14213D" stroke="#1E293B" stroke-width="2"/>
          <path d="M 22 74 L 22 30 L 50 56 L 78 30 L 78 74" stroke="#10B981" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M 33 74 L 33 46 L 50 61 L 67 46 L 67 74" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="50" cy="27" r="3.5" fill="#34D399"/>
        </svg>
        <div>
          <div class="flex items-center gap-2">
            <span class="font-extrabold text-lg tracking-tight text-slate-900 dark:text-white">MoneyManager</span>
            <?php if ($isAdmin): ?>
              <span class="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">Admin</span>
            <?php endif; ?>
          </div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">Cloud-Ready PHP &bull; High-Clarity Finance</p>
        </div>
      </div>

      <div class="flex items-center gap-2 sm:gap-3">
        <button onclick="MM.toggleTheme()" title="Toggle Theme" class="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
          <i data-lucide="sun-moon" class="w-4 h-4"></i>
        </button>

        <button onclick="MM.openExpenseModal()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white shadow-md shadow-emerald-500/20 active:scale-95 transition-all">
          <i data-lucide="plus" class="w-4 h-4"></i>
          <span class="hidden sm:inline">Add Expense</span>
        </button>

        <div class="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
          <div class="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-sm" style="background: <?= mm_h($user['avatar_color']) ?>">
            <?= mm_h(strtoupper(substr($user['name'], 0, 1))) ?>
          </div>
          <div class="text-left leading-tight">
            <div class="text-xs font-bold text-slate-900 dark:text-white"><?= mm_h($user['name']) ?></div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400"><?= mm_h($user['email']) ?></div>
          </div>
        </div>

        <a href="logout.php" title="Sign Out" class="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-rose-500 transition-colors">
          <i data-lucide="log-out" class="w-4 h-4"></i>
        </a>
      </div>
    </div>
  </header>

  <!-- Main Workspace -->
  <div class="flex-1 flex max-w-7xl w-full mx-auto pb-24 lg:pb-8 relative z-10">
    <!-- Desktop Sidebar -->
    <aside class="hidden lg:flex flex-col w-64 shrink-0 p-4 gap-1.5">
      <nav id="desktopNav" class="space-y-1">
        <button data-tab="dashboard" onclick="MM.switchTab('dashboard')" class="nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all">
          <i data-lucide="layout-dashboard" class="w-4 h-4"></i><span>Dashboard</span>
        </button>
        <button data-tab="expenses" onclick="MM.switchTab('expenses')" class="nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all">
          <i data-lucide="receipt" class="w-4 h-4"></i><span>Expenses</span>
        </button>
        <button data-tab="budget" onclick="MM.switchTab('budget')" class="nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all">
          <i data-lucide="piggy-bank" class="w-4 h-4"></i><span>Budget &amp; Goals</span>
        </button>
        <button data-tab="recurring" onclick="MM.switchTab('recurring')" class="nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all">
          <i data-lucide="repeat" class="w-4 h-4"></i><span>Recurring Bills</span>
        </button>
        <button data-tab="reports" onclick="MM.switchTab('reports')" class="nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all">
          <i data-lucide="bar-chart-3" class="w-4 h-4"></i><span>Reports</span>
        </button>
        <button data-tab="settings" onclick="MM.switchTab('settings')" class="nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all">
          <i data-lucide="settings" class="w-4 h-4"></i><span>Settings</span>
        </button>
        <?php if ($isAdmin): ?>
        <div class="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800">
          <div class="px-4 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Administrator</div>
          <button data-tab="admin" onclick="MM.switchTab('admin')" class="nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all">
            <i data-lucide="shield-check" class="w-4 h-4"></i><span>Admin Control</span>
          </button>
        </div>
        <?php endif; ?>
      </nav>
    </aside>

    <!-- Main View Container -->
    <main id="mainView" class="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
      <div class="flex items-center justify-center py-20">
        <div class="animate-spin rounded-full h-10 w-10 border-4 border-emerald-500 border-t-transparent"></div>
      </div>
    </main>
  </div>

  <!-- Mobile Bottom Navigation -->
  <nav class="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/90 dark:bg-navy-950/90 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 px-2 py-1.5 flex items-center justify-around">
    <button data-tab="dashboard" onclick="MM.switchTab('dashboard')" class="m-nav-btn flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold">
      <i data-lucide="layout-dashboard" class="w-4 h-4"></i><span>Home</span>
    </button>
    <button data-tab="expenses" onclick="MM.switchTab('expenses')" class="m-nav-btn flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold">
      <i data-lucide="receipt" class="w-4 h-4"></i><span>Expenses</span>
    </button>
    <button data-tab="budget" onclick="MM.switchTab('budget')" class="m-nav-btn flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold">
      <i data-lucide="piggy-bank" class="w-4 h-4"></i><span>Budget</span>
    </button>
    <button data-tab="reports" onclick="MM.switchTab('reports')" class="m-nav-btn flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold">
      <i data-lucide="bar-chart-3" class="w-4 h-4"></i><span>Reports</span>
    </button>
    <?php if ($isAdmin): ?>
    <button data-tab="admin" onclick="MM.switchTab('admin')" class="m-nav-btn flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold text-emerald-500">
      <i data-lucide="shield-check" class="w-4 h-4"></i><span>Admin</span>
    </button>
    <?php else: ?>
    <button data-tab="settings" onclick="MM.switchTab('settings')" class="m-nav-btn flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold">
      <i data-lucide="settings" class="w-4 h-4"></i><span>Settings</span>
    </button>
    <?php endif; ?>
  </nav>

  <!-- Reusable Modal Root -->
  <div id="modalRoot" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"></div>

  <!-- Toast Container -->
  <div id="toastRoot" class="fixed bottom-20 lg:bottom-6 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none"></div>

  <script>
    window.MM_BOOT = {
      csrf: <?= json_encode($csrf) ?>,
      isAdmin: <?= json_encode($isAdmin) ?>,
      user: <?= json_encode($user) ?>
    };
  </script>
  <script src="assets/js/charts.js?v=<?= @filemtime(__DIR__ . '/assets/js/charts.js') ?: '1' ?>"></script>
  <script src="assets/js/admin.js?v=<?= @filemtime(__DIR__ . '/assets/js/admin.js') ?: '1' ?>"></script>
  <script src="assets/js/app.js?v=<?= @filemtime(__DIR__ . '/assets/js/app.js') ?: '1' ?>"></script>
</body>
</html>
