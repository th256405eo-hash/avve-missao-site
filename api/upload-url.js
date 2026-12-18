/**
 * Gera uma URL de upload assinada no Supabase Storage para vídeos curtos/clipes.
 * O navegador envia o arquivo DIRETO para o Supabase (sem passar pela função da Vercel),
 * evitando o limite de 4,5 MB de payload das Serverless Functions gratuitas.
 */
const crypto = require('crypto');
const { verifyToken } = require('./_auth-utils');

const BUCKET = process.env.SUPABASE_BUCKET || 'midia';
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB (limite por arquivo do plano gratuito do Supabase)

function supabaseHeaders(key) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json'
  };
}

async function ensureBucket(baseUrl, key) {
  try {
    await fetch(`${baseUrl}/storage/v1/bucket`, {
      method: 'POST',
      headers: supabaseHeaders(key),
      body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true })
    });
  } catch {
    // Bucket já existe ou criação não permitida: segue o fluxo normalmente.
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const auth = verifyToken(req.headers.authorization);
  if (!auth.valid) {
    return res.status(401).json({ error: auth.reason || 'Não autorizado.' });
  }

  const baseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  if (!baseUrl || !key) {
    return res.status(400).json({
      error:
        'O envio de vídeo direto do celular requer o Supabase configurado na Vercel. Enquanto isso, cole um link do YouTube, Instagram Reels ou TikTok.'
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

  const contentType = String(body?.contentType || '');
  const size = Number(body?.size || 0);
  const filename = String(body?.filename || 'video.mp4');

  if (!contentType.startsWith('video/')) {
    return res.status(400).json({ error: 'O arquivo precisa ser um vídeo.' });
  }
  if (size > MAX_VIDEO_BYTES) {
    return res.status(400).json({ error: 'Vídeo muito grande. O limite é 50 MB.' });
  }

  const extMatch = filename.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const ext = extMatch ? extMatch[1] : 'mp4';
  const objectPath = `videos/${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${ext}`;

  await ensureBucket(baseUrl, key);

  try {
    const signRes = await fetch(
      `${baseUrl}/storage/v1/object/upload/sign/${BUCKET}/${objectPath}`,
      {
        method: 'POST',
        headers: supabaseHeaders(key),
        body: JSON.stringify({})
      }
    );

    const data = await signRes.json().catch(() => ({}));
    if (!signRes.ok || !data.url) {
      throw new Error(data.message || data.error || `Falha ao gerar URL de upload (${signRes.status}).`);
    }

    return res.status(200).json({
      uploadUrl: `${baseUrl}/storage/v1${data.url}`,
      publicUrl: `${baseUrl}/storage/v1/object/public/${BUCKET}/${objectPath}`
    });
  } catch (err) {
    console.error('[POST /api/upload-url]', err);
    return res.status(500).json({ error: err.message || 'Erro ao preparar upload do vídeo.' });
  }
};
