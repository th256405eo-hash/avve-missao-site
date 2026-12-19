const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const INITIAL_DATA_PATH = path.join(__dirname, '..', 'data', 'initial-data.json');
const LOCAL_STORE_PATH = path.join(__dirname, '..', 'data', 'local-store.json');

function readInitialData() {
  const raw = fs.readFileSync(INITIAL_DATA_PATH, 'utf8');
  return JSON.parse(raw);
}

function detectProvider() {
  if (
    process.env.SUPABASE_URL &&
    (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY)
  ) {
    return 'supabase';
  }
  if (
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  ) {
    return 'firebase';
  }
  return 'local';
}

/* ==========================================================================
 * 1. SUPABASE ADAPTER (PostgREST - zero dependencies)
 * Tabela esperada: site_records (id text primary key, type text, data jsonb, updated_at timestamptz)
 * ========================================================================== */
function getSupabaseHeaders() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=representation'
  };
}

function supabaseFriendlyError(op, status, errText) {
  if (/PGRST205|PGRST106|42P01|site_records/i.test(errText) && (status === 404 || status === 400)) {
    return new Error(
      'A tabela "site_records" ainda não existe no Supabase. Abra o SQL Editor do Supabase e rode o comando do README.'
    );
  }
  if (status === 401 || status === 403) {
    return new Error('Chave do Supabase inválida. Confira SUPABASE_SERVICE_ROLE_KEY na Vercel.');
  }
  return new Error(`Supabase ${op} falhou (${status}): ${errText}`);
}

async function supabaseLoadAll() {
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/rest/v1/site_records?select=id,type,data`, {
    headers: getSupabaseHeaders()
  });
  if (!res.ok) {
    const errText = await res.text();
    throw supabaseFriendlyError('GET', res.status, errText);
  }
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    return readInitialData();
  }
  return assembleRecords(rows);
}

async function supabaseUpsertRecord(id, type, data) {
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const payload = [{ id, type, data, updated_at: new Date().toISOString() }];
  const res = await fetch(`${baseUrl}/rest/v1/site_records`, {
    method: 'POST',
    headers: getSupabaseHeaders(),
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const errText = await res.text();
    throw supabaseFriendlyError('UPSERT', res.status, errText);
  }
}

async function supabaseDeleteRecord(id) {
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const res = await fetch(
    `${baseUrl}/rest/v1/site_records?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: getSupabaseHeaders()
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw supabaseFriendlyError('DELETE', res.status, errText);
  }
}

/* ==========================================================================
 * 2. FIREBASE FIRESTORE ADAPTER (REST API + OAuth2 JWT - zero dependencies)
 * Coleção: site_records
 * ========================================================================== */
let cachedGoogleToken = null;

async function getFirebaseAccessToken() {
  if (cachedGoogleToken && Date.now() < cachedGoogleToken.expiresAt - 60000) {
    return cachedGoogleToken.token;
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n');
  const now = Math.floor(Date.now() / 1000);

  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claim = Buffer.from(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600
    })
  ).toString('base64url');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(privateKey, 'base64url');
  const jwt = `${header}.${claim}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    })
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Firebase OAuth falhou (${tokenRes.status}): ${errText}`);
  }

  const tokenData = await tokenRes.json();
  cachedGoogleToken = {
    token: tokenData.access_token,
    expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000
  };
  return cachedGoogleToken.token;
}

async function firebaseLoadAll() {
  const token = await getFirebaseAccessToken();
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/site_records?pageSize=200`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore GET falhou (${res.status}): ${errText}`);
  }

  const json = await res.json();
  const docs = json.documents || [];
  if (docs.length === 0) {
    return readInitialData();
  }

  const rows = docs.map((doc) => {
    const docId = doc.name.split('/').pop();
    const fields = doc.fields || {};
    const type = fields.type?.stringValue || '';
    const dataStr = fields.jsonData?.stringValue || '{}';
    let data = {};
    try {
      data = JSON.parse(dataStr);
    } catch {
      data = {};
    }
    return { id: docId, type, data };
  });

  return assembleRecords(rows);
}

async function firebaseUpsertRecord(id, type, data) {
  const token = await getFirebaseAccessToken();
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/site_records/${encodeURIComponent(id)}`;

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      fields: {
        type: { stringValue: type },
        jsonData: { stringValue: JSON.stringify(data) },
        updatedAt: { stringValue: new Date().toISOString() }
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore UPSERT falhou (${res.status}): ${errText}`);
  }
}

async function firebaseDeleteRecord(id) {
  const token = await getFirebaseAccessToken();
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/site_records/${encodeURIComponent(id)}`;

  const res = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok && res.status !== 404) {
    const errText = await res.text();
    throw new Error(`Firestore DELETE falhou (${res.status}): ${errText}`);
  }
}

/* ==========================================================================
 * 3. LOCAL JSON FALLBACK (Dev local ou fallback inicial)
 * ========================================================================== */
function localLoadAll() {
  if (fs.existsSync(LOCAL_STORE_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, 'utf8'));
    } catch {
      return readInitialData();
    }
  }
  return readInitialData();
}

function localSaveAll(store) {
  const isVercelProd = process.env.VERCEL === '1';
  if (isVercelProd) {
    throw new Error(
      'Nenhum banco de dados conectado: configure o Supabase (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY) nas variáveis de ambiente da Vercel e faça Redeploy.'
    );
  }
  fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

/* ==========================================================================
 * HELPERS & PUBLIC API
 * ========================================================================== */
function assembleRecords(rows) {
  const initial = readInitialData();
  let config = { ...initial.config };
  const products = [];
  const news = [];
  let hasProducts = false;
  let hasNews = false;

  for (const row of rows) {
    if (row.type === 'config' || row.id === 'config') {
      config = { ...config, ...(row.data || {}) };
    } else if (row.type === 'product' || row.id.startsWith('product:')) {
      hasProducts = true;
      products.push(row.data);
    } else if (row.type === 'news' || row.id.startsWith('news:')) {
      hasNews = true;
      news.push(row.data);
    }
  }

  // Se o banco ainda não tem flag de inicialização e não tem produtos, mantém o inicial
  const hasSeedMarker = rows.some((r) => r.id === 'meta:seeded');
  const finalProducts = hasProducts || hasSeedMarker ? products : initial.products;
  const finalNews = hasNews || hasSeedMarker ? news : initial.news;

  finalProducts.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return { config, products: finalProducts, news: finalNews };
}

async function ensureSeededInCloud(provider) {
  const upsert = provider === 'supabase' ? supabaseUpsertRecord : firebaseUpsertRecord;
  const current = provider === 'supabase' ? await supabaseLoadAll() : await firebaseLoadAll();
  // Grava marcador e dados iniciais se for a primeira escrita no banco
  await upsert('meta:seeded', 'meta', { seeded: true, at: new Date().toISOString() });
  await upsert('config', 'config', current.config);
  for (const p of current.products) {
    await upsert(`product:${p.id}`, 'product', p);
  }
  for (const n of current.news) {
    await upsert(`news:${n.id}`, 'news', n);
  }
}

async function loadContent() {
  const provider = detectProvider();
  if (provider === 'supabase') {
    const data = await supabaseLoadAll();
    return { ...data, storageMode: 'supabase' };
  }
  if (provider === 'firebase') {
    const data = await firebaseLoadAll();
    return { ...data, storageMode: 'firebase' };
  }
  const data = localLoadAll();
  const isVercelProd = process.env.VERCEL === '1';
  return {
    ...data,
    storageMode: isVercelProd ? 'vercel-fallback-readonly' : 'local-json'
  };
}

async function saveConfig(config) {
  const provider = detectProvider();
  if (provider === 'supabase') {
    await supabaseUpsertRecord('meta:seeded', 'meta', { seeded: true });
    await supabaseUpsertRecord('config', 'config', config);
    return;
  }
  if (provider === 'firebase') {
    await firebaseUpsertRecord('meta:seeded', 'meta', { seeded: true });
    await firebaseUpsertRecord('config', 'config', config);
    return;
  }
  const store = localLoadAll();
  store.config = { ...store.config, ...config };
  localSaveAll(store);
}

async function saveProduct(item) {
  const provider = detectProvider();
  if (provider === 'supabase' || provider === 'firebase') {
    const current = provider === 'supabase' ? await supabaseLoadAll() : await firebaseLoadAll();
    // Se ainda não havia registros no banco, garante que os iniciais não sumam
    const upsert = provider === 'supabase' ? supabaseUpsertRecord : firebaseUpsertRecord;
    await upsert('meta:seeded', 'meta', { seeded: true });
    if (current.products.length > 0 && !current.products.some((p) => p.id === item.id)) {
      for (const p of current.products) {
        await upsert(`product:${p.id}`, 'product', p);
      }
    }
    await upsert(`product:${item.id}`, 'product', item);
    return;
  }
  const store = localLoadAll();
  const idx = store.products.findIndex((p) => p.id === item.id);
  if (idx >= 0) {
    store.products[idx] = item;
  } else {
    store.products.unshift(item);
  }
  localSaveAll(store);
}

async function deleteProduct(id) {
  const provider = detectProvider();
  if (provider === 'supabase' || provider === 'firebase') {
    const upsert = provider === 'supabase' ? supabaseUpsertRecord : firebaseUpsertRecord;
    const del = provider === 'supabase' ? supabaseDeleteRecord : firebaseDeleteRecord;
    await upsert('meta:seeded', 'meta', { seeded: true });
    await del(`product:${id}`);
    return;
  }
  const store = localLoadAll();
  store.products = store.products.filter((p) => p.id !== id);
  localSaveAll(store);
}

async function saveNews(item) {
  const provider = detectProvider();
  if (provider === 'supabase' || provider === 'firebase') {
    const upsert = provider === 'supabase' ? supabaseUpsertRecord : firebaseUpsertRecord;
    await upsert('meta:seeded', 'meta', { seeded: true });
    await upsert(`news:${item.id}`, 'news', item);
    return;
  }
  const store = localLoadAll();
  const idx = store.news.findIndex((n) => n.id === item.id);
  if (idx >= 0) {
    store.news[idx] = item;
  } else {
    store.news.unshift(item);
  }
  localSaveAll(store);
}

async function deleteNews(id) {
  const provider = detectProvider();
  if (provider === 'supabase' || provider === 'firebase') {
    const upsert = provider === 'supabase' ? supabaseUpsertRecord : firebaseUpsertRecord;
    const del = provider === 'supabase' ? supabaseDeleteRecord : firebaseDeleteRecord;
    await upsert('meta:seeded', 'meta', { seeded: true });
    await del(`news:${id}`);
    return;
  }
  const store = localLoadAll();
  store.news = store.news.filter((n) => n.id !== id);
  localSaveAll(store);
}

module.exports = {
  loadContent,
  saveConfig,
  saveProduct,
  deleteProduct,
  saveNews,
  deleteNews,
  ensureSeededInCloud
};
