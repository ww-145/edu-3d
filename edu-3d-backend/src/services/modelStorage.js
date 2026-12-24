const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const STORAGE_DIR = path.join(__dirname, '..', '..', 'storage', 'models');

function ensureStorage() {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}

function genModelId() {
  return `m_${Date.now().toString(36)}${randomUUID().slice(0, 4)}`;
}

module.exports = { STORAGE_DIR, ensureStorage, genModelId };
