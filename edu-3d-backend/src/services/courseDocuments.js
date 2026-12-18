const path = require('node:path');
const { pool } = require('../models/db');
const { chunkText } = require('./knowledgeService');

const extensions = new Set(['.md', '.txt']);
const maxUploadBytes = 128 * 1024;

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

async function loadCourseChunks() {
  try {
    const [rows] = await pool.query('SELECT document_id, title, filename, body FROM knowledge_documents WHERE modeling = 1 ORDER BY document_id');
    return rows.flatMap((doc) => chunkText(doc.body, doc.filename, doc.title).map((chunk, index) => ({
      ...chunk,
      id: `D${doc.document_id.slice(0, 16)}-${index + 1}`,
      documentTitle: doc.title,
    })));
  } catch (error) {
    // Existing installations can still cite previously published modeling documents.
    if (['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(error.code)) return [];
    throw error;
  }
}

module.exports = { loadCourseChunks, parseModelLecture };
