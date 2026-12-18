# Missão Sede de Deus & AVVE Records

Site institucional e portfólio integrado de **André Silva** e **Warlen Leal** (Formiga-MG), unindo a **Missão Sede de Deus** (`@sedededeus.missao`) e a **AVVE Records** (`@avverecords`).

Arquitetura limpa, sem dependências pesadas de build, pronta para deploy gratuito na **Vercel** com **Serverless Functions** (`/api/auth.js` e `/api/content.js`) e banco externo gratuito (**Supabase** ou **Firebase Firestore**), garantindo portabilidade total.

---

## Estrutura do Projeto

- `public/index.html` — Página principal com meta tags Open Graph configuráveis (`SITE_URL`)
- `public/css/styles.css` — Identidade visual escura/dourada/prata com glassmorphism e responsividade
- `public/js/app.js` — Carregamento dinâmico, filtros por projeto e botão **Compre já** via WhatsApp
- `public/js/admin.js` — Painel administrativo oculto (CRUD por item + Backup/Restauração JSON)
- `public/js/image-compressor.js` — Compressão automática via Canvas (máx. 1000px e ≤ 120 KB)
- `public/assets/logo-avve.jpg` — Logotipo oficial da AVVE Records
- `public/assets/logo-missao.svg` — Emblema da Missão Sede de Deus (pode ser substituído por `.png`/`.jpg` se desejar)
- `api/auth.js` — Autenticação segura via variáveis de ambiente (`ADMIN_USER`, `ADMIN_PASS`)
- `api/content.js` e `api/_storage.js` — Persistência individual por item no Supabase, Firebase Firestore ou fallback local
- `api/upload-url.js` — Gera URL assinada para envio de vídeos curtos direto ao Supabase Storage
- `data/initial-data.json` — Conteúdo inicial pré-cadastrado (inclui o livro *"Padroeiros por Profissão"*)

---

## Como Testar Localmente

```bash
npm run dev
```

Acesse `http://localhost:3000`.

- **Atalho do Painel Admin Oculto:** clique no pequeno ícone de cadeado (`🔒`) no canto inferior direito do rodapé **ou** clique **5 vezes seguidas** na logo do rodapé.
- **Credenciais padrão apenas para teste local** (quando `ADMIN_USER` e `ADMIN_PASS` não estão definidas): usuário `admin` e senha `avve2026`.

---

## 1. Subir no GitHub e Publicar na Vercel (Gratuito)

1. Crie um repositório no **GitHub** e envie todos os arquivos deste projeto:
   ```bash
   git init
   git add .
   git commit -m "Versão inicial Missão Sede de Deus & AVVE Records"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
   git push -u origin main
   ```
2. Acesse [vercel.com](https://vercel.com), clique em **Add New → Project** e importe o repositório do GitHub.
3. Antes (ou logo após) o primeiro deploy, vá em **Settings → Environment Variables** na Vercel e configure:
   - `ADMIN_USER` = usuário desejado para o painel
   - `ADMIN_PASS` = senha forte desejada
   - `AUTH_SECRET` = uma frase aleatória longa para assinar os tokens de sessão
   - `SITE_URL` = URL final do site (ex: `https://seusite.vercel.app` ou `https://avverecords.com.br`) — usada no build para gerar links absolutos de `og:image` no WhatsApp e Instagram.

### Configurando o Banco Gratuito na Nuvem (para salvar edições do painel)

Escolha **uma** das duas opções abaixo:

#### Opção A: Supabase (Mais simples — Recomendado)
1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No menu **SQL Editor**, execute:
   ```sql
   create table if not exists site_records (
     id text primary key,
     type text not null,
     data jsonb not null,
     updated_at timestamptz default now()
   );
   ```
3. Em **Project Settings → API**, copie:
   - `SUPABASE_URL` (Project URL)
   - `SUPABASE_SERVICE_ROLE_KEY` (chave `service_role`, mantida em segredo na Vercel)
4. Adicione essas duas variáveis na Vercel e faça um **Redeploy**.
5. *(Vídeos)* O bucket público `midia` do **Storage** é criado automaticamente no primeiro envio de vídeo. Se preferir criar manualmente: **Storage → New bucket →** nome `midia`, marcado como **Public bucket**. (Para usar outro nome, defina `SUPABASE_BUCKET` na Vercel.)

#### Opção B: Firebase Firestore
1. Crie um projeto gratuito no [Firebase Console](https://console.firebase.google.com) e ative o **Cloud Firestore**.
2. Em **Configurações do Projeto → Contas de serviço**, clique em **Gerar nova chave privada** (arquivo JSON).
3. Na Vercel, adicione as variáveis:
   - `FIREBASE_PROJECT_ID` (`project_id` do JSON)
   - `FIREBASE_CLIENT_EMAIL` (`client_email` do JSON)
   - `FIREBASE_PRIVATE_KEY` (`private_key` do JSON)
4. Faça um **Redeploy**.

---

## Vídeos Curtos e Clipes na Galeria

No painel admin, aba **Galeria / Novidades**, cada publicação aceita um vídeo de duas formas:

1. **Colar um link** (funciona sempre, sem custo de armazenamento): YouTube, YouTube Shorts, Instagram Reels/Posts, TikTok ou Vimeo. O vídeo aparece tocando direto no card do site.
2. **Enviar do celular** (MP4/MOV/WebM, até **50 MB** e **3 minutos**): o arquivo vai **direto do navegador para o Supabase Storage** usando uma URL assinada gerada por `api/upload-url.js`, sem passar pela função da Vercel (evita o erro `413`). Requer o **Supabase** configurado.

> Dica: o plano gratuito do Supabase oferece 1 GB de armazenamento. Para vídeos longos ou muitos clipes, prefira postar no YouTube/Instagram e colar o link.

---

## 2. Apontar Domínio Próprio na Vercel ou Migrar de Hospedagem

### Apontar Domínio Próprio para a Vercel
1. No painel do projeto na Vercel, acesse **Settings → Domains** e digite seu domínio (ex: `avverecords.com.br` e `www.avverecords.com.br`).
2. No painel onde o domínio foi registrado (Registro.br, Hostinger, GoDaddy, Cloudflare, etc.), configure os registros DNS indicados pela Vercel:
   - Registro **A** no domínio raiz (`@`) apontando para `76.76.21.21`
   - Registro **CNAME** em `www` apontando para `cname.vercel-dns.com`
3. Assim que propagar, atualize `SITE_URL` na Vercel para `https://seudominio.com.br` e faça um **Redeploy** para que as prévias de link (Open Graph) usem o domínio próprio.

### Migrar para Outra Hospedagem no Futuro
Como o código está no **GitHub** e os dados ficam no **Supabase/Firebase** (ou exportáveis via botão **Fazer Backup (Baixar JSON)** no painel):
1. Conecte o mesmo repositório do GitHub à nova hospedagem (Netlify, Railway, Render, VPS Node.js com `npm start`, etc.).
2. Configure as mesmas variáveis de ambiente (`ADMIN_USER`, `ADMIN_PASS`, `AUTH_SECRET` e as chaves do Supabase/Firebase).
3. Altere o DNS do domínio para o novo provedor — nenhum dado ou foto será perdido.
