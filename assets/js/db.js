/**
 * MoneyManager Serverless Mobile Storage Engine (IndexedDB)
 * Stores all user data, expenses, budgets, goals, SMTP/EmailJS config, and event logs
 * directly on the user's mobile device / browser storage.
 */

window.MMDB = {
  DB_NAME: 'MoneyManagerMobileDB',
  DB_VERSION: 1,
  db: null,

  STORES: {
    users: { keyPath: 'id', autoIncrement: true, indexes: ['email'] },
    user_settings: { keyPath: 'user_id', autoIncrement: false },
    expenses: { keyPath: 'id', autoIncrement: false, indexes: ['user_id', 'expense_date'] },
    recurring_expenses: { keyPath: 'id', autoIncrement: false, indexes: ['user_id'] },
    savings_goals: { keyPath: 'id', autoIncrement: false, indexes: ['user_id'] },
    smtp_settings: { keyPath: 'id', autoIncrement: false },
    password_resets: { keyPath: 'id', autoIncrement: true, indexes: ['token', 'email'] },
    event_logs: { keyPath: 'id', autoIncrement: true, indexes: ['user_id'] },
  },

  async init() {
    if (this.db) return this.db;
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }

    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.DB_NAME, this.DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        Object.entries(this.STORES).forEach(([name, cfg]) => {
          if (!db.objectStoreNames.contains(name)) {
            const store = db.createObjectStore(name, {
              keyPath: cfg.keyPath,
              autoIncrement: cfg.autoIncrement,
            });
            (cfg.indexes || []).forEach(idx => {
              store.createIndex(idx, idx, { unique: name === 'users' && idx === 'email' });
            });
          }
        });
      };
      req.onsuccess = async (e) => {
        this.db = e.target.result;
        await this._ensureDefaults();
        resolve(this.db);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async _ensureDefaults() {
    const smtp = await this.get('smtp_settings', 1);
    if (!smtp) {
      await this.put('smtp_settings', {
        id: 1,
        enabled: 0,
        provider: 'emailjs', // 'emailjs' | 'webhook'
        emailjs_service_id: '',
        emailjs_template_id: '',
        emailjs_public_key: '',
        webhook_url: '',
        smtp_host: 'smtp.gmail.com',
        smtp_port: 587,
        smtp_user: '',
        smtp_pass: '',
        from_name: 'MoneyManager',
        admin_email: '',
        notify_all_events: 1,
        updated_at: new Date().toISOString(),
      });
    }
  },

  async hashPassword(password) {
    const enc = new TextEncoder().encode('mm_salt_v1_' + password);
    if (window.crypto && window.crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Simple fallback if non-HTTPS
    let h = 0;
    for (let i = 0; i < password.length; i++) {
      h = ((h << 5) - h) + password.charCodeAt(i);
      h |= 0;
    }
    return 'fb_' + Math.abs(h).toString(16);
  },

  uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  },

  getAll(storeName) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  get(storeName, key) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },

  put(storeName, value) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(value);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  add(storeName, value) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).add(value);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  del(storeName, key) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  },

  async getByUser(storeName, userId) {
    const all = await this.getAll(storeName);
    return all.filter(item => Number(item.user_id) === Number(userId));
  },

  async createDefaultSettings(userId) {
    await this.put('user_settings', {
      user_id: Number(userId),
      currency: 'INR',
      theme: 'light',
      date_format: 'DD/MM/YYYY',
      overall_monthly_budget: 50000,
      category_budgets: {
        Food: 12000, Transportation: 5000, Shopping: 6000, Education: 3000,
        Entertainment: 4000, Bills: 8000, Health: 3000, Travel: 5000, Personal: 3000, Other: 2000,
      },
      updated_at: new Date().toISOString(),
    });
  },

  async sendEmail(toEmail, subject, messageText) {
    const smtp = await this.get('smtp_settings', 1);
    if (!smtp || !Number(smtp.enabled)) {
      return { ok: false, error: 'Email notifications are disabled in Admin Settings.' };
    }

    if (smtp.provider === 'emailjs' && smtp.emailjs_service_id && smtp.emailjs_template_id && smtp.emailjs_public_key) {
      try {
        const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            service_id: smtp.emailjs_service_id,
            template_id: smtp.emailjs_template_id,
            user_id: smtp.emailjs_public_key,
            template_params: {
              to_email: toEmail,
              from_name: smtp.from_name || 'MoneyManager',
              subject,
              message: messageText,
            }
          })
        });
        if (res.ok) return { ok: true };
        const txt = await res.text();
        return { ok: false, error: `EmailJS error: ${txt}` };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }

    if (smtp.provider === 'webhook' && smtp.webhook_url) {
      try {
        const res = await fetch(smtp.webhook_url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to_email: toEmail,
            subject,
            message: messageText,
            smtp_host: smtp.smtp_host,
            smtp_port: smtp.smtp_port,
            smtp_user: smtp.smtp_user,
            smtp_pass: smtp.smtp_pass,
          })
        });
        if (res.ok) return { ok: true };
        return { ok: false, error: `Webhook HTTP ${res.status}` };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }

    return { ok: false, error: 'Configure EmailJS keys or a Webhook URL in Admin Control -> Email & Alerts.' };
  },

  async logEvent(eventType, title, details = '', userId = null, userEmail = null, forceNotify = false) {
    let emailSent = 0;
    try {
      const smtp = await this.get('smtp_settings', 1);
      if (smtp && Number(smtp.enabled) && (Number(smtp.notify_all_events) || forceNotify)) {
        const adminEmail = (smtp.admin_email || '').trim();
        if (adminEmail) {
          const res = await this.sendEmail(
            adminEmail,
            `[MoneyManager] ${title}`,
            `Event: ${eventType}\nActor: ${userEmail || 'System'}\nDetails: ${details}\nTime: ${new Date().toLocaleString()}`
          );
          if (res.ok) emailSent = 1;
        }
      }
    } catch {
      // Never block app flow
    }

    await this.add('event_logs', {
      user_id: userId,
      user_email: userEmail || 'System',
      event_type: eventType,
      title,
      details,
      email_sent: emailSent,
      created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    });
  },

  async exportAll() {
    const dump = {
      app: 'MoneyManager-Serverless',
      exported_at: new Date().toISOString(),
      stores: {},
    };
    for (const store of Object.keys(this.STORES)) {
      dump.stores[store] = await this.getAll(store);
    }
    return dump;
  },

  async importAll(dump) {
    if (!dump || !dump.stores) throw new Error('Invalid backup file format.');
    for (const [store, rows] of Object.entries(dump.stores)) {
      if (!this.STORES[store] || !Array.isArray(rows)) continue;
      const tx = this.db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      os.clear();
      rows.forEach(r => os.put(r));
    }
  }
};
