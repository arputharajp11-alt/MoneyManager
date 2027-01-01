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

  _toBase64Url(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },

  _fromBase64Url(str) {
    const norm = str.replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
    const bin = atob(norm + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  },

  async isBiometricSupported() {
    if (!window.PublicKeyCredential || !navigator.credentials) return false;
    try {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      return false;
    }
  },

  async setPin(pin) {
    const data = await this._request('/api/auth/pin/set', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
    if (this.user) this.user.has_pin = true;
    return data;
  },

  async removePin() {
    const data = await this._request('/api/auth/pin/remove', { method: 'POST' });
    if (this.user) this.user.has_pin = false;
    return data;
  },

  async pinLogin(email, pin) {
    const data = await this._request('/api/auth/pin/login', {
      method: 'POST',
      body: JSON.stringify({ email, pin }),
    });
    this.user = data.user;
    return this.user;
  },

  async registerBiometric(user) {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userIdBytes = new TextEncoder().encode(user.id);
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'MoneyManager', id: window.location.hostname },
        user: {
          id: userIdBytes,
          name: user.email,
          displayName: user.name || user.email,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    });
    if (!cred) throw new Error('Biometric registration was cancelled.');
    const credentialId = this._toBase64Url(cred.rawId);
    await this._request('/api/auth/webauthn/register', {
      method: 'POST',
      body: JSON.stringify({ credentialId }),
    });
    if (this.user) this.user.has_biometric = true;
    return credentialId;
  },

  async removeBiometric() {
    await this._request('/api/auth/webauthn/remove', { method: 'POST' });
    if (this.user) this.user.has_biometric = false;
  },

  async biometricLogin(email) {
    const { challenge, credentialIds } = await this._request('/api/auth/webauthn/challenge', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: new TextEncoder().encode(challenge),
        allowCredentials: credentialIds.map((id) => ({
          id: this._fromBase64Url(id),
          type: 'public-key',
        })),
        userVerification: 'required',
        timeout: 60000,
      },
    });
    if (!assertion) throw new Error('Biometric verification cancelled.');
    const data = await this._request('/api/auth/webauthn/verify', {
      method: 'POST',
      body: JSON.stringify({
        email,
        credentialId: this._toBase64Url(assertion.rawId),
        clientDataJSON: this._toBase64Url(assertion.response.clientDataJSON),
      }),
    });
    this.user = data.user;
    return this.user;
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

  async getSummary() {
    return await this._request('/api/data/summary', { method: 'GET' });
  },

  async importAll(dump) {
    if (!dump || !dump.stores) throw new Error('Invalid backup file.');
    await this._request('/api/data/import', {
      method: 'POST',
      body: JSON.stringify(dump),
    });
  },
};
