const { createHash, randomUUID } = require('node:crypto');
const path = require('node:path');
const { pool } = require('../models/db');
const { chunkText } = require('./knowledgeService');

const extensions = new Set(['.md', '.txt']);
const maxUploadBytes = 128 * 1024;
const previewFields = 'document_id, title, filename, chunk_count, created_at';

async function initCourseDocuments() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS knowledge_documents (
      document_id CHAR(32) PRIMARY KEY,
      user_id VARCHAR(32) NOT NULL,
      title VARCHAR(100) NOT NULL,
      filename VARCHAR(255) NOT NULL,
      body MEDIUMTEXT NOT NULL,
      content_hash CHAR(64) NOT NULL,
      chunk_count INT UNSIGNED NOT NULL,
      modeling TINYINT(1) NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_teacher_knowledge (user_id, content_hash),
      KEY idx_teacher_knowledge (user_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  try {
    const [columns] = await pool.query("SHOW COLUMNS FROM knowledge_documents LIKE 'modeling'");
    if (!columns.length) await pool.query('ALTER TABLE knowledge_documents ADD COLUMN modeling TINYINT(1) NOT NULL DEFAULT 0');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
}

function uploadError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function originalFilename(name) {
  if (/[^\x00-\xFF]/.test(name)) return name;
  const bytes = Buffer.from(name, 'latin1');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return name;
  }
}

function parseDocument(file, title) {
  if (!file) throw uploadError('请选择需要上传的课程资料');
  const filename = originalFilename(file.originalname || '').split(/[\\/]/).pop();
  const extension = path.extname(filename).toLowerCase();
  if (!extensions.has(extension) || filename.length > 200) throw uploadError('仅支持 .md 和 .txt 课程资料');
  if (typeof title !== 'string' && title !== undefined) throw uploadError('资料标题无效');
  const name = title?.trim() || filename.slice(0, -extension.length);
  if (!name || name.length > 100) throw uploadError('资料标题应为 1–100 个字符');
  if (file.buffer.length > maxUploadBytes) throw uploadError('资料不能超过 128 KB');
  let body;
  try {
    body = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer).trim();
  } catch {
    throw uploadError('请将文件保存为 UTF-8 编码后重试');
  }
  if (!body || /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(body)) throw uploadError('文件没有有效的课程正文');
  const chunkCount = chunkText(body, filename, name).length;
  if (!chunkCount) throw uploadError('文件没有可检索的正文');
  return { title: name, filename, body, chunkCount };
}

function parseModelLecture(file) {
  if (!file) throw uploadError('请上传当前模型的知识讲义');
  return parseDocument(file);
}

async function addDocument(file, title, userId) {
  const item = parseDocument(file, title);
  const id = randomUUID().replaceAll('-', '');
  const hash = createHash('sha256').update(item.body).digest('hex');
  await pool.execute(
    `INSERT INTO knowledge_documents (document_id, user_id, title, filename, body, content_hash, chunk_count, modeling)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE modeling = 1`,
    [id, userId, item.title, item.filename, item.body, hash, item.chunkCount]
  );
  const [[document]] = await pool.execute(
    `SELECT ${previewFields} FROM knowledge_documents WHERE user_id = ? AND content_hash = ?`, [userId, hash]
  );
  return document;
}

async function listDocuments(userId) {
  const [rows] = await pool.execute(
    `SELECT ${previewFields}, modeling FROM knowledge_documents WHERE user_id = ? ORDER BY created_at DESC, document_id`,
    [userId]
  );
  return rows;
}

async function deleteDocument(id, userId) {
  const [result] = await pool.execute('DELETE FROM knowledge_documents WHERE document_id = ? AND user_id = ?', [id, userId]);
  return result.affectedRows > 0;
}

async function loadCourseChunks() {
  const [rows] = await pool.query('SELECT document_id, title, filename, body FROM knowledge_documents WHERE modeling = 1 ORDER BY document_id');
  return rows.flatMap((doc) => chunkText(doc.body, doc.filename, doc.title).map((chunk, index) => ({
    ...chunk,
    id: `D${doc.document_id.slice(0, 16)}-${index + 1}`,
    documentTitle: doc.title,
  })));
}

module.exports = { addDocument, listDocuments, deleteDocument, initCourseDocuments, loadCourseChunks, maxUploadBytes, parseModelLecture };
