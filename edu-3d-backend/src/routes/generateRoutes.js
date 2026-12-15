// 生成相关路由
const express = require('express');
const generateController = require('../controllers/generateController');
const { validateGenerate, validateImageGenerate } = require('../middleware/validateGenerate');
const { uploadImage, uploadLecture } = require('../middleware/upload');
const { requireTeacher } = require('../middleware/auth');

const router = express.Router();

router.post('/generate/text-to-3d', requireTeacher, uploadLecture, validateGenerate, generateController.createTextTo3d);
router.post(
  '/generate/image-to-3d',
  requireTeacher,
  uploadImage.fields([{ name: 'image', maxCount: 1 }, { name: 'lecture', maxCount: 1 }]),
  (req, res, next) => {
    req.file = req.files?.image?.[0];
    next();
  },
  validateImageGenerate,
  generateController.createImageTo3d
);
router.get('/generate/task/:taskId', requireTeacher, generateController.getTask);

module.exports = router;
