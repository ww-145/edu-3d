// 文件上传中间件：图片（AI 图片生成3D）与 3D 模型文件（手动创建上传）
// 均使用内存存储，业务层负责落盘，便于类型/大小校验
const multer = require('multer');
const path = require('path');

const IMAGE_LIMIT = 10 * 1024 * 1024; // 图片上限 10MB
const MODEL_LIMIT = 30 * 1024 * 1024; // 模型文件上限 30MB

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MODEL_EXTS = ['.glb', '.gltf'];

// 生成图片上传：字段名 image，仅允许常见图片格式
const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: IMAGE_LIMIT, files: 2, fields: 6, fieldSize: 4096 },
  fileFilter(req, file, cb) {
    if (file.fieldname === 'lecture') return cb(null, true);
    if (!IMAGE_TYPES.includes(file.mimetype)) {
      const err = new Error('仅支持 JPG/PNG/WebP 格式图片');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

// 3D 模型文件上传：字段名 file，仅允许 GLB/GLTF
const uploadModelFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MODEL_LIMIT, files: 2, fields: 6, fieldSize: 4096 },
  fileFilter(req, file, cb) {
    if (file.fieldname === 'lecture') return cb(null, true);
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!MODEL_EXTS.includes(ext)) {
      const err = new Error('仅支持 .glb / .gltf 格式的3D模型文件');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

const uploadLecture = multer({
  storage: multer.memoryStorage(),
  // Busboy 在达到限制时就拒绝上传，多留一个字节以允许正好 128 KB 的文件。
  limits: { fileSize: 128 * 1024 + 1, files: 1, fields: 6, fieldSize: 4096 },
}).fields([{ name: 'lecture', maxCount: 1 }]);

module.exports = { uploadImage, uploadModelFile, uploadLecture };
