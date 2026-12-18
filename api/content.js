const { verifyToken } = require('./_auth-utils');
const {
  loadContent,
  saveConfig,
  saveProduct,
  deleteProduct,
  saveNews,
  deleteNews
} = require('./_storage');

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'GET') {
    try {
      const content = await loadContent();
      return res.status(200).json(content);
    } catch (err) {
      console.error('[GET /api/content]', err);
      return res.status(500).json({ error: err.message || 'Erro ao carregar conteúdo.' });
    }
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const auth = verifyToken(req.headers.authorization);
  if (!auth.valid) {
    return res.status(401).json({ error: auth.reason || 'Não autorizado.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'JSON inválido.' });
    }
  }

  const action = body?.action;

  try {
    switch (action) {
      case 'save_config': {
        if (!body.config || typeof body.config !== 'object') {
          return res.status(400).json({ error: 'Configuração inválida.' });
        }
        await saveConfig(body.config);
        return res.status(200).json({ ok: true, action });
      }

      case 'save_product': {
        const item = body.item;
        if (!item || !item.id || !item.title) {
          return res.status(400).json({ error: 'Produto inválido (id e título obrigatórios).' });
        }
        await saveProduct(item);
        return res.status(200).json({ ok: true, action, id: item.id });
      }

      case 'delete_product': {
        if (!body.id) {
          return res.status(400).json({ error: 'ID do produto obrigatório.' });
        }
        await deleteProduct(body.id);
        return res.status(200).json({ ok: true, action, id: body.id });
      }

      case 'save_news': {
        const item = body.item;
        if (!item || !item.id || !item.title) {
          return res.status(400).json({ error: 'Postagem inválida (id e título obrigatórios).' });
        }
        await saveNews(item);
        return res.status(200).json({ ok: true, action, id: item.id });
      }

      case 'delete_news': {
        if (!body.id) {
          return res.status(400).json({ error: 'ID da postagem obrigatório.' });
        }
        await deleteNews(body.id);
        return res.status(200).json({ ok: true, action, id: body.id });
      }

      default:
        return res.status(400).json({ error: `Ação desconhecida: ${action}` });
    }
  } catch (err) {
    console.error(`[POST /api/content] action=${action}`, err);
    return res.status(500).json({ error: err.message || 'Erro ao salvar dados.' });
  }
};
