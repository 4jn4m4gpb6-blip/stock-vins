require('dotenv').config();
const express = require('express');
const session = require('express-session');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');
 
const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'stock.json');
 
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
 
// ---- Stock ----
function loadStock() {
  if (!fs.existsSync(DATA_FILE)) {
    const initial = { vins: [] };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
}
 
function saveStock(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}
 
function parseStockFromEmbedDescription(description) {
  if (!description) return [];
  const lignes = description.split('\n').filter(l => l.trim() && !l.startsWith('*'));
  const vins = [];
  const regex = /^\*\*(.+?)\*\*\s*—\s*(\d+)\s*bouteille/;
  for (const ligne of lignes) {
    const match = ligne.match(regex);
    if (match) {
      vins.push({ nom: match[1], quantite: parseInt(match[2], 10) || 0 });
    }
  }
  return vins;
}
 
app.get('/api/stock', requireAuth, async (req, res) => {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  const messageId = process.env.DISCORD_MESSAGE_ID;
 
  // Si le message Discord existe deja, on lit le stock directement depuis Discord
  // (source de verite qui ne se reinitialise jamais, contrairement au fichier local)
  if (webhookUrl && messageId) {
    try {
      const response = await fetch(`${webhookUrl}/messages/${messageId}`);
      if (response.ok) {
        const message = await response.json();
        const embed = message.embeds && message.embeds[0];
        if (embed) {
          const vins = parseStockFromEmbedDescription(embed.description);
          saveStock({ vins }); // on garde une copie locale a jour aussi
          return res.json({ vins });
        }
      }
    } catch (err) {
      // en cas d'echec, on retombe sur le fichier local ci-dessous
    }
  }
 
  res.json(loadStock());
});
 
app.post('/api/stock', requireAuth, (req, res) => {
  const { vins } = req.body;
  if (!Array.isArray(vins)) {
    return res.status(400).json({ error: 'Format invalide' });
  }
  saveStock({ vins });
  res.json({ ok: true });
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
 
  const data = loadStock();
  const payload = buildEmbed(data.vins);
 
  try {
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
 
  const data = loadStock();
  const payload = buildEmbed(data.vins);
 
  try {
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
 
