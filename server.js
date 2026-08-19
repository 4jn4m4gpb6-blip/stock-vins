require('dotenv').config();
const express = require('express');
const session = require('express-session');
const fetch = require('node-fetch');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const JSONBIN_BIN_ID = process.env.JSONBIN_BIN_ID;
const JSONBIN_API_KEY = process.env.JSONBIN_API_KEY;
const JSONBIN_BASE = `https://api.jsonbin.io/v3/b/${JSONBIN_BIN_ID}`;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-moi',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 } // 7 jours
}));

// ---- Auth ----
function requireAuth(req, res, next) {
  if (req.session && req.session.authenticated) return next();
  return res.status(401).json({ error: 'Non authentifie' });
}

app.post('/api/login', (req, res) => {
  const { password } = req.body;
  if (password && password === process.env.APP_PASSWORD) {
    req.session.authenticated = true;
    return res.json({ ok: true });
  }
  return res.status(401).json({ error: 'Mot de passe incorrect' });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/session', (req, res) => {
  res.json({ authenticated: !!(req.session && req.session.authenticated) });
});

// ---- Stock (stocke sur JSONBin.io, persiste meme si Render redemarre) ----
async function loadStock() {
  if (!JSONBIN_BIN_ID || !JSONBIN_API_KEY) {
    throw new Error('JSONBIN_BIN_ID ou JSONBIN_API_KEY manquant dans le .env');
  }
  const response = await fetch(`${JSONBIN_BASE}/latest`, {
    headers: { 'X-Master-Key': JSONBIN_API_KEY }
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`JSONBin a refuse la lecture: ${errText}`);
  }
  const json = await response.json();
  const record = json.record || {};
  return { vins: Array.isArray(record.vins) ? record.vins : [] };
}

async function saveStock(data) {
  if (!JSONBIN_BIN_ID || !JSONBIN_API_KEY) {
    throw new Error('JSONBIN_BIN_ID ou JSONBIN_API_KEY manquant dans le .env');
  }
  const response = await fetch(JSONBIN_BASE, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Master-Key': JSONBIN_API_KEY
    },
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`JSONBin a refuse l'ecriture: ${errText}`);
  }
}

app.get('/api/stock', requireAuth, async (req, res) => {
  try {
    res.json(await loadStock());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/stock', requireAuth, async (req, res) => {
  const { vins } = req.body;
  if (!Array.isArray(vins)) {
    return res.status(400).json({ error: 'Format invalide' });
  }
  try {
    await saveStock({ vins });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Mise a jour du message Discord ----
function buildEmbed(vins) {
  const total = vins.reduce((sum, v) => sum + (parseInt(v.quantite, 10) || 0), 0);

  // Discord limite un champ a 1024 caracteres, on tient large sur 10 vins
  const lignes = vins.length
    ? vins.map(v => `**${v.nom}** — ${v.quantite} bouteille(s)`).join('\n')
    : '*Aucun vin en stock*';

  return {
    embeds: [
      {
        title: '🍷 Stock de bouteilles de vin',
        description: lignes,
        color: 0x7b1e3a,
        fields: [
          { name: 'Total bouteilles', value: String(total), inline: true },
          { name: 'References', value: String(vins.length), inline: true }
        ],
        footer: { text: `Derniere mise a jour` },
        timestamp: new Date().toISOString()
      }
    ]
  };
}

app.post('/api/push-discord', requireAuth, async (req, res) => {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  const messageId = process.env.DISCORD_MESSAGE_ID;

  if (!webhookUrl || !messageId) {
    return res.status(500).json({
      error: 'DISCORD_WEBHOOK_URL ou DISCORD_MESSAGE_ID manquant dans le .env'
    });
  }

  try {
    const data = await loadStock();
    const payload = buildEmbed(data.vins);

    const response = await fetch(`${webhookUrl}/messages/${messageId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: `Discord a refuse: ${errText}` });
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Creation initiale du message (a utiliser une seule fois) ----
app.post('/api/create-discord-message', requireAuth, async (req, res) => {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    return res.status(500).json({ error: 'DISCORD_WEBHOOK_URL manquant dans le .env' });
  }

  try {
    const data = await loadStock();
    const payload = buildEmbed(data.vins);

    const response = await fetch(`${webhookUrl}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: `Discord a refuse: ${errText}` });
    }

    const message = await response.json();
    res.json({ ok: true, messageId: message.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Stock vin editeur demarre sur le port ${PORT}`);
});
