const crypto = require('crypto');
const { getCredentials, createToken, verifyToken } = require('./_auth-utils');

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'GET') {
    const check = verifyToken(req.headers.authorization);
    if (!check.valid) {
      return res.status(401).json({ authenticated: false, error: check.reason });
    }
    return res.status(200).json({ authenticated: true, user: check.user });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const { adminUser, adminPass } = getCredentials();
  if (!adminUser || !adminPass) {
    return res.status(500).json({
      error: 'Variáveis ADMIN_USER e ADMIN_PASS não configuradas no servidor.'
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'JSON inválido.' });
    }
  }

  const username = String(body?.username || '').trim();
  const password = String(body?.password || '');

  if (!safeEqual(username, adminUser) || !safeEqual(password, adminPass)) {
    return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
  }

  const token = createToken(username);
  return res.status(200).json({
    ok: true,
    token,
    user: username
  });
};
