const { pool } = require('../../../../src/models/db');

async function initModelingKnowledge() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS modeling_web_sources (
      source_id VARCHAR(32) PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      url VARCHAR(1024) NOT NULL,
      excerpt VARCHAR(400) NOT NULL,
      refreshed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      KEY idx_modeling_refreshed (refreshed_at, source_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

function toChunk({ source_id, title, url, excerpt }) {
  return { id: source_id, title, text: excerpt, source: '维基百科', url };
}

function isWebSource(source) {
  if (!/^W(?:zh|en)-[1-9]\d{0,15}$/.test(source?.id)
    || typeof source.title !== 'string' || !source.title.trim() || source.title.length > 200
    || typeof source.text !== 'string' || !source.text.trim() || source.text.length > 400
    || typeof source.url !== 'string' || source.url.length > 1024) return false;
  const expectedOrigin = `https://${source.id.slice(1, 3)}.wikipedia.org`;
  try {
    const url = new URL(source.url);
    return url.origin === expectedOrigin && !url.username && !url.password && !url.search && !url.hash
      && url.pathname.startsWith('/wiki/') && url.pathname.length > '/wiki/'.length;
  } catch {
    return false;
  }
}

async function saveSources(sources, connection = pool) {
  if (!sources.length) return;
  const values = sources.map(() => '(?, ?, ?, ?, CURRENT_TIMESTAMP(3))').join(', ');
  const params = sources.flatMap(({ id, title, url, text }) => [id, title, url, text]);
  await connection.execute(
    `INSERT INTO modeling_web_sources (source_id, title, url, excerpt, refreshed_at) VALUES ${values}
     ON DUPLICATE KEY UPDATE title = VALUES(title), url = VALUES(url),
       excerpt = VALUES(excerpt), refreshed_at = VALUES(refreshed_at)`,
    params
  );
}

async function loadWebChunks() {
  const [rows] = await pool.query(`
    SELECT source_id, title, url, excerpt FROM modeling_web_sources
    ORDER BY refreshed_at DESC, source_id LIMIT 250
  `);
  return rows.map(toChunk);
}

module.exports = { initModelingKnowledge, isWebSource, saveSources, loadWebChunks };
