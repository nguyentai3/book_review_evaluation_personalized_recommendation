const express = require("express");
const verifyAdminToken = require("../middleware/verifyAdminToken");
const { uploadBookImage } = require("../middleware/upload.middleware");
const { uploadBookCover } = require("./upload.controller");

const router = express.Router();

router.post("/book-cover", verifyAdminToken, (req, res, next) => {
  uploadBookImage(req, res, (error) => {
    if (error) {
      return res.status(400).json({ message: error.message || "Failed to upload image." });
    }
    return next();
  });
}, uploadBookCover);

module.exports = router;
