/**
 * MoneyManager Serverless Main Controller (Offline-First Mobile IndexedDB)
 */

window.MM = {
  state: {
    user: null,
    settings: {
      currency: 'INR',
      theme: 'light',
      date_format: 'DD/MM/YYYY',
      overall_monthly_budget: 50000,
      category_budgets: {},
    },
    expenses: [],
    recurring: [],
    goals: [],
  },
  activeTab: 'dashboard',
  chartTab: 'daily',
  filters: { q: '', category: 'ALL', method: 'ALL', sort: 'newest' },
  reportPeriod: 'month',
  authMode: 'login', // 'setup' | 'login' | 'register' | 'forgot'

  CURRENCIES: {
    INR: { symbol: '₹', locale: 'en-IN', name: 'Indian Rupee (INR)' },
    USD: { symbol: '$', locale: 'en-US', name: 'US Dollar (USD)' },
    EUR: { symbol: '€', locale: 'de-DE', name: 'Euro (EUR)' },
    GBP: { symbol: '£', locale: 'en-GB', name: 'British Pound (GBP)' },
    JPY: { symbol: '¥', locale: 'ja-JP', name: 'Japanese Yen (JPY)' },
    CAD: { symbol: 'CA$', locale: 'en-CA', name: 'Canadian Dollar (CAD)' },
    AUD: { symbol: 'AU$', locale: 'en-AU', name: 'Australian Dollar (AUD)' },
    AED: { symbol: 'AED ', locale: 'ar-AE', name: 'UAE Dirham (AED)' },
    SGD: { symbol: 'SG$', locale: 'en-SG', name: 'Singapore Dollar (SGD)' },
  },
  CATEGORIES: ['Food', 'Transportation', 'Shopping', 'Education', 'Entertainment', 'Bills', 'Health', 'Travel', 'Personal', 'Other'],
  METHODS: ['UPI', 'Cash', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Other'],

  async init() {
    await MMDB.init();
    const users = await MMDB.getAll('users');
    const savedUid = localStorage.getItem('mm_session_uid');

    if (users.length === 0) {
      this.showAuth('setup');
      return;
    }

    if (savedUid) {
      const u = await MMDB.get('users', Number(savedUid));
      if (u && u.status === 'active') {
        await this.enterApp(u);
        return;
      }
    }

    this.showAuth('login');
  },

  // ================= AUTH & SETUP =================
  showAuth(mode) {
    this.authMode = mode;
    document.getElementById('appShell').classList.add('hidden');
    document.getElementById('authRoot').classList.remove('hidden');
    const card = document.getElementById('authCard');

    const logo = `
      <div class="flex flex-col items-center text-center mb-6">
        <svg width="54" height="54" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" class="mb-3">
          <rect width="100" height="100" rx="26" fill="#0B1323" stroke="#1E293B" stroke-width="2"/>
          <path d="M 22 74 L 22 30 L 50 56 L 78 30 L 78 74" stroke="#10B981" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M 33 74 L 33 46 L 50 61 L 67 46 L 67 74" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="50" cy="27" r="3.5" fill="#34D399"/>
        </svg>`;

    if (mode === 'setup') {
      card.innerHTML = `
        ${logo}
          <h1 class="text-2xl font-extrabold text-white">Setup MoneyManager</h1>
          <p class="text-xs text-slate-400 mt-1">100% Serverless &bull; Data stored safely on your mobile device</p>
        </div>
        <form onsubmit="MM.handleSetup(event)" class="space-y-3.5">
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Master Admin Name</label>
            <input type="text" id="authName" required value="Admin" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Admin Email</label>
            <input type="email" id="authEmail" required placeholder="admin@example.com" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Admin Password (min 6 chars)</label>
            <input type="password" id="authPass" required minlength="6" placeholder="••••••••" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white">
          </div>
          <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-extrabold text-sm shadow-lg">Create Admin &amp; Launch</button>
        </form>
      `;
    } else if (mode === 'login') {
      card.innerHTML = `
        ${logo}
          <h1 class="text-2xl font-extrabold text-white">Welcome Back</h1>
          <p class="text-xs text-slate-400 mt-1">Serverless Mobile Finance &amp; Analytics</p>
        </div>
        <form onsubmit="MM.handleLogin(event)" class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
            <input type="email" id="authEmail" required placeholder="you@example.com" class="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white">
          </div>
          <div>
            <div class="flex justify-between mb-1">
              <label class="text-xs font-semibold text-slate-300">Password</label>
              <button type="button" onclick="MM.showAuth('forgot')" class="text-xs font-semibold text-emerald-400 hover:underline">Forgot password?</button>
            </div>
            <input type="password" id="authPass" required placeholder="••••••••" class="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white">
          </div>
          <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-extrabold text-sm shadow-lg">Sign In</button>
        </form>
        <div class="mt-5 pt-4 border-t border-slate-700/60 text-center text-xs text-slate-400">
          Need an account? <button onclick="MM.showAuth('register')" class="text-emerald-400 font-bold ml-1 hover:underline">Create Account</button>
        </div>
      `;
    } else if (mode === 'register') {
      card.innerHTML = `
        ${logo}
          <h1 class="text-2xl font-extrabold text-white">Create Account</h1>
          <p class="text-xs text-slate-400 mt-1">Stored locally on this mobile device</p>
        </div>
        <form onsubmit="MM.handleRegister(event)" class="space-y-3.5">
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Full Name</label>
            <input type="text" id="authName" required placeholder="John Doe" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
            <input type="email" id="authEmail" required placeholder="you@example.com" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Password (min 6 chars)</label>
            <input type="password" id="authPass" required minlength="6" placeholder="••••••••" class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white">
          </div>
          <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-extrabold text-sm shadow-lg">Register</button>
        </form>
        <div class="mt-5 pt-4 border-t border-slate-700/60 text-center text-xs text-slate-400">
          Already registered? <button onclick="MM.showAuth('login')" class="text-emerald-400 font-bold ml-1 hover:underline">Sign In</button>
        </div>
      `;
    } else if (mode === 'forgot') {
      card.innerHTML = `
        ${logo}
          <h1 class="text-2xl font-extrabold text-white">Forgot Password</h1>
          <p class="text-xs text-slate-400 mt-1">Send a reset code via configured EmailJS / Webhook</p>
        </div>
        <form onsubmit="MM.handleForgot(event)" class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-slate-300 mb-1">Registered Email</label>
            <input type="email" id="authEmail" required placeholder="you@example.com" class="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700 text-sm text-white">
          </div>
          <button type="submit" class="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-extrabold text-sm shadow-lg">Send Reset Email</button>
        </form>
        <div class="mt-5 text-center text-xs">
          <button onclick="MM.showAuth('login')" class="text-slate-400 hover:text-white">&larr; Back to Sign In</button>
        </div>
      `;
    }
  },

  async handleSetup(e) {
    e.preventDefault();
    const name = document.getElementById('authName').value.trim();
    const email = document.getElementById('authEmail').value.trim().toLowerCase();
    const pass = document.getElementById('authPass').value;
    const hash = await MMDB.hashPassword(pass);

    const uid = await MMDB.add('users', {
      name, email, password_hash: hash, role: 'admin', status: 'active', avatar_color: '#10B981',
      last_login: new Date().toISOString(), created_at: new Date().toISOString()
    });
    await MMDB.createDefaultSettings(uid);
    const smtp = await MMDB.get('smtp_settings', 1);
    if (smtp) { smtp.admin_email = email; await MMDB.put('smtp_settings', smtp); }
    await MMDB.logEvent('SYSTEM_INSTALLED', 'Admin Account Created', `Master Admin ${email} initialized local mobile storage.`, uid, email);

    const user = await MMDB.get('users', uid);
    await this.enterApp(user);
  },

  async handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('authEmail').value.trim().toLowerCase();
    const pass = document.getElementById('authPass').value;
    const hash = await MMDB.hashPassword(pass);
    const users = await MMDB.getAll('users');
    const user = users.find(u => u.email === email);

    if (!user || user.password_hash !== hash) {
      await MMDB.logEvent('AUTH_LOGIN_FAILED', 'Failed Login', `Failed login attempt for ${email}.`, user?.id || null, email);
      this.toast('Invalid email or password.', 'error');
      return;
    }
    if (user.status !== 'active') {
      this.toast('Account suspended by Administrator.', 'error');
      return;
    }
    user.last_login = new Date().toISOString();
    await MMDB.put('users', user);
    await MMDB.logEvent('AUTH_LOGIN_SUCCESS', 'User Signed In', `${user.name} signed in.`, user.id, user.email);
    await this.enterApp(user);
  },

  async handleRegister(e) {
    e.preventDefault();
    const name = document.getElementById('authName').value.trim();
    const email = document.getElementById('authEmail').value.trim().toLowerCase();
    const pass = document.getElementById('authPass').value;
    const users = await MMDB.getAll('users');
    if (users.some(u => u.email === email)) {
      this.toast('Email already exists.', 'error');
      return;
    }
    const hash = await MMDB.hashPassword(pass);
    const uid = await MMDB.add('users', {
      name, email, password_hash: hash, role: 'user', status: 'active', avatar_color: '#6366F1',
      last_login: new Date().toISOString(), created_at: new Date().toISOString()
    });
    await MMDB.createDefaultSettings(uid);
    await MMDB.logEvent('USER_REGISTERED', 'New User Registered', `${name} (${email}) registered.`, uid, email, true);
    const user = await MMDB.get('users', uid);
    await this.enterApp(user);
  },

  async handleForgot(e) {
    e.preventDefault();
    const email = document.getElementById('authEmail').value.trim().toLowerCase();
    const users = await MMDB.getAll('users');
    const user = users.find(u => u.email === email && u.status === 'active');
    if (!user) {
      this.toast('If that account exists, a reset email was triggered.', 'info');
      return;
    }
    const tempPass = 'MM' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const res = await MMDB.sendEmail(email, 'MoneyManager Password Reset', `Hi ${user.name},\n\nYour temporary password is: ${tempPass}\nPlease sign in and ask Admin to update it if needed.`);
    if (res.ok) {
      user.password_hash = await MMDB.hashPassword(tempPass);
      await MMDB.put('users', user);
      await MMDB.logEvent('PASSWORD_RESET_SENT', 'Password Reset Email Sent', `Temporary password emailed to ${email}.`, user.id, email, true);
      this.toast('Temporary password sent to your email!', 'success');
      this.showAuth('login');
    } else {
      this.toast(res.error || 'Email not configured. Ask the Admin to reset your password.', 'error');
    }
  },

  async enterApp(user) {
    this.state.user = user;
    localStorage.setItem('mm_session_uid', String(user.id));
    document.getElementById('authRoot').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');

    const isAdmin = user.role === 'admin';
    document.getElementById('adminBadge').classList.toggle('hidden', !isAdmin);
    document.getElementById('adminNavGroup').classList.toggle('hidden', !isAdmin);
    document.getElementById('mobileAdminBtn').classList.toggle('hidden', !isAdmin);
    document.getElementById('mobileSettingsBtn').classList.toggle('hidden', isAdmin);
    document.getElementById('userAvatar').textContent = user.name.charAt(0).toUpperCase();
    document.getElementById('userAvatar').style.background = user.avatar_color || '#10B981';
    document.getElementById('userNameLbl').textContent = user.name;
    document.getElementById('userEmailLbl').textContent = user.email;

    await this.refreshState();
    this.applyTheme();
    this.switchTab('dashboard');
  },

  logout() {
    localStorage.removeItem('mm_session_uid');
    this.state.user = null;
    this.showAuth('login');
  },

  async refreshState() {
    if (!this.state.user) return;
    const uid = this.state.user.id;
    let s = await MMDB.get('user_settings', uid);
    if (!s) {
      await MMDB.createDefaultSettings(uid);
      s = await MMDB.get('user_settings', uid);
    }
    this.state.settings = s;
    this.state.expenses = (await MMDB.getByUser('expenses', uid)).sort((a, b) => (b.expense_date || '').localeCompare(a.expense_date || ''));
    this.state.recurring = await MMDB.getByUser('recurring_expenses', uid);
    this.state.goals = await MMDB.getByUser('savings_goals', uid);
  },

  applyTheme() {
    const t = this.state.settings.theme || localStorage.getItem('mm_theme') || 'light';
    const isDark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
  },

  async toggleTheme() {
    const isDark = document.documentElement.classList.contains('dark');
    this.state.settings.theme = isDark ? 'light' : 'dark';
    localStorage.setItem('mm_theme', this.state.settings.theme);
    await MMDB.put('user_settings', this.state.settings);
    this.applyTheme();
    this.renderCurrentTab();
  },

  esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  },

  fmtCurrency(val) {
    const code = this.state.settings.currency || 'INR';
    const info = this.CURRENCIES[code] || this.CURRENCIES.INR;
    try {
      return new Intl.NumberFormat(info.locale, { style: 'currency', currency: code, maximumFractionDigits: code === 'JPY' ? 0 : 2 }).format(Number(val) || 0);
    } catch {
      return info.symbol + (Number(val) || 0).toFixed(2);
    }
  },

  todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  switchTab(tab) {
    this.activeTab = tab;
    document.querySelectorAll('.nav-btn').forEach(btn => {
      const active = btn.dataset.tab === tab;
      btn.className = `nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all ${
        active
          ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/20'
          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
      }`;
    });
    document.querySelectorAll('.m-nav-btn').forEach(btn => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('text-emerald-500', active);
      btn.classList.toggle('text-slate-500', !active);
    });
    this.renderCurrentTab();
  },

  renderCurrentTab() {
    const main = document.getElementById('mainView');
    if (!main) return;
    if (this.activeTab === 'dashboard') this.renderDashboard(main);
    else if (this.activeTab === 'expenses') this.renderExpenses(main);
    else if (this.activeTab === 'budget') this.renderBudget(main);
    else if (this.activeTab === 'recurring') this.renderRecurring(main);
    else if (this.activeTab === 'reports') this.renderReports(main);
    else if (this.activeTab === 'settings') this.renderSettings(main);
    else if (this.activeTab === 'admin' && this.state.user?.role === 'admin') window.MMAdmin.render(main);
    lucide.createIcons();
  },

  // ================= DASHBOARD =================
  renderDashboard(main) {
    const exps = this.state.expenses;
    const today = this.todayStr();
    const ym = today.slice(0, 7);
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const weekStr = weekStart.toISOString().slice(0, 10);

    const todayTotal = exps.filter(e => e.expense_date === today).reduce((a, b) => a + Number(b.amount), 0);
    const weekTotal  = exps.filter(e => e.expense_date >= weekStr && e.expense_date <= today).reduce((a, b) => a + Number(b.amount), 0);
    const monthTotal = exps.filter(e => (e.expense_date || '').startsWith(ym)).reduce((a, b) => a + Number(b.amount), 0);

    const budget = Number(this.state.settings.overall_monthly_budget) || 50000;
    const remaining = budget - monthTotal;
    const pct = budget > 0 ? (monthTotal / budget) * 100 : 0;
    const gaugeColor = pct >= 100 ? '#EF4444' : pct >= 80 ? '#F59E0B' : '#10B981';

    const dueRec = this.state.recurring.filter(r => Number(r.active) === 1 && r.next_due_date <= today);
    const recent = exps.slice(0, 5);

    main.innerHTML = `
      <div class="space-y-6 animate-view">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Financial Overview</h2>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">Welcome back, <strong>${this.esc(this.state.user.name)}</strong>. Saved on device storage.</p>
          </div>
          <div class="flex items-center gap-2">
            ${exps.length === 0 ? `
              <button onclick="MM.loadSampleData()" class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                <i data-lucide="sparkles" class="w-4 h-4"></i><span>Load Sample Data</span>
              </button>
            ` : ''}
            <button onclick="MM.openExpenseModal()" class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-emerald-600 text-white shadow-md">
              <i data-lucide="plus" class="w-4 h-4"></i><span>Quick Add</span>
            </button>
          </div>
        </div>

        ${dueRec.length > 0 ? `
          <div class="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-center gap-3 text-xs sm:text-sm text-indigo-700 dark:text-indigo-200">
              <i data-lucide="repeat" class="w-5 h-5 text-indigo-500 shrink-0"></i>
              <span><strong>${dueRec.length} Recurring Bill(s) Due:</strong> ${dueRec.map(r => `${this.esc(r.title)} (${this.fmtCurrency(r.amount)})`).join(', ')}</span>
            </div>
            <button onclick="MM.logAllDue()" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white shrink-0">Log All Due</button>
          </div>
        ` : ''}

        ${pct >= 80 ? `
          <div class="p-4 rounded-2xl ${pct >= 100 ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-200' : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-200'} border flex items-center gap-3 text-xs sm:text-sm">
            <i data-lucide="alert-triangle" class="w-5 h-5 shrink-0"></i>
            <span><strong>${pct >= 100 ? 'Monthly Budget Exceeded!' : 'Budget Warning (80%+):'}</strong> You have used <strong>${pct.toFixed(1)}%</strong> of your ${this.fmtCurrency(budget)} monthly limit.</span>
          </div>
        ` : ''}

        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          ${this._statCard('Today Spend', this.fmtCurrency(todayTotal), 'calendar-days', 'emerald')}
          ${this._statCard('This Week', this.fmtCurrency(weekTotal), 'calendar-range', 'indigo')}
          ${this._statCard('This Month', this.fmtCurrency(monthTotal), 'trending-up', 'amber')}
          ${this._statCard(remaining >= 0 ? 'Remaining Budget' : 'Over Budget', this.fmtCurrency(Math.abs(remaining)), 'piggy-bank', remaining >= 0 ? 'teal' : 'rose')}
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div class="lg:col-span-2 glass-card rounded-3xl p-5 sm:p-6">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 class="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <i data-lucide="activity" class="w-5 h-5 text-emerald-500"></i>
                  <span>Interactive Expense Analytics</span>
                </h3>
                <p class="text-xs text-slate-500">Visual spending trends &amp; category breakdown</p>
              </div>
              <div class="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold self-start">
                ${['daily', 'weekly', 'monthly', 'category'].map(t => `
                  <button onclick="MM.setChartTab('${t}')" class="px-2.5 py-1.5 rounded-lg capitalize transition-all ${this.chartTab === t ? 'bg-white dark:bg-slate-900 text-emerald-500 shadow-sm' : 'text-slate-500'}">${t}</button>
                `).join('')}
              </div>
            </div>
            <div class="h-72 relative"><canvas id="dashMainChart"></canvas></div>
          </div>

          <div class="glass-card rounded-3xl p-6 flex flex-col items-center justify-center text-center">
            <h3 class="text-sm font-extrabold uppercase tracking-wider text-slate-400 mb-4">Monthly Budget Health</h3>
            <div class="relative inline-flex items-center justify-center">
              ${MMCharts.renderRadialGauge(pct, gaugeColor, 164, 14)}
              <div class="absolute inset-0 flex flex-col items-center justify-center">
                <span class="text-3xl font-extrabold font-mono-num text-slate-900 dark:text-white">${Math.round(pct)}%</span>
                <span class="text-[11px] font-semibold text-slate-400">Used</span>
              </div>
            </div>
            <div class="mt-5 w-full space-y-2 text-xs">
              <div class="flex justify-between text-slate-500"><span>Spent</span><span class="font-bold text-slate-900 dark:text-white font-mono-num">${this.fmtCurrency(monthTotal)}</span></div>
              <div class="flex justify-between text-slate-500"><span>Monthly Limit</span><span class="font-bold text-slate-900 dark:text-white font-mono-num">${this.fmtCurrency(budget)}</span></div>
              <div class="flex justify-between text-slate-500"><span>Transactions</span><span class="font-bold text-slate-900 dark:text-white font-mono-num">${exps.length}</span></div>
            </div>
          </div>
        </div>

        <div class="glass-card rounded-3xl p-5 sm:p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Recent Transactions</h3>
            <button onclick="MM.switchTab('expenses')" class="text-xs font-bold text-emerald-500 hover:underline">View All &rarr;</button>
          </div>
          ${recent.length === 0 ? `<div class="py-8 text-center text-xs text-slate-400">No expenses yet. Click "Add Expense" or "Load Sample Data" to start!</div>` : `
            <div class="divide-y divide-slate-100 dark:divide-slate-800/70">
              ${recent.map(e => this._expenseRow(e)).join('')}
            </div>
          `}
        </div>
      </div>
    `;
    MMCharts.renderDashboardChart('dashMainChart', this.chartTab, exps, (v) => this.fmtCurrency(v));
  },

  setChartTab(tab) {
    this.chartTab = tab;
    this.renderCurrentTab();
  },

  _statCard(label, value, icon, color) {
    return `
      <div class="glass-card glass-card-hover rounded-3xl p-5 flex items-center justify-between">
        <div>
          <div class="text-xs font-bold text-slate-400 uppercase tracking-wider">${label}</div>
          <div class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white font-mono-num mt-1">${value}</div>
        </div>
        <div class="w-12 h-12 rounded-2xl bg-${color}-500/15 text-${color}-500 flex items-center justify-center shrink-0">
          <i data-lucide="${icon}" class="w-6 h-6"></i>
        </div>
      </div>
    `;
  },

  _expenseRow(e) {
    const cColor = MMCharts.categoryColors[e.category] || '#64748B';
    return `
      <div class="py-3.5 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-2xl flex items-center justify-center text-white font-bold text-xs shrink-0" style="background:${cColor}">
            ${this.esc(e.category.slice(0, 2).toUpperCase())}
          </div>
          <div class="min-w-0">
            <div class="font-bold text-sm text-slate-900 dark:text-white truncate">${this.esc(e.title)}</div>
            <div class="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap">
              <span>${this.esc(e.category)}</span> &bull; <span>${this.esc(e.payment_method)}</span> &bull; <span>${this.esc(e.expense_date)}</span>
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="font-extrabold text-sm font-mono-num text-slate-900 dark:text-white">${this.fmtCurrency(e.amount)}</span>
          <button onclick="MM.openExpenseModal('${e.id}')" class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-indigo-500"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
          <button onclick="MM.deleteExpense('${e.id}')" class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-rose-500"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
        </div>
      </div>
    `;
  },

  // ================= EXPENSES =================
  renderExpenses(main) {
    let list = [...this.state.expenses];
    const f = this.filters;
    if (f.q) list = list.filter(e => (e.title + ' ' + (e.description || '')).toLowerCase().includes(f.q.toLowerCase()));
    if (f.category !== 'ALL') list = list.filter(e => e.category === f.category);
    if (f.method !== 'ALL') list = list.filter(e => e.payment_method === f.method);

    if (f.sort === 'oldest') list.sort((a, b) => a.expense_date.localeCompare(b.expense_date));
    else if (f.sort === 'highest') list.sort((a, b) => Number(b.amount) - Number(a.amount));
    else if (f.sort === 'lowest') list.sort((a, b) => Number(a.amount) - Number(b.amount));
    else list.sort((a, b) => b.expense_date.localeCompare(a.expense_date));

    const total = list.reduce((a, b) => a + Number(b.amount), 0);

    main.innerHTML = `
      <div class="space-y-5 animate-view">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-2xl font-extrabold text-slate-900 dark:text-white">Expense Ledger</h2>
            <p class="text-xs text-slate-500">${list.length} transaction(s) &bull; Total: <strong class="font-mono-num">${this.fmtCurrency(total)}</strong></p>
          </div>
          <div class="flex gap-2">
            <button onclick="MM.exportCSV()" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800">Export CSV</button>
            <button onclick="MM.openExpenseModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">+ Add Expense</button>
          </div>
        </div>

        <div class="glass-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input type="text" placeholder="Search title or notes..." value="${this.esc(f.q)}" oninput="MM.filters.q=this.value; MM.renderCurrentTab()" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
          <select onchange="MM.filters.category=this.value; MM.renderCurrentTab()" class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
            <option value="ALL">All Categories</option>
            ${this.CATEGORIES.map(c => `<option value="${c}" ${f.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
          <select onchange="MM.filters.method=this.value; MM.renderCurrentTab()" class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
            <option value="ALL">All Payment Methods</option>
            ${this.METHODS.map(m => `<option value="${m}" ${f.method === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
          <select onchange="MM.filters.sort=this.value; MM.renderCurrentTab()" class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
            <option value="newest" ${f.sort === 'newest' ? 'selected' : ''}>Newest First</option>
            <option value="oldest" ${f.sort === 'oldest' ? 'selected' : ''}>Oldest First</option>
            <option value="highest" ${f.sort === 'highest' ? 'selected' : ''}>Highest Amount</option>
            <option value="lowest" ${f.sort === 'lowest' ? 'selected' : ''}>Lowest Amount</option>
          </select>
        </div>

        <div class="glass-card rounded-3xl p-5">
          ${list.length === 0 ? `<div class="py-10 text-center text-xs text-slate-400">No matching expenses found.</div>` : `
            <div class="divide-y divide-slate-100 dark:divide-slate-800/70">
              ${list.map(e => this._expenseRow(e)).join('')}
            </div>
          `}
        </div>
      </div>
    `;
  },

  // ================= BUDGET & GOALS =================
  renderBudget(main) {
    const ym = this.todayStr().slice(0, 7);
    const monthExps = this.state.expenses.filter(e => (e.expense_date || '').startsWith(ym));
    const catSpent = {};
    monthExps.forEach(e => { catSpent[e.category] = (catSpent[e.category] || 0) + Number(e.amount); });
    const catBudgets = this.state.settings.category_budgets || {};

    main.innerHTML = `
      <div class="space-y-6 animate-view">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-2xl font-extrabold text-slate-900 dark:text-white">Budgets &amp; Savings Goals</h2>
            <p class="text-xs text-slate-500">Control monthly limits and track your savings milestones.</p>
          </div>
          <button onclick="MM.openGoalModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white self-start">+ New Savings Goal</button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          ${this.state.goals.length === 0 ? `<div class="col-span-full glass-card rounded-3xl p-8 text-center text-xs text-slate-400">No savings goals yet. Create one to start tracking!</div>` : this.state.goals.map(g => {
            const pct = g.target_amount > 0 ? Math.min(100, (Number(g.current_amount) / Number(g.target_amount)) * 100) : 0;
            return `
              <div class="glass-card rounded-3xl p-5 flex items-center gap-4">
                <div class="relative inline-flex items-center justify-center shrink-0">
                  ${MMCharts.renderRadialGauge(pct, g.color || '#10B981', 76, 8)}
                  <span class="absolute text-xs font-extrabold font-mono-num">${Math.round(pct)}%</span>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="font-extrabold text-sm text-slate-900 dark:text-white truncate">${this.esc(g.name)}</div>
                  <div class="text-xs text-slate-500 font-mono-num mt-0.5">${this.fmtCurrency(g.current_amount)} / ${this.fmtCurrency(g.target_amount)}</div>
                  <div class="flex gap-2 mt-2.5">
                    <button onclick="MM.contributeGoal('${g.id}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-500">+ Add Funds</button>
                    <button onclick="MM.deleteGoal('${g.id}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/10 text-rose-500">Delete</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Monthly Category Limits</h3>
            <div class="flex items-center gap-2">
              <span class="text-xs text-slate-500">Overall Limit:</span>
              <input type="number" id="overallBudgetInp" value="${Number(this.state.settings.overall_monthly_budget)}" class="w-32 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold font-mono-num">
              <button onclick="MM.saveBudgetLimits()" class="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white">Save Limits</button>
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${this.CATEGORIES.map(cat => {
              const limit = Number(catBudgets[cat] ?? 5000);
              const spent = Number(catSpent[cat] ?? 0);
              const pct = limit > 0 ? Math.min(100, (spent / limit) * 100) : 0;
              const barColor = spent > limit ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500';
              return `
                <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
                  <div class="flex items-center justify-between text-xs mb-2">
                    <span class="font-bold text-slate-900 dark:text-white">${cat}</span>
                    <div class="flex items-center gap-2">
                      <span class="font-mono-num text-slate-500">${this.fmtCurrency(spent)} /</span>
                      <input type="number" data-cat-budget="${cat}" value="${limit}" class="w-24 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num">
                    </div>
                  </div>
                  <div class="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div class="h-full ${barColor} rounded-full transition-all duration-500" style="width:${pct}%"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  },

  // ================= RECURRING =================
  renderRecurring(main) {
    main.innerHTML = `
      <div class="space-y-5 animate-view">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-2xl font-extrabold text-slate-900 dark:text-white">Recurring Bills</h2>
            <p class="text-xs text-slate-500">Automate rent, subscriptions, and regular payments.</p>
          </div>
          <button onclick="MM.openRecurringModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">+ Add Recurring</button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${this.state.recurring.length === 0 ? `<div class="col-span-full glass-card rounded-3xl p-8 text-center text-xs text-slate-400">No recurring bills configured.</div>` : this.state.recurring.map(r => `
            <div class="glass-card rounded-3xl p-5 flex items-center justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-extrabold text-sm text-slate-900 dark:text-white">${this.esc(r.title)}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${Number(r.active) ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-200 dark:bg-slate-800 text-slate-400'}">${Number(r.active) ? r.frequency : 'Paused'}</span>
                </div>
                <div class="text-xs text-slate-500 mt-1 font-mono-num">${this.fmtCurrency(r.amount)} &bull; Next Due: <strong>${this.esc(r.next_due_date)}</strong></div>
              </div>
              <div class="flex gap-1.5">
                <button onclick="MM.logRecurring('${r.id}')" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-500/15 text-indigo-500">Log Now</button>
                <button onclick="MM.toggleRecurring('${r.id}')" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800">${Number(r.active) ? 'Pause' : 'Resume'}</button>
                <button onclick="MM.deleteRecurring('${r.id}')" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-500/10 text-rose-500">Del</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  },

  // ================= REPORTS =================
  renderReports(main) {
    const today = this.todayStr();
    const exps = this.state.expenses.filter(e => {
      if (this.reportPeriod === 'today') return e.expense_date === today;
      if (this.reportPeriod === 'month') return (e.expense_date || '').startsWith(today.slice(0, 7));
      if (this.reportPeriod === 'year') return (e.expense_date || '').startsWith(today.slice(0, 4));
      return true;
    });
    const total = exps.reduce((a, b) => a + Number(b.amount), 0);

    main.innerHTML = `
      <div class="space-y-6 animate-view">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-2xl font-extrabold text-slate-900 dark:text-white">Reports &amp; Analytics</h2>
            <p class="text-xs text-slate-500">${exps.length} transactions &bull; Total: <strong class="font-mono-num">${this.fmtCurrency(total)}</strong></p>
          </div>
          <div class="flex gap-2 no-print">
            <select onchange="MM.reportPeriod=this.value; MM.renderCurrentTab()" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
              <option value="today" ${this.reportPeriod === 'today' ? 'selected' : ''}>Today</option>
              <option value="month" ${this.reportPeriod === 'month' ? 'selected' : ''}>This Month</option>
              <option value="year" ${this.reportPeriod === 'year' ? 'selected' : ''}>This Year</option>
              <option value="all" ${this.reportPeriod === 'all' ? 'selected' : ''}>All Time</option>
            </select>
            <button onclick="window.print()" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-800 text-white">Print</button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="glass-card rounded-3xl p-5">
            <h3 class="text-sm font-extrabold mb-3">Category Distribution</h3>
            <div class="h-72"><canvas id="repCatChart"></canvas></div>
          </div>
          <div class="glass-card rounded-3xl p-5">
            <h3 class="text-sm font-extrabold mb-3">Monthly Trend</h3>
            <div class="h-72"><canvas id="repMonthChart"></canvas></div>
          </div>
        </div>
      </div>
    `;
    MMCharts.renderDashboardChart('repCatChart', 'category', exps, v => this.fmtCurrency(v));
    MMCharts.renderDashboardChart('repMonthChart', 'monthly', exps, v => this.fmtCurrency(v));
  },

  // ================= SETTINGS =================
  renderSettings(main) {
    const s = this.state.settings;
    main.innerHTML = `
      <div class="space-y-6 max-w-2xl animate-view">
        <div>
          <h2 class="text-2xl font-extrabold text-slate-900 dark:text-white">Preferences &amp; Mobile Storage</h2>
          <p class="text-xs text-slate-500">All data is stored in your mobile device's IndexedDB.</p>
        </div>

        <form onsubmit="MM.saveSettingsForm(event)" class="glass-card rounded-3xl p-6 space-y-4">
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Currency</label>
            <select id="setCurr" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
              ${Object.entries(this.CURRENCIES).map(([k, v]) => `<option value="${k}" ${s.currency === k ? 'selected' : ''}>${v.name}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Theme</label>
            <select id="setTheme" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
              <option value="light" ${s.theme === 'light' ? 'selected' : ''}>Light Mode</option>
              <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Dark Mode</option>
              <option value="system" ${s.theme === 'system' ? 'selected' : ''}>System Default</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Overall Monthly Budget</label>
            <input type="number" id="setBudget" value="${Number(s.overall_monthly_budget)}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-mono-num">
          </div>
          <button type="submit" class="px-6 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 text-white">Save Preferences</button>
        </form>
      </div>
    `;
  },

  // ================= MODALS & ACTIONS =================
  openModal(html) {
    const root = document.getElementById('modalRoot');
    root.innerHTML = `<div class="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 animate-view">${html}</div>`;
    root.classList.remove('hidden');
    root.classList.add('flex');
  },

  closeModal() {
    const root = document.getElementById('modalRoot');
    root.classList.add('hidden');
    root.classList.remove('flex');
  },

  openExpenseModal(editId = '') {
    const exp = editId ? this.state.expenses.find(e => e.id === editId) : null;
    this.openModal(`
      <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mb-4">${exp ? 'Edit Expense' : 'Add New Expense'}</h3>
      <form onsubmit="MM.submitExpense(event, '${editId}')" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">Title</label>
          <input type="text" id="expTitle" required value="${exp ? this.esc(exp.title) : ''}" placeholder="e.g. Coffee, Groceries" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Amount</label>
            <input type="number" step="0.01" id="expAmt" required value="${exp ? Number(exp.amount) : ''}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-mono-num">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Date</label>
            <input type="date" id="expDate" required value="${exp ? this.esc(exp.expense_date) : this.todayStr()}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Category</label>
            <select id="expCat" class="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
              ${this.CATEGORIES.map(c => `<option value="${c}" ${exp && exp.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Payment Method</label>
            <select id="expMethod" class="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
              ${this.METHODS.map(m => `<option value="${m}" ${exp && exp.payment_method === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">Notes (Optional)</label>
          <input type="text" id="expDesc" value="${exp ? this.esc(exp.description || '') : ''}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
        </div>
        <div class="flex justify-end gap-2 pt-3">
          <button type="button" onclick="MM.closeModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">Save Expense</button>
        </div>
      </form>
    `);
  },

  async submitExpense(e, id) {
    e.preventDefault();
    const uid = this.state.user.id;
    const now = Date.now();
    const item = {
      id: id || MMDB.uid('exp'),
      user_id: uid,
      title: document.getElementById('expTitle').value.trim(),
      amount: Number(document.getElementById('expAmt').value),
      expense_date: document.getElementById('expDate').value,
      category: document.getElementById('expCat').value,
      payment_method: document.getElementById('expMethod').value,
      description: document.getElementById('expDesc').value.trim(),
      created_at: now,
      updated_at: now,
    };
    await MMDB.put('expenses', item);
    await MMDB.logEvent(id ? 'EXPENSE_UPDATED' : 'EXPENSE_ADDED', id ? 'Expense Updated' : 'New Expense Added', `${this.state.user.name} saved '${item.title}' (${item.amount}).`, uid, this.state.user.email);
    this.toast('Expense saved!', 'success');
    this.closeModal();
    await this.refreshState();
    this.renderCurrentTab();
  },

  async deleteExpense(id) {
    if (!confirm('Delete this expense?')) return;
    await MMDB.del('expenses', id);
    await MMDB.logEvent('EXPENSE_DELETED', 'Expense Deleted', `Deleted expense ${id}.`, this.state.user.id, this.state.user.email);
    this.toast('Expense deleted', 'info');
    await this.refreshState();
    this.renderCurrentTab();
  },

  async loadSampleData() {
    const uid = this.state.user.id;
    const now = Date.now();
    const samples = [
      ['Artisan Coffee & Croissant', 420, 'Food', 0, 'UPI'],
      ['Metro Smart Card Recharge', 800, 'Transportation', 1, 'UPI'],
      ['Fresh Groceries & Produce', 2450, 'Food', 2, 'Debit Card'],
      ['Electricity & Fiber Bill', 3150, 'Bills', 3, 'Bank Transfer'],
      ['Cloud & AI Productivity Sub', 1650, 'Education', 4, 'Credit Card'],
      ['Cinema IMAX Tickets', 1100, 'Entertainment', 5, 'Credit Card'],
      ['Running Shoes', 4299, 'Shopping', 8, 'Credit Card'],
    ];
    for (const s of samples) {
      const d = new Date();
      d.setDate(d.getDate() - s[3]);
      await MMDB.put('expenses', {
        id: MMDB.uid('exp'), user_id: uid, title: s[0], amount: s[1], category: s[2],
        expense_date: d.toISOString().slice(0, 10), payment_method: s[4], description: 'Sample', created_at: now, updated_at: now
      });
    }
    await MMDB.put('savings_goals', {
      id: MMDB.uid('goal'), user_id: uid, name: 'Emergency Reserve Fund', target_amount: 100000, current_amount: 42000, color: '#10B981', created_at: now
    });
    this.toast('Sample data loaded!', 'success');
    await this.refreshState();
    this.renderCurrentTab();
  },

  openGoalModal() {
    this.openModal(`
      <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mb-4">New Savings Goal</h3>
      <form onsubmit="MM.submitGoal(event)" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">Goal Name</label>
          <input type="text" id="gName" required placeholder="e.g. Emergency Fund" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Target Amount</label>
            <input type="number" id="gTarget" required class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-mono-num">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Saved So Far</label>
            <input type="number" id="gCurr" value="0" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-mono-num">
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3">
          <button type="button" onclick="MM.closeModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">Create Goal</button>
        </div>
      </form>
    `);
  },

  async submitGoal(e) {
    e.preventDefault();
    await MMDB.put('savings_goals', {
      id: MMDB.uid('goal'),
      user_id: this.state.user.id,
      name: document.getElementById('gName').value.trim(),
      target_amount: Number(document.getElementById('gTarget').value),
      current_amount: Number(document.getElementById('gCurr').value),
      color: '#10B981',
      created_at: Date.now()
    });
    this.toast('Savings goal created!', 'success');
    this.closeModal();
    await this.refreshState();
    this.renderCurrentTab();
  },

  async contributeGoal(id) {
    const amt = prompt('Enter amount to add:');
    if (!amt || Number(amt) <= 0) return;
    const g = await MMDB.get('savings_goals', id);
    if (!g) return;
    g.current_amount = Number(g.current_amount) + Number(amt);
    await MMDB.put('savings_goals', g);
    this.toast('Funds added!', 'success');
    await this.refreshState();
    this.renderCurrentTab();
  },

  async deleteGoal(id) {
    if (!confirm('Delete this savings goal?')) return;
    await MMDB.del('savings_goals', id);
    await this.refreshState();
    this.renderCurrentTab();
  },

  async saveBudgetLimits() {
    this.state.settings.overall_monthly_budget = Number(document.getElementById('overallBudgetInp').value) || 50000;
    const cats = {};
    document.querySelectorAll('[data-cat-budget]').forEach(inp => {
      cats[inp.dataset.catBudget] = Number(inp.value) || 0;
    });
    this.state.settings.category_budgets = cats;
    await MMDB.put('user_settings', this.state.settings);
    this.toast('Budget limits saved!', 'success');
    this.renderCurrentTab();
  },

  openRecurringModal() {
    this.openModal(`
      <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mb-4">Add Recurring Bill</h3>
      <form onsubmit="MM.submitRecurring(event)" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">Bill Title</label>
          <input type="text" id="rTitle" required placeholder="e.g. Internet Fiber, Rent" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Amount</label>
            <input type="number" step="0.01" id="rAmt" required class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-mono-num">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Frequency</label>
            <select id="rFreq" class="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
              <option value="daily">Daily</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Category</label>
            <select id="rCat" class="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
              ${this.CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Next Due Date</label>
            <input type="date" id="rDue" value="${this.todayStr()}" class="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3">
          <button type="button" onclick="MM.closeModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">Save Bill</button>
        </div>
      </form>
    `);
  },

  async submitRecurring(e) {
    e.preventDefault();
    await MMDB.put('recurring_expenses', {
      id: MMDB.uid('rec'),
      user_id: this.state.user.id,
      title: document.getElementById('rTitle').value.trim(),
      amount: Number(document.getElementById('rAmt').value),
      frequency: document.getElementById('rFreq').value,
      category: document.getElementById('rCat').value,
      payment_method: 'UPI',
      next_due_date: document.getElementById('rDue').value,
      active: 1,
      created_at: Date.now()
    });
    this.toast('Recurring bill saved!', 'success');
    this.closeModal();
    await this.refreshState();
    this.renderCurrentTab();
  },

  _advanceDate(dateStr, freq) {
    const d = new Date(dateStr || this.todayStr());
    if (freq === 'daily') d.setDate(d.getDate() + 1);
    else if (freq === 'weekly') d.setDate(d.getDate() + 7);
    else if (freq === 'yearly') d.setFullYear(d.getFullYear() + 1);
    else d.setMonth(d.getMonth() + 1);
    return d.toISOString().slice(0, 10);
  },

  async logRecurring(id) {
    const r = await MMDB.get('recurring_expenses', id);
    if (!r) return;
    await MMDB.put('expenses', {
      id: MMDB.uid('exp'), user_id: this.state.user.id, title: r.title, amount: r.amount,
      category: r.category, expense_date: this.todayStr(), payment_method: r.payment_method || 'UPI',
      description: 'Recurring bill', created_at: Date.now(), updated_at: Date.now()
    });
    r.next_due_date = this._advanceDate(r.next_due_date, r.frequency);
    await MMDB.put('recurring_expenses', r);
    this.toast('Recurring bill logged!', 'success');
    await this.refreshState();
    this.renderCurrentTab();
  },

  async logAllDue() {
    const today = this.todayStr();
    let cnt = 0;
    for (const r of this.state.recurring) {
      if (Number(r.active) === 1 && r.next_due_date <= today) {
        await this.logRecurring(r.id);
        cnt++;
      }
    }
    this.toast(`Logged ${cnt} due bill(s)!`, 'success');
  },

  async toggleRecurring(id) {
    const r = await MMDB.get('recurring_expenses', id);
    if (!r) return;
    r.active = Number(r.active) ? 0 : 1;
    await MMDB.put('recurring_expenses', r);
    await this.refreshState();
    this.renderCurrentTab();
  },

  async deleteRecurring(id) {
    if (!confirm('Delete this recurring bill?')) return;
    await MMDB.del('recurring_expenses', id);
    await this.refreshState();
    this.renderCurrentTab();
  },

  async saveSettingsForm(e) {
    e.preventDefault();
    this.state.settings.currency = document.getElementById('setCurr').value;
    this.state.settings.theme = document.getElementById('setTheme').value;
    this.state.settings.overall_monthly_budget = Number(document.getElementById('setBudget').value) || 50000;
    await MMDB.put('user_settings', this.state.settings);
    this.applyTheme();
    this.toast('Preferences saved!', 'success');
  },

  exportCSV() {
    const rows = [['Date', 'Title', 'Category', 'Method', 'Amount', 'Description']];
    this.state.expenses.forEach(e => rows.push([e.expense_date, e.title, e.category, e.payment_method, e.amount, e.description || '']));
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `moneymanager-expenses-${this.todayStr()}.csv`;
    a.click();
  },

  toast(msg, type = 'info') {
    const root = document.getElementById('toastRoot');
    const colors = {
      success: 'bg-emerald-600 text-white',
      error: 'bg-rose-600 text-white',
      info: 'bg-slate-900 dark:bg-slate-800 text-white border border-slate-700',
    };
    const el = document.createElement('div');
    el.className = `pointer-events-auto px-4 py-3 rounded-2xl shadow-xl text-xs font-bold ${colors[type] || colors.info} animate-view`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }
};

document.addEventListener('DOMContentLoaded', () => MM.init());
