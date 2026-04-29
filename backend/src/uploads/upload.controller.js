const { isCloudinaryConfigured } = require("../config/cloudinary");
const { uploadBookCoverToCloudinary } = require("./upload.service");

const uploadBookCover = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "No image file uploaded." });
  }

  try {
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Cloudinary upload is not configured on the server.",
      });
    }

    const uploadResult = await uploadBookCoverToCloudinary(req.file);
    if (!uploadResult?.secure_url) {
      return res.status(500).json({ message: "Cloudinary did not return an image URL." });
    }

    return res.status(200).json({
      success: true,
      message: "Image uploaded successfully.",
      provider: "cloudinary",
      url: uploadResult.secure_url,
      publicId: uploadResult.public_id,
    });
  } catch (error) {
    console.error("Failed to upload book cover", error);
    return res.status(500).json({ message: "Failed to upload image." });
  }
};

module.exports = {
  uploadBookCover,
};
