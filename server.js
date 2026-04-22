// server.js — Pido Kill Switch Backend
// Deploy on Render.com (free tier)
// Node.js 18+, no Redis needed — uses a simple JSON file as the config store

const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

// ─── Config file (Render persists /opt/render/project/src by default) ─────────
const CONFIG_FILE = path.join(__dirname, 'kill-switch-config.json');

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch (_) {
    // Default config — extension ENABLED on first run
    return {
      global: { enabled: true, reason: '' }
    };
  }
}

function writeConfig(config) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

// ─── Admin password — set via Render environment variable ADMIN_PASSWORD ──────
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';

function requireAdmin(req, res, next) {
  const pwd = req.headers['x-admin-password'];
  if (pwd !== ADMIN_PASSWORD) return res.status(403).json({ error: 'Forbidden' });
  next();
}

// ─── POST /api/ext/config — called by extension every 15 minutes ──────────────
app.post('/api/ext/config', (req, res) => {
  // Allow CORS from extension
  res.setHeader('Access-Control-Allow-Origin', '*');

  const config = readConfig();
  const global = config.global || { enabled: true };

  if (!global.enabled) {
    return res.json({ enabled: false, reason: global.reason || 'maintenance' });
  }

  return res.json({ enabled: true, reason: '' });
});

// Handle preflight
app.options('/api/ext/config', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.sendStatus(200);
});

// ─── GET /admin/status — view current state ───────────────────────────────────
// curl -H "x-admin-password: yourpassword" https://your-app.onrender.com/admin/status
app.get('/admin/status', requireAdmin, (req, res) => {
  res.json(readConfig());
});

// ─── POST /admin/disable — turn OFF the extension for all users ───────────────
// curl -X POST -H "x-admin-password: yourpassword" -H "Content-Type: application/json" \
//      -d '{"reason":"maintenance"}' \
//      https://your-app.onrender.com/admin/disable
app.post('/admin/disable', requireAdmin, (req, res) => {
  const reason = req.body?.reason || 'maintenance';
  const config = readConfig();
  config.global = { enabled: false, reason };
  writeConfig(config);
  console.log('[Admin] Extension DISABLED. Reason:', reason);
  res.json({ ok: true, enabled: false, reason });
});

// ─── POST /admin/enable — turn ON the extension for all users ─────────────────
// curl -X POST -H "x-admin-password: yourpassword" \
//      https://your-app.onrender.com/admin/enable
app.post('/admin/enable', requireAdmin, (req, res) => {
  const config = readConfig();
  config.global = { enabled: true, reason: '' };
  writeConfig(config);
  console.log('[Admin] Extension ENABLED.');
  res.json({ ok: true, enabled: true });
});

// ─── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (_, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`[Pido Kill Switch] Server running on port ${PORT}`);
  console.log(`[Pido Kill Switch] Current config:`, readConfig());
});
