/**
 * MoneyManager Serverless Admin Control Center (Users, Passwords, Email/SMTP, Mobile DB Manager, Event Logs)
 */

window.MMAdmin = {
  subTab: 'users',
  activeStore: 'users',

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
              1-Admin control over users, passwords, email notifications, and mobile device IndexedDB.
            </p>
          </div>
          <div class="flex gap-2">
            <button onclick="MMAdmin.exportDb()" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-800 text-white hover:opacity-90 shadow-sm">
              <i data-lucide="download" class="w-4 h-4 text-emerald-400"></i>
              <span>Export Mobile DB</span>
            </button>
            <label class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer shadow-sm">
              <i data-lucide="upload" class="w-4 h-4"></i>
              <span>Restore DB</span>
              <input type="file" accept=".json" class="hidden" onchange="MMAdmin.importDb(event)">
            </label>
          </div>
        </div>

        <div class="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
          ${this._tabBtn('users', 'users', 'Users & Passwords')}
          ${this._tabBtn('smtp', 'mail', 'Email & Alerts')}
          ${this._tabBtn('db', 'database', 'Mobile DB Manager')}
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
        active ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
    const users = await MMDB.getAll('users');
    const expenses = await MMDB.getAll('expenses');
    const activeCnt = users.filter(u => u.status === 'active').length;

    box.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs font-bold text-slate-400 uppercase">Total Users</div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${users.length}</div>
        </div>
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs font-bold text-emerald-500 uppercase">Active Accounts</div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${activeCnt}</div>
        </div>
        <div class="glass-card rounded-2xl p-4">
          <div class="text-xs font-bold text-rose-500 uppercase">Suspended</div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${users.length - activeCnt}</div>
        </div>
      </div>

      <div class="glass-card rounded-3xl p-5 sm:p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Manage Users &amp; Passwords</h3>
            <p class="text-xs text-slate-500">Create users, reset any user's password, or suspend access.</p>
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
                <th class="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800/70">
              ${users.map(u => {
                const uExps = expenses.filter(e => Number(e.user_id) === Number(u.id));
                const uSum = uExps.reduce((a, b) => a + Number(b.amount), 0);
                return `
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
                    <td class="py-3.5 px-3"><span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${u.role === 'admin' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-200 dark:bg-slate-800'}">${MM.esc(u.role)}</span></td>
                    <td class="py-3.5 px-3"><span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${u.status === 'active' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}">${MM.esc(u.status)}</span></td>
                    <td class="py-3.5 px-3 font-mono-num">${uExps.length} (${MM.fmtCurrency(uSum)})</td>
                    <td class="py-3.5 px-3 text-right space-x-1 whitespace-nowrap">
                      <button onclick="MMAdmin.openResetPasswordModal(${u.id}, '${MM.esc(u.email)}')" class="px-2.5 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold">Reset Pass</button>
                      ${u.role !== 'admin' ? `
                        <button onclick="MMAdmin.toggleUser(${u.id})" class="px-2.5 py-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">${u.status === 'active' ? 'Suspend' : 'Activate'}</button>
                        <button onclick="MMAdmin.deleteUser(${u.id}, '${MM.esc(u.email)}')" class="px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold">Delete</button>
                      ` : ''}
                    </td>
                  </tr>
                `;
              }).join('')}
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
          <input type="text" id="cuName" required class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">Email Address</label>
          <input type="email" id="cuEmail" required class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">Initial Password (min 6 chars)</label>
          <input type="password" id="cuPass" required minlength="6" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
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
    const name = document.getElementById('cuName').value.trim();
    const email = document.getElementById('cuEmail').value.trim().toLowerCase();
    const pass = document.getElementById('cuPass').value;
    const users = await MMDB.getAll('users');
    if (users.some(u => u.email === email)) {
      MM.toast('Email already exists.', 'error');
      return;
    }
    const hash = await MMDB.hashPassword(pass);
    const uid = await MMDB.add('users', {
      name, email, password_hash: hash, role: 'user', status: 'active', avatar_color: '#6366F1',
      last_login: null, created_at: new Date().toISOString()
    });
    await MMDB.createDefaultSettings(uid);
    await MMDB.logEvent('ADMIN_USER_CREATED', 'Admin Created User', `Admin created user ${name} (${email}).`, MM.state.user.id, MM.state.user.email);
    MM.toast('User created!', 'success');
    MM.closeModal();
    this.loadSubTab();
  },

  openResetPasswordModal(uid, email) {
    MM.openModal(`
      <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mb-1">Reset User Password</h3>
      <p class="text-xs text-slate-500 mb-4">Target: <strong>${MM.esc(email)}</strong></p>
      <form onsubmit="MMAdmin.submitResetPassword(event, ${uid})" class="space-y-3">
        <div>
          <label class="block text-xs font-bold text-slate-500 mb-1">New Password (min 6 chars)</label>
          <input type="text" id="rpPass" required minlength="6" placeholder="Enter new password" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
        </div>
        <label class="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" id="rpNotify" checked class="rounded text-emerald-500">
          <span>Email new password to user (if EmailJS/Webhook configured)</span>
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
    const newPass = document.getElementById('rpPass').value;
    const notify = document.getElementById('rpNotify').checked;
    const user = await MMDB.get('users', uid);
    if (!user) return;
    user.password_hash = await MMDB.hashPassword(newPass);
    await MMDB.put('users', user);

    let extra = '';
    if (notify) {
      const res = await MMDB.sendEmail(user.email, 'Your MoneyManager Password Was Reset', `Hi ${user.name},\n\nYour password was reset by the Admin.\nNew Temporary Password: ${newPass}`);
      extra = res.ok ? ' (Email sent)' : '';
    }
    await MMDB.logEvent('ADMIN_PASSWORD_RESET', 'Admin Reset Password', `Password updated for ${user.email}${extra}.`, MM.state.user.id, MM.state.user.email);
    MM.toast(`Password updated for ${user.email}${extra}`, 'success');
    MM.closeModal();
  },

  async toggleUser(uid) {
    const u = await MMDB.get('users', uid);
    if (!u || u.role === 'admin') return;
    u.status = u.status === 'active' ? 'suspended' : 'active';
    await MMDB.put('users', u);
    await MMDB.logEvent('ADMIN_USER_STATUS', 'User Status Changed', `${u.email} is now ${u.status}.`, MM.state.user.id, MM.state.user.email);
    MM.toast(`User ${u.status}`, 'success');
    this.loadSubTab();
  },

  async deleteUser(uid, email) {
    if (!confirm(`Delete user ${email} and all their local data?`)) return;
    await MMDB.del('users', uid);
    await MMDB.del('user_settings', uid);
    for (const store of ['expenses', 'recurring_expenses', 'savings_goals']) {
      const rows = await MMDB.getByUser(store, uid);
      for (const r of rows) await MMDB.del(store, r.id);
    }
    await MMDB.logEvent('ADMIN_USER_DELETED', 'User Deleted', `Admin deleted user ${email}.`, MM.state.user.id, MM.state.user.email);
    MM.toast('User deleted', 'info');
    this.loadSubTab();
  },

  // ================= 2. EMAIL / SMTP RELAY SETTINGS =================
  async renderSmtp(box) {
    const s = (await MMDB.get('smtp_settings', 1)) || {};
    box.innerHTML = `
      <div class="glass-card rounded-3xl p-5 sm:p-6 max-w-3xl space-y-4">
        <div>
          <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Frontend Email &amp; Admin Event Alerts</h3>
          <p class="text-xs text-slate-500 mt-0.5">
            Because this app is 100% serverless (runs directly on your mobile/Cloudflare without a PHP server), browsers use <strong>EmailJS</strong> (free) or an <strong>HTTP SMTP Webhook</strong> to send Forgot Password &amp; Admin Alert emails.
          </p>
        </div>

        <form onsubmit="MMAdmin.saveSmtp(event)" class="space-y-4">
          <div class="flex flex-wrap gap-5 p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/60">
            <label class="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" id="smtpEnabled" ${Number(s.enabled) ? 'checked' : ''} class="w-4 h-4 rounded text-emerald-500">
              <span>Enable Email Sending</span>
            </label>
            <label class="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" id="smtpNotifyAll" ${Number(s.notify_all_events) ? 'checked' : ''} class="w-4 h-4 rounded text-emerald-500">
              <span>Notify Admin on ALL Events</span>
            </label>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Delivery Provider</label>
              <select id="smtpProvider" onchange="MMAdmin.toggleProviderFields(this.value)" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
                <option value="emailjs" ${s.provider !== 'webhook' ? 'selected' : ''}>EmailJS (Free Serverless Email)</option>
                <option value="webhook" ${s.provider === 'webhook' ? 'selected' : ''}>Custom SMTP Webhook URL</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Admin Alert Email</label>
              <input type="email" id="smtpAdminEmail" value="${MM.esc(s.admin_email || '')}" placeholder="admin@example.com" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
            </div>
          </div>

          <div id="emailjsFields" class="grid grid-cols-1 sm:grid-cols-3 gap-3 ${s.provider === 'webhook' ? 'hidden' : ''}">
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">EmailJS Service ID</label>
              <input type="text" id="ejsService" value="${MM.esc(s.emailjs_service_id || '')}" placeholder="service_xxx" class="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">EmailJS Template ID</label>
              <input type="text" id="ejsTemplate" value="${MM.esc(s.emailjs_template_id || '')}" placeholder="template_xxx" class="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">EmailJS Public Key</label>
              <input type="text" id="ejsKey" value="${MM.esc(s.emailjs_public_key || '')}" placeholder="public_key" class="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
            </div>
          </div>

          <div id="webhookFields" class="space-y-3 ${s.provider === 'webhook' ? '' : 'hidden'}">
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">SMTP Relay / Webhook URL</label>
              <input type="url" id="whUrl" value="${MM.esc(s.webhook_url || '')}" placeholder="https://your-worker.workers.dev/send-mail" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm">
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="text" id="smtpHost" value="${MM.esc(s.smtp_host || 'smtp.gmail.com')}" placeholder="SMTP Host" class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
              <input type="text" id="smtpUser" value="${MM.esc(s.smtp_user || '')}" placeholder="SMTP Email" class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
              <input type="password" id="smtpPass" value="${MM.esc(s.smtp_pass || '')}" placeholder="SMTP App Password" class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button type="button" onclick="MMAdmin.testSmtp()" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 text-white">
              <i data-lucide="send" class="w-4 h-4"></i>
              <span>Send Test Email</span>
            </button>
            <button type="submit" class="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 text-white">
              <i data-lucide="save" class="w-4 h-4"></i>
              <span>Save Email Settings</span>
            </button>
          </div>
        </form>
      </div>
    `;
  },

  toggleProviderFields(val) {
    document.getElementById('emailjsFields').classList.toggle('hidden', val === 'webhook');
    document.getElementById('webhookFields').classList.toggle('hidden', val !== 'webhook');
  },

  async saveSmtp(e) {
    e.preventDefault();
    const cur = (await MMDB.get('smtp_settings', 1)) || { id: 1 };
    cur.enabled = document.getElementById('smtpEnabled').checked ? 1 : 0;
    cur.notify_all_events = document.getElementById('smtpNotifyAll').checked ? 1 : 0;
    cur.provider = document.getElementById('smtpProvider').value;
    cur.admin_email = document.getElementById('smtpAdminEmail').value.trim();
    cur.emailjs_service_id = document.getElementById('ejsService').value.trim();
    cur.emailjs_template_id = document.getElementById('ejsTemplate').value.trim();
    cur.emailjs_public_key = document.getElementById('ejsKey').value.trim();
    cur.webhook_url = document.getElementById('whUrl').value.trim();
    cur.smtp_host = document.getElementById('smtpHost').value.trim();
    cur.smtp_user = document.getElementById('smtpUser').value.trim();
    cur.smtp_pass = document.getElementById('smtpPass').value;
    cur.updated_at = new Date().toISOString();
    await MMDB.put('smtp_settings', cur);
    await MMDB.logEvent('ADMIN_SMTP_UPDATED', 'Email Settings Updated', `Provider: ${cur.provider}, Enabled: ${cur.enabled}`, MM.state.user.id, MM.state.user.email);
    MM.toast('Email settings saved to mobile storage!', 'success');
  },

  async testSmtp() {
    const to = document.getElementById('smtpAdminEmail').value.trim() || MM.state.user.email;
    MM.toast(`Sending test email to ${to}...`, 'info');
    const res = await MMDB.sendEmail(to, '[MoneyManager] Test Email', 'Your serverless MoneyManager email delivery is working!');
    if (res.ok) MM.toast(`Test email sent to ${to}!`, 'success');
    else MM.toast(res.error || 'Failed to send test email', 'error');
  },

  // ================= 3. FRONTEND MOBILE DB MANAGER =================
  async renderDbManager(box) {
    const storeNames = Object.keys(MMDB.STORES);
    const counts = {};
    for (const s of storeNames) {
      counts[s] = (await MMDB.getAll(s)).length;
    }

    box.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-5">
        <div class="glass-card rounded-3xl p-4 space-y-1.5 h-fit">
          <div class="px-2 pb-2 border-b border-slate-200 dark:border-slate-800 text-xs font-extrabold uppercase tracking-wider text-slate-400">
            IndexedDB Stores (Mobile)
          </div>
          ${storeNames.map(s => `
            <button onclick="MMAdmin.selectStore('${s}')" class="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              this.activeStore === s ? 'bg-emerald-500/15 text-emerald-500' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }">
              <span class="truncate">${s}</span>
              <span class="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px]">${counts[s]}</span>
            </button>
          `).join('')}
        </div>

        <div id="dbStoreBrowser" class="lg:col-span-3 glass-card rounded-3xl p-5 min-w-0">Loading store...</div>
      </div>
    `;
    await this.selectStore(this.activeStore);
  },

  async selectStore(storeName) {
    this.activeStore = storeName;
    const rows = await MMDB.getAll(storeName);
    const box = document.getElementById('dbStoreBrowser');
    if (!box) return;
    const pk = MMDB.STORES[storeName].keyPath;
    const cols = rows.length > 0 ? Object.keys(rows[0]) : [pk];

    box.innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-4">
        <div>
          <h4 class="text-base font-extrabold text-slate-900 dark:text-white">Store: <span class="text-emerald-500">${storeName}</span></h4>
          <p class="text-[11px] text-slate-400">${rows.length} record(s) stored on device</p>
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px]">
              ${cols.map(c => `<th class="py-2 px-2.5 whitespace-nowrap">${MM.esc(c)}${c === pk ? ' 🔑' : ''}</th>`).join('')}
              <th class="py-2 px-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800/70">
            ${rows.length === 0 ? `<tr><td colspan="${cols.length + 1}" class="py-6 text-center text-slate-400">No records in this store.</td></tr>` : rows.map(r => `
              <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                ${cols.map(c => {
                  const val = typeof r[c] === 'object' && r[c] !== null ? JSON.stringify(r[c]) : String(r[c] ?? 'NULL');
                  return `<td class="py-2 px-2.5 max-w-[160px] truncate font-mono-num">${MM.esc(val.slice(0, 50))}</td>`;
                }).join('')}
                <td class="py-2 px-2.5 text-right whitespace-nowrap">
                  <button onclick="MMAdmin.deleteRecord('${storeName}', ${JSON.stringify(r[pk]).replace(/"/g, '&quot;')})" class="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-500 font-bold">Del</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  },

  async deleteRecord(storeName, key) {
    if (!confirm(`Delete record ${key} from ${storeName}?`)) return;
    await MMDB.del(storeName, key);
    MM.toast('Record deleted', 'info');
    this.renderDbManager(document.getElementById('adminSubContent'));
  },

  async exportDb() {
    const dump = await MMDB.exportAll();
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `moneymanager-mobile-db-${MM.todayStr()}.json`;
    a.click();
    MM.toast('Mobile DB backup exported!', 'success');
  },

  async importDb(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const dump = JSON.parse(text);
      await MMDB.importAll(dump);
      MM.toast('Database restored from backup!', 'success');
      await MM.refreshState();
      this.loadSubTab();
    } catch (err) {
      MM.toast('Restore failed: ' + err.message, 'error');
    }
  },

  // ================= 4. EVENT LOGS =================
  async renderEvents(box) {
    const events = (await MMDB.getAll('event_logs')).sort((a, b) => (b.id || 0) - (a.id || 0)).slice(0, 100);
    box.innerHTML = `
      <div class="glass-card rounded-3xl p-5 sm:p-6">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Device Event Logs</h3>
            <p class="text-xs text-slate-500">All tracked events stored on device &amp; Admin alert status.</p>
          </div>
          <button onclick="MMAdmin.loadSubTab()" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800">Refresh</button>
        </div>
        <div class="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
          ${events.length === 0 ? `<div class="py-8 text-center text-xs text-slate-400">No events logged yet.</div>` : events.map(ev => `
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
