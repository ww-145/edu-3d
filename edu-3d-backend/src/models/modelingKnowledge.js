const { pool } = require('./db');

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

async function saveSources(sources) {
  if (!sources.length) return;
  const values = sources.map(() => '(?, ?, ?, ?, CURRENT_TIMESTAMP(3))').join(', ');
  const params = sources.flatMap(({ id, title, url, text }) => [id, title, url, text]);
  await pool.execute(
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

module.exports = { initModelingKnowledge, saveSources, loadWebChunks };
