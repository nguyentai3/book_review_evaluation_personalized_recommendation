const { v2: cloudinary } = require("cloudinary");

const getCloudinaryConfig = () => ({
  cloud_name: String(process.env.CLOUDINARY_CLOUD_NAME || "").trim(),
  api_key: String(process.env.CLOUDINARY_API_KEY || "").trim(),
  api_secret: String(process.env.CLOUDINARY_API_SECRET || "").trim(),
});

const isCloudinaryConfigured = () => {
  const config = getCloudinaryConfig();
  return Boolean(config.cloud_name && config.api_key && config.api_secret);
};

if (isCloudinaryConfigured()) {
  cloudinary.config({
    ...getCloudinaryConfig(),
    secure: true,
  });
}

const getCloudinaryFolder = () =>
  String(process.env.CLOUDINARY_FOLDER || "bookstore/books").trim() || "bookstore/books";

module.exports = {
  cloudinary,
  getCloudinaryConfig,
  isCloudinaryConfigured,
  getCloudinaryFolder,
};
