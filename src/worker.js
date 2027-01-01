/**
 * MoneyManager Cloudflare Worker (Static Assets + D1 API + Auth)
 * Handles /api/* routes with Cloudflare D1 and serves static assets via env.ASSETS.
 */

const DEFAULT_CATEGORY_BUDGETS = {
  Food: 12000,
  Transportation: 5000,
  Shopping: 6000,
  Education: 3000,
  Entertainment: 4000,
  Bills: 8000,
  Health: 3000,
  Travel: 5000,
  Personal: 3000,
  Other: 2000,
};

const SESSION_COOKIE = 'mm_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

async function hashPassword(password, saltHex) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: fromHex(saltHex),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toHex(derived);
}

function randomHex(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function buildSessionCookie(token, requestUrl, maxAge = SESSION_TTL_SECONDS) {
  const isHttps = new URL(requestUrl).protocol === 'https:';
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

async function createSession(db, userId, requestUrl) {
  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  const sessionId = `sess_${randomHex(12)}`;

  await db
    .prepare(
      'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .bind(sessionId, userId, tokenHash, expiresAt, now.toISOString())
    .run();

  return buildSessionCookie(token, requestUrl, SESSION_TTL_SECONDS);
}

function decodeBase64Url(str) {
  const norm = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function getUserQuickFlags(db, userId, appPinHash) {
  let hasBiometric = false;
  try {
    const cred = await db
      .prepare('SELECT id FROM webauthn_credentials WHERE user_id = ? LIMIT 1')
      .bind(userId)
      .first();
    hasBiometric = Boolean(cred);
  } catch {
    hasBiometric = false;
  }
  return {
    has_pin: Boolean(appPinHash),
    has_biometric: hasBiometric,
  };
}

async function getAuthenticatedUser(request, db) {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;

  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT u.id, u.name, u.email, u.app_pin_hash, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first();

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }

  const flags = await getUserQuickFlags(db, row.id, row.app_pin_hash);
  return { id: row.id, name: row.name, email: row.email, ...flags };
}

function formatSettingsRow(row) {
  let categoryBudgets = { ...DEFAULT_CATEGORY_BUDGETS };
  try {
    const parsed = JSON.parse(row.category_budgets || '{}');
    if (parsed && typeof parsed === 'object') categoryBudgets = parsed;
  } catch {
    // keep defaults
  }
  return {
    id: 1,
    user_id: row.user_id,
    currency: row.currency || 'INR',
    theme: row.theme || 'light',
    overall_monthly_budget: Number(row.overall_monthly_budget) || 50000,
    monthly_income_goal: Number(row.monthly_income_goal) || 80000,
    default_payment_method: row.default_payment_method || 'UPI',
    auto_logout_minutes: row.auto_logout_minutes !== undefined && row.auto_logout_minutes !== null ? Number(row.auto_logout_minutes) : 60,
    category_budgets: categoryBudgets,
    updated_at: row.updated_at,
  };
}

async function ensureUserSettings(db, userId) {
  const existing = await db
    .prepare('SELECT * FROM settings WHERE user_id = ?')
    .bind(userId)
    .first();
  if (existing) return formatSettingsRow(existing);

  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO settings (user_id, currency, theme, overall_monthly_budget, monthly_income_goal, default_payment_method, auto_logout_minutes, category_budgets, updated_at)
       VALUES (?, 'INR', 'light', 50000, 80000, 'UPI', 60, ?, ?)`
    )
    .bind(userId, JSON.stringify(DEFAULT_CATEGORY_BUDGETS), now)
    .run();

  return {
    id: 1,
    user_id: userId,
    currency: 'INR',
    theme: 'light',
    overall_monthly_budget: 50000,
    monthly_income_goal: 80000,
    default_payment_method: 'UPI',
    auto_logout_minutes: 60,
    category_budgets: { ...DEFAULT_CATEGORY_BUDGETS },
    updated_at: now,
  };
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function upsertStoreItem(db, userId, store, item) {
  const now = Date.now();
  if (store === 'settings') {
    const updatedAt = new Date().toISOString();
    const currency = String(item.currency || 'INR');
    const theme = String(item.theme || 'light');
    const budget = Number(item.overall_monthly_budget) || 50000;
    const incomeGoal = Number(item.monthly_income_goal) || 80000;
    const defaultMethod = String(item.default_payment_method || 'UPI');
    const autoLogoutMin = item.auto_logout_minutes !== undefined && item.auto_logout_minutes !== null ? Number(item.auto_logout_minutes) : 60;
    const catBudgets = JSON.stringify(item.category_budgets || DEFAULT_CATEGORY_BUDGETS);
    await db
      .prepare(
        `INSERT INTO settings (user_id, currency, theme, overall_monthly_budget, monthly_income_goal, default_payment_method, auto_logout_minutes, category_budgets, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           currency = excluded.currency,
           theme = excluded.theme,
           overall_monthly_budget = excluded.overall_monthly_budget,
           monthly_income_goal = excluded.monthly_income_goal,
           default_payment_method = excluded.default_payment_method,
           auto_logout_minutes = excluded.auto_logout_minutes,
           category_budgets = excluded.category_budgets,
           updated_at = excluded.updated_at`
      )
      .bind(userId, currency, theme, budget, incomeGoal, defaultMethod, autoLogoutMin, catBudgets, updatedAt)
      .run();
    return 1;
  }

  if (store === 'expenses') {
    const id = String(item.id || `exp_${randomHex(8)}`);
    await db
      .prepare(
        `INSERT INTO expenses (id, user_id, title, amount, expense_date, category, payment_method, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           amount = excluded.amount,
           expense_date = excluded.expense_date,
           category = excluded.category,
           payment_method = excluded.payment_method,
           description = excluded.description,
           updated_at = excluded.updated_at
         WHERE expenses.user_id = excluded.user_id`
      )
      .bind(
        id,
        userId,
        String(item.title || '').trim(),
        Number(item.amount) || 0,
        String(item.expense_date || new Date().toISOString().slice(0, 10)),
        String(item.category || 'Other'),
        String(item.payment_method || 'Other'),
        String(item.description || ''),
        Number(item.created_at) || now,
        Number(item.updated_at) || now
      )
      .run();
    return id;
  }

  if (store === 'recurring_expenses') {
    const id = String(item.id || `rec_${randomHex(8)}`);
    await db
      .prepare(
        `INSERT INTO recurring_expenses (id, user_id, title, amount, frequency, category, payment_method, next_due_date, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           amount = excluded.amount,
           frequency = excluded.frequency,
           category = excluded.category,
           payment_method = excluded.payment_method,
           next_due_date = excluded.next_due_date,
           active = excluded.active
         WHERE recurring_expenses.user_id = excluded.user_id`
      )
      .bind(
        id,
        userId,
        String(item.title || '').trim(),
        Number(item.amount) || 0,
        String(item.frequency || 'monthly'),
        String(item.category || 'Other'),
        String(item.payment_method || 'UPI'),
        String(item.next_due_date || new Date().toISOString().slice(0, 10)),
        Number(item.active) ? 1 : 0,
        Number(item.created_at) || now
      )
      .run();
    return id;
  }

  if (store === 'savings_goals') {
    const id = String(item.id || `goal_${randomHex(8)}`);
    await db
      .prepare(
        `INSERT INTO savings_goals (id, user_id, name, target_amount, current_amount, color, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           target_amount = excluded.target_amount,
           current_amount = excluded.current_amount,
           color = excluded.color
         WHERE savings_goals.user_id = excluded.user_id`
      )
      .bind(
        id,
        userId,
        String(item.name || '').trim(),
        Number(item.target_amount) || 0,
        Number(item.current_amount) || 0,
        String(item.color || '#10B981'),
        Number(item.created_at) || now
      )
      .run();
    return id;
  }

  if (store === 'incomes') {
    const id = String(item.id || `inc_${randomHex(8)}`);
    await db
      .prepare(
        `INSERT INTO incomes (id, user_id, title, amount, income_date, source, payment_method, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           amount = excluded.amount,
           income_date = excluded.income_date,
           source = excluded.source,
           payment_method = excluded.payment_method,
           notes = excluded.notes,
           updated_at = excluded.updated_at
         WHERE incomes.user_id = excluded.user_id`
      )
      .bind(
        id,
        userId,
        String(item.title || '').trim(),
        Number(item.amount) || 0,
        String(item.income_date || new Date().toISOString().slice(0, 10)),
        String(item.source || 'Salary'),
        String(item.payment_method || 'Bank Transfer'),
        String(item.notes || ''),
        Number(item.created_at) || now,
        Number(item.updated_at) || now
      )
      .run();
    return id;
  }

  if (store === 'borrow_records') {
    const id = String(item.id || `brw_${randomHex(8)}`);
    const totalAmt = Number(item.amount) || 0;
    const paidAmt = Math.min(totalAmt, Math.max(0, Number(item.paid_amount) || 0));
    const status = paidAmt >= totalAmt && totalAmt > 0 ? 'settled' : paidAmt > 0 ? 'partial' : 'pending';
    await db
      .prepare(
        `INSERT INTO borrow_records (id, user_id, person_name, direction, amount, paid_amount, due_date, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           person_name = excluded.person_name,
           direction = excluded.direction,
           amount = excluded.amount,
           paid_amount = excluded.paid_amount,
           due_date = excluded.due_date,
           status = excluded.status,
           notes = excluded.notes,
           updated_at = excluded.updated_at
         WHERE borrow_records.user_id = excluded.user_id`
      )
      .bind(
        id,
        userId,
        String(item.person_name || '').trim(),
        item.direction === 'lent' ? 'lent' : 'borrowed',
        totalAmt,
        paidAmt,
        String(item.due_date || ''),
        String(item.status || status),
        String(item.notes || ''),
        Number(item.created_at) || now,
        Number(item.updated_at) || now
      )
      .run();
    return id;
  }

  throw new Error('Unknown store');
}

async function handleApi(request, env) {
  const db = env.DB;
  if (!db) {
    return json({ error: 'Cloudflare D1 binding "DB" is not configured.' }, 500);
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  // ---------------- AUTH ROUTES ----------------
  if (path === '/api/auth/register' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return json({ error: 'Invalid JSON body.' }, 400);

    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!name || name.length < 2) {
      return json({ error: 'Please enter your name (at least 2 characters).' }, 400);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: 'Please enter a valid email address.' }, 400);
    }
    if (password.length < 6) {
      return json({ error: 'Password must be at least 6 characters.' }, 400);
    }

    const existing = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (existing) {
      return json({ error: 'An account with this email already exists.' }, 409);
    }

    const userId = `usr_${randomHex(12)}`;
    const salt = randomHex(16);
    const passwordHash = await hashPassword(password, salt);
    const createdAt = new Date().toISOString();

    await db
      .prepare(
        'INSERT INTO users (id, name, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(userId, name, email, passwordHash, salt, createdAt)
      .run();

    await ensureUserSettings(db, userId);
    const cookie = await createSession(db, userId, request.url);

    return json(
      { user: { id: userId, name, email, has_pin: false, has_biometric: false } },
      201,
      { 'Set-Cookie': cookie }
    );
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return json({ error: 'Invalid JSON body.' }, 400);

    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return json({ error: 'Email and password are required.' }, 400);
    }

    const user = await db
      .prepare('SELECT id, name, email, password_hash, password_salt, app_pin_hash FROM users WHERE email = ?')
      .bind(email)
      .first();

    if (!user) {
      return json({ error: 'Invalid email or password.' }, 401);
    }

    const candidateHash = await hashPassword(password, user.password_salt);
    if (!timingSafeEqual(candidateHash, user.password_hash)) {
      return json({ error: 'Invalid email or password.' }, 401);
    }

    const flags = await getUserQuickFlags(db, user.id, user.app_pin_hash);
    const cookie = await createSession(db, user.id, request.url);
    return json(
      { user: { id: user.id, name: user.name, email: user.email, ...flags } },
      200,
      { 'Set-Cookie': cookie }
    );
  }

  if (path === '/api/auth/pin/login' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return json({ error: 'Invalid JSON body.' }, 400);

    const email = String(body.email || '').trim().toLowerCase();
    const pin = String(body.pin || '').trim();
    if (!email || !/^\d{4,6}$/.test(pin)) {
      return json({ error: 'Enter your 4 to 6 digit App PIN.' }, 400);
    }

    const user = await db
      .prepare('SELECT id, name, email, app_pin_hash, app_pin_salt FROM users WHERE email = ?')
      .bind(email)
      .first();

    if (!user || !user.app_pin_hash || !user.app_pin_salt) {
      return json({ error: 'App PIN is not set for this account. Please log in with password.' }, 401);
    }

    const candidatePinHash = await hashPassword(pin, user.app_pin_salt);
    if (!timingSafeEqual(candidatePinHash, user.app_pin_hash)) {
      return json({ error: 'Incorrect App PIN.' }, 401);
    }

    const flags = await getUserQuickFlags(db, user.id, user.app_pin_hash);
    const cookie = await createSession(db, user.id, request.url);
    return json(
      { user: { id: user.id, name: user.name, email: user.email, ...flags } },
      200,
      { 'Set-Cookie': cookie }
    );
  }

  if (path === '/api/auth/webauthn/challenge' && method === 'POST') {
    const body = await readJsonBody(request);
    const email = String(body?.email || '').trim().toLowerCase();
    if (!email) return json({ error: 'Email is required.' }, 400);

    const user = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (!user) return json({ error: 'Account not found.' }, 404);

    const creds = (
      await db.prepare('SELECT credential_id FROM webauthn_credentials WHERE user_id = ?').bind(user.id).all()
    ).results || [];
    if (!creds.length) {
      return json({ error: 'Fingerprint / biometric unlock is not registered for this account.' }, 404);
    }

    const challenge = randomHex(32);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    await db
      .prepare('INSERT INTO webauthn_challenges (id, user_id, challenge, expires_at) VALUES (?, ?, ?, ?)')
      .bind(`chg_${randomHex(10)}`, user.id, challenge, expiresAt)
      .run();

    return json({
      challenge,
      credentialIds: creds.map((c) => c.credential_id),
    });
  }

  if (path === '/api/auth/webauthn/verify' && method === 'POST') {
    const body = await readJsonBody(request);
    const email = String(body?.email || '').trim().toLowerCase();
    const credentialId = String(body?.credentialId || '').trim();
    const clientDataB64 = String(body?.clientDataJSON || '').trim();
    if (!email || !credentialId || !clientDataB64) {
      return json({ error: 'Invalid biometric assertion.' }, 400);
    }

    const user = await db
      .prepare('SELECT id, name, email, app_pin_hash FROM users WHERE email = ?')
      .bind(email)
      .first();
    if (!user) return json({ error: 'Account not found.' }, 404);

    const cred = await db
      .prepare('SELECT id FROM webauthn_credentials WHERE user_id = ? AND credential_id = ?')
      .bind(user.id, credentialId)
      .first();
    if (!cred) return json({ error: 'Unrecognized biometric credential.' }, 401);

    let clientData;
    try {
      clientData = JSON.parse(decodeBase64Url(clientDataB64));
    } catch {
      return json({ error: 'Invalid clientDataJSON.' }, 400);
    }
    if (clientData.type !== 'webauthn.get' || !clientData.challenge) {
      return json({ error: 'Invalid WebAuthn assertion type.' }, 401);
    }

    let decodedChallenge = clientData.challenge;
    try {
      decodedChallenge = decodeBase64Url(clientData.challenge);
    } catch {
      // keep raw if already plain
    }

    const chgRow = await db
      .prepare('SELECT id, expires_at FROM webauthn_challenges WHERE user_id = ? AND (challenge = ? OR challenge = ?)')
      .bind(user.id, clientData.challenge, decodedChallenge)
      .first();
    if (!chgRow || new Date(chgRow.expires_at).getTime() <= Date.now()) {
      return json({ error: 'Biometric challenge expired. Please try again.' }, 401);
    }
    await db.prepare('DELETE FROM webauthn_challenges WHERE id = ?').bind(chgRow.id).run();

    const flags = await getUserQuickFlags(db, user.id, user.app_pin_hash);
    const cookie = await createSession(db, user.id, request.url);
    return json(
      { user: { id: user.id, name: user.name, email: user.email, ...flags } },
      200,
      { 'Set-Cookie': cookie }
    );
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const cookies = parseCookies(request.headers.get('Cookie'));
    const token = cookies[SESSION_COOKIE];
    if (token) {
      const tokenHash = await sha256Hex(token);
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    }
    const clearCookie = buildSessionCookie('', request.url, 0);
    return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const user = await getAuthenticatedUser(request, db);
    if (!user) return json({ error: 'Unauthorized' }, 401);
    return json({ user });
  }

  // ---------------- PROTECTED DATA ROUTES ----------------
  const user = await getAuthenticatedUser(request, db);
  if (!user) {
    return json({ error: 'Authentication required. Please log in.' }, 401);
  }

  if (path === '/api/data/summary' && method === 'GET') {
    const settings = await ensureUserSettings(db, user.id);
    const today = new Date().toISOString().slice(0, 10);
    const ym = today.slice(0, 7);

    const expStats = await db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN expense_date = ? THEN amount ELSE 0 END), 0) AS today_expense,
           COALESCE(SUM(CASE WHEN expense_date LIKE ? THEN amount ELSE 0 END), 0) AS month_expense,
           COUNT(*) AS total_count
         FROM expenses WHERE user_id = ?`
      )
      .bind(today, `${ym}%`, user.id)
      .first();

    const incStats = await db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN income_date LIKE ? THEN amount ELSE 0 END), 0) AS month_income,
           COUNT(*) AS total_count
         FROM incomes WHERE user_id = ?`
      )
      .bind(`${ym}%`, user.id)
      .first();

    const brwStats = await db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN direction = 'borrowed' AND status != 'settled' THEN MAX(0, amount - paid_amount) ELSE 0 END), 0) AS borrowed_pending,
           COALESCE(SUM(CASE WHEN direction = 'lent' AND status != 'settled' THEN MAX(0, amount - paid_amount) ELSE 0 END), 0) AS lent_pending,
           COUNT(*) AS total_count
         FROM borrow_records WHERE user_id = ?`
      )
      .bind(user.id)
      .first();

    const recCount = await db
      .prepare('SELECT COUNT(*) AS cnt FROM recurring_expenses WHERE user_id = ?')
      .bind(user.id)
      .first();
    const goalCount = await db
      .prepare('SELECT COUNT(*) AS cnt FROM savings_goals WHERE user_id = ?')
      .bind(user.id)
      .first();

    return json({
      settings,
      summary: {
        today_expense: Number(expStats?.today_expense) || 0,
        month_expense: Number(expStats?.month_expense) || 0,
        month_income: Number(incStats?.month_income) || 0,
        borrowed_pending: Number(brwStats?.borrowed_pending) || 0,
        lent_pending: Number(brwStats?.lent_pending) || 0,
        counts: {
          expenses: Number(expStats?.total_count) || 0,
          incomes: Number(incStats?.total_count) || 0,
          borrow_records: Number(brwStats?.total_count) || 0,
          recurring_expenses: Number(recCount?.cnt) || 0,
          savings_goals: Number(goalCount?.cnt) || 0,
        },
      },
    });
  }

  if (path === '/api/auth/pin/set' && method === 'POST') {
    const body = await readJsonBody(request);
    const pin = String(body?.pin || '').trim();
    if (!/^\d{4,6}$/.test(pin)) {
      return json({ error: 'App PIN must be 4 to 6 digits.' }, 400);
    }
    const pinSalt = randomHex(16);
    const pinHash = await hashPassword(pin, pinSalt);
    await db
      .prepare('UPDATE users SET app_pin_hash = ?, app_pin_salt = ? WHERE id = ?')
      .bind(pinHash, pinSalt, user.id)
      .run();
    return json({ ok: true, has_pin: true });
  }

  if (path === '/api/auth/pin/remove' && method === 'POST') {
    await db
      .prepare('UPDATE users SET app_pin_hash = NULL, app_pin_salt = NULL WHERE id = ?')
      .bind(user.id)
      .run();
    return json({ ok: true, has_pin: false });
  }

  if (path === '/api/auth/webauthn/register' && method === 'POST') {
    const body = await readJsonBody(request);
    const credentialId = String(body?.credentialId || '').trim();
    if (!credentialId) return json({ error: 'Missing credentialId.' }, 400);

    await db
      .prepare(
        `INSERT INTO webauthn_credentials (id, user_id, credential_id, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(credential_id) DO NOTHING`
      )
      .bind(`cred_${randomHex(10)}`, user.id, credentialId, new Date().toISOString())
      .run();
    return json({ ok: true, has_biometric: true });
  }

  if (path === '/api/auth/webauthn/remove' && method === 'POST') {
    await db.prepare('DELETE FROM webauthn_credentials WHERE user_id = ?').bind(user.id).run();
    return json({ ok: true, has_biometric: false });
  }

  if (path === '/api/data/export' && method === 'GET') {
    const settings = await ensureUserSettings(db, user.id);
    const expenses = (
      await db
        .prepare('SELECT * FROM expenses WHERE user_id = ? ORDER BY expense_date DESC, created_at DESC')
        .bind(user.id)
        .all()
    ).results || [];
    const recurring = (
      await db.prepare('SELECT * FROM recurring_expenses WHERE user_id = ?').bind(user.id).all()
    ).results || [];
    const goals = (
      await db.prepare('SELECT * FROM savings_goals WHERE user_id = ?').bind(user.id).all()
    ).results || [];
    const incomes = (
      await db
        .prepare('SELECT * FROM incomes WHERE user_id = ? ORDER BY income_date DESC, created_at DESC')
        .bind(user.id)
        .all()
    ).results || [];
    const borrowRecords = (
      await db
        .prepare('SELECT * FROM borrow_records WHERE user_id = ? ORDER BY created_at DESC')
        .bind(user.id)
        .all()
    ).results || [];

    return json({
      app: 'MoneyManager-D1',
      exported_at: new Date().toISOString(),
      stores: {
        settings: [settings],
        expenses,
        recurring_expenses: recurring,
        savings_goals: goals,
        incomes,
        borrow_records: borrowRecords,
      },
    });
  }

  if (path === '/api/data/import' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body || !body.stores || typeof body.stores !== 'object') {
      return json({ error: 'Invalid backup file.' }, 400);
    }

    const allowed = ['settings', 'expenses', 'recurring_expenses', 'savings_goals', 'incomes', 'borrow_records'];
    for (const store of allowed) {
      const rows = body.stores[store];
      if (!Array.isArray(rows)) continue;
      if (store !== 'settings') {
        await db.prepare(`DELETE FROM ${store} WHERE user_id = ?`).bind(user.id).run();
      }
      for (const row of rows) {
        await upsertStoreItem(db, user.id, store, row);
      }
    }

    return json({ ok: true });
  }

  if (path === '/api/data/clear' && method === 'POST') {
    await db.prepare('DELETE FROM expenses WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM recurring_expenses WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM savings_goals WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM incomes WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM borrow_records WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM settings WHERE user_id = ?').bind(user.id).run();
    await ensureUserSettings(db, user.id);
    return json({ ok: true });
  }

  const storeMatch = path.match(/^\/api\/store\/(settings|expenses|recurring_expenses|savings_goals|incomes|borrow_records)(?:\/([^/]+))?$/);
  if (storeMatch) {
    const store = storeMatch[1];
    const itemId = storeMatch[2] ? decodeURIComponent(storeMatch[2]) : null;

    if (method === 'GET' && !itemId) {
      if (store === 'settings') {
        const s = await ensureUserSettings(db, user.id);
        return json({ items: [s] });
      }
      const orderClause =
        store === 'expenses'
          ? ' ORDER BY expense_date DESC, created_at DESC'
          : store === 'incomes'
            ? ' ORDER BY income_date DESC, created_at DESC'
            : store === 'borrow_records'
              ? ' ORDER BY created_at DESC'
              : '';
      const res = await db
        .prepare(`SELECT * FROM ${store} WHERE user_id = ?${orderClause}`)
        .bind(user.id)
        .all();
      return json({ items: res.results || [] });
    }

    if (method === 'GET' && itemId) {
      if (store === 'settings') {
        const s = await ensureUserSettings(db, user.id);
        return json({ item: s });
      }
      const row = await db
        .prepare(`SELECT * FROM ${store} WHERE id = ? AND user_id = ?`)
        .bind(itemId, user.id)
        .first();
      return json({ item: row || null });
    }

    if (method === 'PUT' && !itemId) {
      const body = await readJsonBody(request);
      if (!body) return json({ error: 'Invalid JSON body.' }, 400);
      const id = await upsertStoreItem(db, user.id, store, body);
      return json({ id });
    }

    if (method === 'DELETE' && itemId) {
      if (store === 'settings') {
        return json({ error: 'Cannot delete settings.' }, 400);
      }
      await db
        .prepare(`DELETE FROM ${store} WHERE id = ? AND user_id = ?`)
        .bind(itemId, user.id)
        .run();
      return json({ ok: true });
    }
  }

  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
