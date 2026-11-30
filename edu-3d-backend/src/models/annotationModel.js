// 数据访问层：标注数据操作（按模型查询标注列表）
const { pool } = require('./db');

// 查询某模型的全部标注点
async function findByModelId(modelId) {
  const sql = `
    SELECT anno_id, model_id, name, position_x, position_y, position_z, description
    FROM annotations
    WHERE model_id = ?
    ORDER BY anno_id ASC
  `;
  const [rows] = await pool.query(sql, [modelId]);
  return rows.map((row) => ({
    anno_id: row.anno_id,
    model_id: row.model_id,
    name: row.name,
    position: { x: row.position_x, y: row.position_y, z: row.position_z },
    description: row.description,
  }));
}

module.exports = { findByModelId };
