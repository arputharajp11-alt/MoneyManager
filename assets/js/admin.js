/**
 * MoneyManager Admin Control Center (Users, Passwords, SMTP, DB Manager, Event Logs)
 */

window.MMAdmin = {
  subTab: 'users',
  users: [],
  smtp: {},
  events: [],
  dbTables: [],
  dbDriver: 'sqlite',
  activeTable: 'users',
  dbBrowseData: null,

  async render(container) {
    container.innerHTML = `
      <div class="space-y-6 animate-view">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
              <span class="p-2 rounded-xl bg-emerald-500/15 text-emerald-500"><i data-lucide="shield-check" class="w-6 h-6"></i></span>
              <span>Admin Control Center</span>
            </h2>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              1-Admin control over users, passwords, SMTP email alerts, and the entire database.
            </p>
          </div>
          <a href="api.php?action=admin_db_export" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 dark:hover:bg-slate-700 shadow-sm transition-all self-start">
            <i data-lucide="download" class="w-4 h-4 text-emerald-400"></i>
            <span>Export Full DB Backup</span>
          </a>
        </div>

        <!-- Admin Sub-Navigation -->
        <div class="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
          ${this._tabBtn('users', 'users', 'Users & Passwords')}
          ${this._tabBtn('smtp', 'mail', 'SMTP & Notifications')}
          ${this._tabBtn('db', 'database', 'Database Manager')}
          ${this._tabBtn('events', 'activity', 'All Event Logs')}
        </div>

        <div id="adminSubContent">
          <div class="py-12 text-center text-sm text-slate-400">Loading admin panel...</div>
        </div>
      </div>
    `;
    lucide.createIcons();
    await this.loadSubTab();
  },

  _tabBtn(id, icon, label) {
    const active = this.subTab === id;
    return `
      <button onclick="MMAdmin.switchSubTab('${id}')" class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
        active
          ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
      }">
        <i data-lucide="${icon}" class="w-4 h-4"></i>
        <span>${label}</span>
      </button>
    `;
  },

  async switchSubTab(tab) {
    this.subTab = tab;
    await this.render(document.getElementById('mainView'));
  },

  async loadSubTab() {
    const box = document.getElementById('adminSubContent');
    if (!box) return;
    if (this.subTab === 'users') await this.renderUsers(box);
    else if (this.subTab === 'smtp') await this.renderSmtp(box);
    else if (this.subTab === 'db') await this.renderDbManager(box);
    else if (this.subTab === 'events') await this.renderEvents(box);
    lucide.createIcons();
  },

  // ================= 1. USERS & PASSWORDS =================
  async renderUsers(box) {
    const res = await MM.api('admin_get_users');
    if (!res.ok) { box.innerHTML = `<div class="p-4 text-rose-500">${res.error}</div>`; return; }
    this.users = res.users || [];

    const activeCnt = this.users.filter(u => u.status === 'active').length;
    const suspCnt = this.users.length - activeCnt;

    box.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs font-bold text-slate-400 uppercase">Total Users</div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${this.users.length}</div>
        </div>
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs font-bold text-emerald-500 uppercase">Active Accounts</div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${activeCnt}</div>
        </div>
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs font-bold text-rose-500 uppercase">Suspended</div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${suspCnt}</div>
        </div>
      </div>

      <div class="glass-card rounded-3xl p-5 sm:p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Manage Users &amp; Passwords</h3>
            <p class="text-xs text-slate-500">Create accounts, reset any user's password, or suspend access.</p>
          </div>
          <button onclick="MMAdmin.openCreateUserModal()" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm">
            <i data-lucide="user-plus" class="w-4 h-4"></i>
            <span>Add New User</span>
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase text-[11px]">
                <th class="py-3 px-3">User</th>
                <th class="py-3 px-3">Role</th>
                <th class="py-3 px-3">Status</th>
                <th class="py-3 px-3">Expenses</th>
                <th class="py-3 px-3">Last Login</th>
                <th class="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800/70">
              ${this.users.map(u => `
                <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <td class="py-3.5 px-3">
                    <div class="flex items-center gap-2.5">
                      <div class="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0" style="background:${MM.esc(u.avatar_color || '#10B981')}">${MM.esc(u.name.charAt(0).toUpperCase())}</div>
                      <div>
                        <div class="font-bold text-slate-900 dark:text-white">${MM.esc(u.name)}</div>
                        <div class="text-[11px] text-slate-400">${MM.esc(u.email)}</div>
                      </div>
                    </div>
                  </td>
                  <td class="py-3.5 px-3">
                    <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${u.role === 'admin' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${MM.esc(u.role)}</span>
                  </td>
                  <td class="py-3.5 px-3">
                    <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${u.status === 'active' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}">${MM.esc(u.status)}</span>
                  </td>
                  <td class="py-3.5 px-3 font-mono-num">${u.expense_count} (${MM.fmtCurrency(u.expense_total)})</td>
                  <td class="py-3.5 px-3 text-slate-400">${u.last_login ? MM.esc(u.last_login) : 'Never'}</td>
                  <td class="py-3.5 px-3 text-right space-x-1 whitespace-nowrap">
                    <button onclick="MMAdmin.openResetPasswordModal(${u.id}, '${MM.esc(u.email)}')" class="px-2.5 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 font-bold" title="Reset Password">
                      Reset Pass
                    </button>
                    ${u.role !== 'admin' ? `
                      <button onclick="MMAdmin.toggleUser(${u.id})" class="px-2.5 py-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 font-bold">
                        ${u.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                      <button onclick="MMAdmin.deleteUser(${u.id}, '${MM.esc(u.email)}')" class="px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 font-bold">
                        Delete
                      </button>
                    ` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  openCreateUserModal() {
    MM.openModal(`
      <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mb-4">Create New User</h3>
      <form onsubmit="MMAdmin.submitCreateUser(event)" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">Full Name</label>
          <input type="text" id="cuName" required class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">Email Address</label>
          <input type="email" id="cuEmail" required class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">Initial Password (min 6 chars)</label>
          <input type="password" id="cuPass" required minlength="6" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
        </div>
        <div class="flex justify-end gap-2 pt-3">
          <button type="button" onclick="MM.closeModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">Create User</button>
        </div>
      </form>
    `);
  },

  async submitCreateUser(e) {
    e.preventDefault();
    const res = await MM.api('admin_create_user', {
      name: document.getElementById('cuName').value,
      email: document.getElementById('cuEmail').value,
      password: document.getElementById('cuPass').value,
    }, 'POST');
    if (res.ok) {
      MM.toast('User created successfully', 'success');
      MM.closeModal();
      this.loadSubTab();
    } else {
      MM.toast(res.error || 'Failed to create user', 'error');
    }
  },

  openResetPasswordModal(uid, email) {
    MM.openModal(`
      <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mb-1">Reset User Password</h3>
      <p class="text-xs text-slate-500 mb-4">Target: <strong>${MM.esc(email)}</strong></p>
      <form onsubmit="MMAdmin.submitResetPassword(event, ${uid})" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">New Password (min 6 chars)</label>
          <input type="text" id="rpPass" required minlength="6" placeholder="Enter new password" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
        </div>
        <label class="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" id="rpNotify" checked class="rounded text-emerald-500">
          <span>Email the new password to this user via SMTP</span>
        </label>
        <div class="flex justify-end gap-2 pt-3">
          <button type="button" onclick="MM.closeModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white">Update Password</button>
        </div>
      </form>
    `);
  },

  async submitResetPassword(e, uid) {
    e.preventDefault();
    const res = await MM.api('admin_reset_password', {
      target_user_id: uid,
      new_password: document.getElementById('rpPass').value,
      notify_user: document.getElementById('rpNotify').checked,
    }, 'POST');
    if (res.ok) {
      MM.toast(res.message || 'Password updated', 'success');
      MM.closeModal();
    } else {
      MM.toast(res.error || 'Failed to reset password', 'error');
    }
  },

  async toggleUser(uid) {
    const res = await MM.api('admin_toggle_user', { target_user_id: uid }, 'POST');
    if (res.ok) { MM.toast('User status updated', 'success'); this.loadSubTab(); }
    else MM.toast(res.error, 'error');
  },

  async deleteUser(uid, email) {
    if (!confirm(`Permanently delete user ${email} and all their expenses?`)) return;
    const res = await MM.api('admin_delete_user', { target_user_id: uid }, 'POST');
    if (res.ok) { MM.toast('User deleted', 'success'); this.loadSubTab(); }
    else MM.toast(res.error, 'error');
  },

  // ================= 2. SMTP & EMAIL NOTIFICATIONS =================
  async renderSmtp(box) {
    const res = await MM.api('admin_get_smtp');
    if (!res.ok) { box.innerHTML = `<div class="p-4 text-rose-500">${res.error}</div>`; return; }
    const s = res.smtp || {};

    box.innerHTML = `
      <div class="glass-card rounded-3xl p-5 sm:p-6 max-w-3xl">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white">SMTP Mail Server &amp; Event Alerts</h3>
            <p class="text-xs text-slate-500">Enter your email &amp; app password to enable Forgot Password emails and Admin event alerts.</p>
          </div>
          <div class="flex gap-2">
            <button type="button" onclick="MMAdmin.fillSmtpPreset('gmail')" class="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-emerald-500/15 hover:text-emerald-500">Gmail Preset</button>
            <button type="button" onclick="MMAdmin.fillSmtpPreset('outlook')" class="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-indigo-500/15 hover:text-indigo-500">Outlook Preset</button>
          </div>
        </div>

        <form onsubmit="MMAdmin.saveSmtp(event)" class="space-y-4">
          <div class="flex flex-wrap gap-5 p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/60">
            <label class="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" id="smtpEnabled" ${Number(s.enabled) ? 'checked' : ''} class="w-4 h-4 rounded text-emerald-500">
              <span>Enable SMTP Email Sending</span>
            </label>
            <label class="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" id="smtpNotifyAll" ${Number(s.notify_all_events) ? 'checked' : ''} class="w-4 h-4 rounded text-emerald-500">
              <span>Notify Admin on ALL Events (Logins, Expenses, Resets, Budgets)</span>
            </label>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="sm:col-span-2">
              <label class="block text-xs font-bold text-slate-500 mb-1">SMTP Host</label>
              <input type="text" id="smtpHost" value="${MM.esc(s.host || '')}" placeholder="smtp.gmail.com" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-bold text-slate-500 mb-1">Port</label>
                <input type="number" id="smtpPort" value="${MM.esc(String(s.port || 587))}" class="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-500 mb-1">Security</label>
                <select id="smtpEnc" class="w-full px-2.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
                  <option value="tls" ${s.encryption === 'tls' ? 'selected' : ''}>TLS (587)</option>
                  <option value="ssl" ${s.encryption === 'ssl' ? 'selected' : ''}>SSL (465)</option>
                  <option value="none" ${s.encryption === 'none' ? 'selected' : ''}>None</option>
                </select>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">SMTP Email / Username</label>
              <input type="text" id="smtpUser" value="${MM.esc(s.username || '')}" placeholder="yourname@gmail.com" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">SMTP Password / App Password ${s.has_password ? '<span class="text-emerald-500">(Saved)</span>' : ''}</label>
              <input type="password" id="smtpPass" placeholder="${s.has_password ? 'Leave blank to keep existing' : 'Enter SMTP / App password'}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">From Name</label>
              <input type="text" id="smtpFromName" value="${MM.esc(s.from_name || 'MoneyManager')}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">From Email</label>
              <input type="email" id="smtpFromEmail" value="${MM.esc(s.from_email || '')}" placeholder="same as username" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Admin Alert Email</label>
              <input type="email" id="smtpAdminEmail" value="${MM.esc(s.admin_email || '')}" placeholder="admin@example.com" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button type="button" onclick="MMAdmin.testSmtp()" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm">
              <i data-lucide="send" class="w-4 h-4"></i>
              <span>Send Test Email</span>
            </button>
            <button type="submit" class="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md">
              <i data-lucide="save" class="w-4 h-4"></i>
              <span>Save SMTP Settings</span>
            </button>
          </div>
        </form>
      </div>
    `;
  },

  fillSmtpPreset(type) {
    if (type === 'gmail') {
      document.getElementById('smtpHost').value = 'smtp.gmail.com';
      document.getElementById('smtpPort').value = '587';
      document.getElementById('smtpEnc').value = 'tls';
    } else if (type === 'outlook') {
      document.getElementById('smtpHost').value = 'smtp.office365.com';
      document.getElementById('smtpPort').value = '587';
      document.getElementById('smtpEnc').value = 'tls';
    }
    MM.toast(`Applied ${type.toUpperCase()} SMTP preset. Remember to use an App Password if 2FA is enabled.`, 'info');
  },

  async saveSmtp(e) {
    e.preventDefault();
    const res = await MM.api('admin_save_smtp', {
      enabled: document.getElementById('smtpEnabled').checked,
      notify_all_events: document.getElementById('smtpNotifyAll').checked,
      host: document.getElementById('smtpHost').value,
      port: Number(document.getElementById('smtpPort').value),
      encryption: document.getElementById('smtpEnc').value,
      username: document.getElementById('smtpUser').value,
      password: document.getElementById('smtpPass').value,
      from_name: document.getElementById('smtpFromName').value,
      from_email: document.getElementById('smtpFromEmail').value,
      admin_email: document.getElementById('smtpAdminEmail').value,
    }, 'POST');
    if (res.ok) MM.toast('SMTP settings saved!', 'success');
    else MM.toast(res.error || 'Failed to save SMTP settings', 'error');
  },

  async testSmtp() {
    const to = document.getElementById('smtpAdminEmail').value || MM_BOOT.user.email;
    MM.toast(`Sending test email to ${to}...`, 'info');
    const res = await MM.api('admin_test_smtp', { test_email: to }, 'POST');
    if (res.ok) MM.toast(res.message, 'success');
    else MM.toast(res.error || 'SMTP test failed', 'error');
  },

  // ================= 3. FRONTEND DATABASE MANAGER =================
  async renderDbManager(box) {
    const tRes = await MM.api('admin_db_tables');
    if (!tRes.ok) { box.innerHTML = `<div class="p-4 text-rose-500">${tRes.error}</div>`; return; }
    this.dbTables = tRes.tables || [];
    this.dbDriver = tRes.driver || 'sqlite';

    box.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-5">
        <!-- Tables List -->
        <div class="glass-card rounded-3xl p-4 space-y-2 h-fit">
          <div class="flex items-center justify-between px-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <span class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Tables (${MM.esc(this.dbDriver.toUpperCase())})</span>
          </div>
          ${this.dbTables.map(t => `
            <button onclick="MMAdmin.selectDbTable('${t.name}')" class="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              this.activeTable === t.name
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }">
              <span class="truncate">${MM.esc(t.name)}</span>
              <span class="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px]">${t.rows}</span>
            </button>
          `).join('')}
        </div>

        <!-- Table Browser + SQL Runner -->
        <div class="lg:col-span-3 space-y-5 min-w-0">
          <div id="dbTableBrowser" class="glass-card rounded-3xl p-5">Loading table...</div>

          <div class="glass-card rounded-3xl p-5 space-y-3">
            <div class="flex items-center justify-between">
              <h4 class="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <i data-lucide="terminal" class="w-4 h-4 text-emerald-500"></i>
                <span>SQL Query Console (Full DB Control)</span>
              </h4>
              <button onclick="document.getElementById('sqlInput').value='SELECT id, name, email, role, status FROM users;'" class="text-[11px] font-bold text-emerald-500 hover:underline">Sample Query</button>
            </div>
            <textarea id="sqlInput" rows="3" placeholder="SELECT * FROM expenses LIMIT 10;" class="w-full p-3 rounded-xl bg-slate-900 text-emerald-300 font-mono-num text-xs border border-slate-700 focus:outline-none focus:border-emerald-500"></textarea>
            <div class="flex justify-end">
              <button onclick="MMAdmin.runSql()" class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white">Execute SQL</button>
            </div>
            <div id="sqlResult" class="overflow-x-auto text-xs"></div>
          </div>
        </div>
      </div>
    `;
    await this.selectDbTable(this.activeTable);
  },

  async selectDbTable(table, page = 1) {
    this.activeTable = table;
    const res = await MM.api(`admin_db_browse&table=${encodeURIComponent(table)}&page=${page}`);
    const box = document.getElementById('dbTableBrowser');
    if (!box) return;
    if (!res.ok) { box.innerHTML = `<div class="text-rose-500 text-xs">${res.error}</div>`; return; }

    this.dbBrowseData = res;
    const pkCol = (res.columns.find(c => c.pk) || res.columns[0] || {}).name || 'id';

    box.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h4 class="text-base font-extrabold text-slate-900 dark:text-white">Table: <span class="text-emerald-500">${MM.esc(table)}</span></h4>
          <p class="text-[11px] text-slate-400">${res.total} total row(s) &bull; Page ${res.page}</p>
        </div>
        <button onclick="MMAdmin.openDbRowModal()" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white">+ Insert Row</button>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px]">
              ${res.columns.map(c => `<th class="py-2 px-2.5 whitespace-nowrap">${MM.esc(c.name)}${c.pk ? ' 🔑' : ''}</th>`).join('')}
              <th class="py-2 px-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800/70">
            ${res.rows.length === 0 ? `<tr><td colspan="${res.columns.length + 1}" class="py-6 text-center text-slate-400">No rows in this table.</td></tr>` : res.rows.map((r, idx) => `
              <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                ${res.columns.map(c => {
                  let val = r[c.name] === null ? '<span class="text-slate-400 italic">NULL</span>' : MM.esc(String(r[c.name]).slice(0, 60));
                  return `<td class="py-2.5 px-2.5 max-w-[180px] truncate font-mono-num">${val}</td>`;
                }).join('')}
                <td class="py-2.5 px-2.5 text-right whitespace-nowrap space-x-1">
                  <button onclick="MMAdmin.openDbRowModal(${idx})" class="px-2 py-1 rounded-lg bg-indigo-500/10 text-indigo-500 font-bold">Edit</button>
                  <button onclick="MMAdmin.deleteDbRow('${MM.esc(table)}', '${MM.esc(pkCol)}', '${MM.esc(String(r[pkCol] ?? ''))}')" class="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-500 font-bold">Del</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  },

  openDbRowModal(rowIdx = null) {
    const data = this.dbBrowseData;
    const isEdit = rowIdx !== null;
    const row = isEdit ? data.rows[rowIdx] : {};
    const pkCol = (data.columns.find(c => c.pk) || data.columns[0] || {}).name || 'id';

    MM.openModal(`
      <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mb-4">${isEdit ? 'Edit Row' : 'Insert Row'} in ${MM.esc(data.table)}</h3>
      <form onsubmit="MMAdmin.saveDbRow(event, '${MM.esc(data.table)}', '${MM.esc(pkCol)}', '${isEdit ? MM.esc(String(row[pkCol] ?? '')) : ''}')" class="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
        ${data.columns.map(c => `
          <div>
            <label class="block text-[11px] font-bold text-slate-500 mb-1">${MM.esc(c.name)} <span class="text-slate-400 font-normal">(${MM.esc(c.type)})</span></label>
            <input type="text" data-col="${MM.esc(c.name)}" value="${isEdit && row[c.name] !== null ? MM.esc(String(row[c.name])) : ''}" class="db-col-input w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num">
          </div>
        `).join('')}
        <div class="flex justify-end gap-2 pt-3">
          <button type="button" onclick="MM.closeModal()" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800">Cancel</button>
          <button type="submit" class="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">Save Row</button>
        </div>
      </form>
    `);
  },

  async saveDbRow(e, table, pkCol, pkVal) {
    e.preventDefault();
    const row = {};
    document.querySelectorAll('.db-col-input').forEach(inp => {
      row[inp.dataset.col] = inp.value;
    });
    const res = await MM.api('admin_db_save_row', { table, pk_col: pkCol, pk_val: pkVal, row }, 'POST');
    if (res.ok) {
      MM.toast('Database row saved', 'success');
      MM.closeModal();
      this.renderDbManager(document.getElementById('adminSubContent'));
    } else {
      MM.toast(res.error || 'Failed to save row', 'error');
    }
  },

  async deleteDbRow(table, pkCol, pkVal) {
    if (!confirm(`Delete row where ${pkCol} = ${pkVal} from ${table}?`)) return;
    const res = await MM.api('admin_db_delete_row', { table, pk_col: pkCol, pk_val: pkVal }, 'POST');
    if (res.ok) {
      MM.toast('Row deleted', 'success');
      this.selectDbTable(table);
    } else MM.toast(res.error, 'error');
  },

  async runSql() {
    const sql = document.getElementById('sqlInput').value;
    const out = document.getElementById('sqlResult');
    const res = await MM.api('admin_db_query', { sql }, 'POST');
    if (!res.ok) {
      out.innerHTML = `<div class="p-3 rounded-xl bg-rose-500/15 text-rose-500 font-bold">${MM.esc(res.error)}</div>`;
      return;
    }
    if (res.type === 'exec') {
      out.innerHTML = `<div class="p-3 rounded-xl bg-emerald-500/15 text-emerald-500 font-bold">Query executed. Affected rows: ${res.affected}</div>`;
      return;
    }
    const rows = res.rows || [];
    if (rows.length === 0) {
      out.innerHTML = `<div class="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400">Query returned 0 rows.</div>`;
      return;
    }
    const cols = Object.keys(rows[0]);
    out.innerHTML = `
      <div class="text-[11px] text-emerald-500 font-bold mb-2">Returned ${rows.length} row(s)</div>
      <table class="w-full text-left border-collapse">
        <thead><tr class="border-b border-slate-200 dark:border-slate-800">${cols.map(c => `<th class="py-2 px-2">${MM.esc(c)}</th>`).join('')}</tr></thead>
        <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
          ${rows.map(r => `<tr>${cols.map(c => `<td class="py-1.5 px-2 font-mono-num">${MM.esc(String(r[c] ?? 'NULL'))}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    `;
  },

  // ================= 4. ALL EVENT LOGS =================
  async renderEvents(box) {
    const res = await MM.api('admin_get_events&limit=100');
    if (!res.ok) { box.innerHTML = `<div class="p-4 text-rose-500">${res.error}</div>`; return; }
    const events = res.events || [];

    box.innerHTML = `
      <div class="glass-card rounded-3xl p-5 sm:p-6">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white">System &amp; User Event Logs</h3>
            <p class="text-xs text-slate-500">All tracked events and whether an Admin email alert was dispatched.</p>
          </div>
          <button onclick="MMAdmin.loadSubTab()" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800">Refresh</button>
        </div>
        <div class="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
          ${events.map(ev => `
            <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="px-2 py-0.5 rounded-md text-[10px] font-mono-num font-bold bg-indigo-500/15 text-indigo-500">${MM.esc(ev.event_type)}</span>
                  <span class="text-xs font-bold text-slate-900 dark:text-white">${MM.esc(ev.title)}</span>
                  ${Number(ev.email_sent) ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500">Email Sent</span>' : ''}
                </div>
                <p class="text-xs text-slate-500 mt-1">${MM.esc(ev.details || '')}</p>
              </div>
              <div class="text-[11px] text-slate-400 sm:text-right shrink-0">
                <div>${MM.esc(ev.user_email || 'System')}</div>
                <div>${MM.esc(ev.created_at)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }
};
