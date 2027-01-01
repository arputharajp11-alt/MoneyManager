/**
 * MoneyManager Cloudflare D1 Storage & Auth Client
 * Communicates with Cloudflare Pages Functions (/api/*) backed by D1.
 */

window.MMDB = {
  user: null,

  async _request(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  },

  async init() {
    try {
      const data = await this._request('/api/auth/me', { method: 'GET' });
      this.user = data.user || null;
    } catch (err) {
      if (err.status === 401) {
        this.user = null;
      } else {
        throw err;
      }
    }
    return this.user;
  },

  async register(name, email, password) {
    const data = await this._request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    this.user = data.user;
    return this.user;
  },

  async login(email, password) {
    const data = await this._request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    this.user = data.user;
    return this.user;
  },

  async logout() {
    await this._request('/api/auth/logout', { method: 'POST' });
    this.user = null;
  },

  uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  },

  async getAll(storeName) {
    const data = await this._request(`/api/store/${encodeURIComponent(storeName)}`, { method: 'GET' });
    return data.items || [];
  },

  async get(storeName, key) {
    const data = await this._request(
      `/api/store/${encodeURIComponent(storeName)}/${encodeURIComponent(key)}`,
      { method: 'GET' }
    );
    return data.item || null;
  },

  async put(storeName, value) {
    const data = await this._request(`/api/store/${encodeURIComponent(storeName)}`, {
      method: 'PUT',
      body: JSON.stringify(value),
    });
    return data.id;
  },

  async del(storeName, key) {
    await this._request(
      `/api/store/${encodeURIComponent(storeName)}/${encodeURIComponent(key)}`,
      { method: 'DELETE' }
    );
    return true;
  },

  async clearAll() {
    await this._request('/api/data/clear', { method: 'POST' });
  },

  async exportAll() {
    return await this._request('/api/data/export', { method: 'GET' });
  },

  async importAll(dump) {
    if (!dump || !dump.stores) throw new Error('Invalid backup file.');
    await this._request('/api/data/import', {
      method: 'POST',
      body: JSON.stringify(dump),
    });
  },
};
