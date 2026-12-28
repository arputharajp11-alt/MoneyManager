/**
 * MoneyManager Device Storage Engine (Phone / Browser IndexedDB)
 * 100% Local & Private - No Server, No Login, No MySQL.
 */

window.MMDB = {
  DB_NAME: 'MoneyManagerDeviceDB',
  DB_VERSION: 1,
  db: null,

  STORES: {
    settings: { keyPath: 'id', autoIncrement: false },
    expenses: { keyPath: 'id', autoIncrement: false, indexes: ['expense_date'] },
    recurring_expenses: { keyPath: 'id', autoIncrement: false },
    savings_goals: { keyPath: 'id', autoIncrement: false },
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
            (cfg.indexes || []).forEach(idx => store.createIndex(idx, idx, { unique: false }));
          }
        });
      };
      req.onsuccess = async (e) => {
        this.db = e.target.result;
        await this._ensureDefaultSettings();
        resolve(this.db);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async _ensureDefaultSettings() {
    const s = await this.get('settings', 1);
    if (!s) {
      await this.put('settings', {
        id: 1,
        currency: 'INR',
        theme: 'light',
        storage_location: 'device', // 'device' | 'folder'
        folder_name: '',
        onboarding_completed: false,
        overall_monthly_budget: 50000,
        category_budgets: {
          Food: 12000, Transportation: 5000, Shopping: 6000, Education: 3000,
          Entertainment: 4000, Bills: 8000, Health: 3000, Travel: 5000, Personal: 3000, Other: 2000,
        },
        updated_at: new Date().toISOString(),
      });
    }
  },

  dirHandle: null,

  isFolderSupported() {
    return typeof window.showDirectoryPicker === 'function';
  },

  async pickFolder() {
    if (!this.isFolderSupported()) {
      throw new Error('Folder picker is not supported on this browser. Please use Phone / Device Storage.');
    }
    this.dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    await this.syncToFolder();
    return this.dirHandle.name;
  },

  async syncToFolder() {
    if (!this.dirHandle) return;
    try {
      const fileHandle = await this.dirHandle.getFileHandle('moneymanager-data.json', { create: true });
      const writable = await fileHandle.createWritable();
      const dump = await this.exportAll();
      await writable.write(JSON.stringify(dump, null, 2));
      await writable.close();
    } catch {
      // Permission may expire across reloads; keep IndexedDB as primary
    }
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

  del(storeName, key) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  },

  async clearAll() {
    for (const store of Object.keys(this.STORES)) {
      const tx = this.db.transaction(store, 'readwrite');
      tx.objectStore(store).clear();
    }
    await this._ensureDefaultSettings();
  },

  async exportAll() {
    const dump = {
      app: 'MoneyManager-Device',
      exported_at: new Date().toISOString(),
      stores: {},
    };
    for (const store of Object.keys(this.STORES)) {
      dump.stores[store] = await this.getAll(store);
    }
    return dump;
  },

  async importAll(dump) {
    if (!dump || !dump.stores) throw new Error('Invalid backup file.');
    for (const [store, rows] of Object.entries(dump.stores)) {
      if (!this.STORES[store] || !Array.isArray(rows)) continue;
      const tx = this.db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      os.clear();
      rows.forEach(r => os.put(r));
    }
  }
};
