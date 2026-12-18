// 数据访问层：模型标注查询与增删
const { pool } = require('./db');

async function initAnnotationPositions() {
  const [columns] = await pool.query("SHOW COLUMNS FROM annotations WHERE Field IN ('position_x', 'position_y', 'position_z')");
  if (columns.some(column => column.Null === 'NO')) {
    await pool.query(`ALTER TABLE annotations
      MODIFY position_x FLOAT NULL DEFAULT NULL COMMENT 'X坐标',
      MODIFY position_y FLOAT NULL DEFAULT NULL COMMENT 'Y坐标',
      MODIFY position_z FLOAT NULL DEFAULT NULL COMMENT 'Z坐标'`);
  }
}

// 查询某模型的全部标注点
async function findByModelId(modelId) {
  const sql = `
    SELECT anno_id, model_id, name, position_x, position_y, position_z, description
    FROM annotations
    WHERE model_id = ?
    ORDER BY created_at ASC, anno_id ASC
  `;
  const [rows] = await pool.query(sql, [modelId]);
  return rows.map((row) => ({
    anno_id: row.anno_id,
    model_id: row.model_id,
    name: row.name,
    position: row.position_x === null || row.position_y === null || row.position_z === null
      ? null
      : { x: row.position_x, y: row.position_y, z: row.position_z },
    description: row.description,
  }));
}

async function create({ anno_id, model_id, name, description }) {
  await pool.execute(
    'INSERT INTO annotations (anno_id, model_id, name, description) VALUES (?, ?, ?, ?)',
    [anno_id, model_id, name, description]
  );
}

async function remove(modelId, annotationId) {
  const [result] = await pool.execute('DELETE FROM annotations WHERE model_id = ? AND anno_id = ?', [modelId, annotationId]);
  return result.affectedRows > 0;
}

module.exports = { initAnnotationPositions, findByModelId, create, remove };
