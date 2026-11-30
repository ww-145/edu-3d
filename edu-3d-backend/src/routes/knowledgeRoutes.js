const express = require('express');
const multer = require('multer');
const { requireTeacher } = require('../middleware/auth');
const documents = require('../services/courseDocuments');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: documents.maxUploadBytes, files: 1, fields: 1, fieldSize: 512 },
}).single('file');

router.get('/knowledge/documents', requireTeacher, async (req, res, next) => {
  try {
    res.json({ code: 0, data: await documents.listDocuments(req.user.user_id) });
  } catch (err) {
    next(err);
  }
});

router.post('/knowledge/documents', requireTeacher, (req, res, next) => {
  upload(req, res, async (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ code: 400, message: '课程资料不能超过 128 KB' });
    }
    if (err) return next(err);
    try {
      const data = await documents.addDocument(req.file, req.body?.title, req.user.user_id);
      res.status(201).json({ code: 0, data });
    } catch (error) {
      next(error);
    }
  });
});

router.delete('/knowledge/documents/:id', requireTeacher, async (req, res, next) => {
  try {
    if (!await documents.deleteDocument(req.params.id, req.user.user_id)) {
      return res.status(404).json({ code: 404, message: '找不到可移除的资料' });
    }
    res.json({ code: 0 });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
