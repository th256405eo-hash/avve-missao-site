const crypto = require('crypto');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

function getCredentials() {
  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';

  const adminUser = process.env.ADMIN_USER || (!isProd ? 'admin' : '');
  const adminPass = process.env.ADMIN_PASS || (!isProd ? 'avve2026' : '');
  // Fallback padrão apenas para testes locais (não usado em produção sem variável de ambiente):
  // ADMIN_USER=admin | ADMIN_PASS=avve2026
  const authSecret = process.env.AUTH_SECRET || adminPass || 'local-dev-secret-change-me';

  return { adminUser, adminPass, authSecret, isProd };
}

function createToken(username) {
  const { authSecret } = getCredentials();
  const payload = {
    sub: username,
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', authSecret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false, reason: 'Token ausente.' };
  }

  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Formato de token inválido.' };
  }

  const [encodedPayload, signature] = parts;
  const { authSecret } = getCredentials();
  const expectedSig = crypto
    .createHmac('sha256', authSecret)
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'Assinatura inválida.' };
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) {
      return { valid: false, reason: 'Sessão expirada.' };
    }
    return { valid: true, user: payload.sub };
  } catch {
    return { valid: false, reason: 'Payload inválido.' };
  }
}

module.exports = {
  getCredentials,
  createToken,
  verifyToken
};
