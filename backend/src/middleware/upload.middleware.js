const multer = require("multer");

const MAX_UPLOAD_MB = Number(process.env.BOOK_UPLOAD_MAX_MB || 5);

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (!file || !file.mimetype || !file.mimetype.startsWith("image/")) {
    cb(new Error("Only image files are allowed."));
    return;
  }

  cb(null, true);
};

const uploadBookImage = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_MB * 1024 * 1024,
  },
  fileFilter,
}).single("image");

module.exports = {
  uploadBookImage,
};
