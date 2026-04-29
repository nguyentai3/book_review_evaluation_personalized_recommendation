const {
  cloudinary,
  getCloudinaryConfig,
  getCloudinaryFolder,
  isCloudinaryConfigured,
} = require("../config/cloudinary");

const getNormalizedCloudinaryFolder = () =>
  getCloudinaryFolder().replace(/^\/+|\/+$/g, "");

const uploadBookCoverToCloudinary = async (file) => {
  if (!isCloudinaryConfigured()) {
    throw new Error("Cloudinary is not configured.");
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: getCloudinaryFolder(),
        resource_type: "image",
      },
      (error, result) => {
        if (error) {
          reject(new Error(`Upload to Cloudinary failed: ${error.message}`));
          return;
        }

        resolve(result);
      }
    );

    stream.end(file.buffer);
  });
};

const uploadRemoteBookCoverToCloudinary = async (assetUrl, options = {}) => {
  if (!isCloudinaryConfigured()) {
    throw new Error("Cloudinary is not configured.");
  }

  if (!assetUrl) {
    throw new Error("A remote asset URL is required.");
  }

  const publicId = String(options.publicId || "").trim();

  return cloudinary.uploader.upload(assetUrl, {
    folder: getNormalizedCloudinaryFolder(),
    public_id: publicId || undefined,
    overwrite: options.overwrite ?? true,
    invalidate: options.invalidate ?? true,
    resource_type: "image",
    tags: Array.isArray(options.tags) ? options.tags : undefined,
  });
};

const extractManagedCloudinaryPublicId = (assetUrl) => {
  if (!isCloudinaryConfigured() || !assetUrl) {
    return null;
  }

  try {
    const parsedUrl = new URL(assetUrl);
    if (parsedUrl.hostname !== "res.cloudinary.com") {
      return null;
    }

    const { cloud_name: cloudName } = getCloudinaryConfig();
    const normalizedFolder = getNormalizedCloudinaryFolder();
    const normalizedPath = parsedUrl.pathname.replace(/\/+$/, "");

    if (!normalizedPath.startsWith(`/${cloudName}/`)) {
      return null;
    }

    const folderMarker = `/${normalizedFolder}/`;
    const folderIndex = normalizedPath.indexOf(folderMarker);
    if (folderIndex === -1) {
      return null;
    }

    const publicPathWithExtension = normalizedPath.slice(folderIndex + 1);
    return publicPathWithExtension.replace(/\.[^./]+$/, "");
  } catch {
    return null;
  }
};

const isManagedCloudinaryUrl = (assetUrl) =>
  Boolean(extractManagedCloudinaryPublicId(assetUrl));

const deleteCloudinaryAssetByUrl = async (assetUrl) => {
  const publicId = extractManagedCloudinaryPublicId(assetUrl);
  if (!publicId) {
    return { deleted: false, reason: "not-managed-cloudinary-asset" };
  }

  return new Promise((resolve, reject) => {
    cloudinary.uploader.destroy(
      publicId,
      {
        resource_type: "image",
        invalidate: true,
      },
      (error, result) => {
        if (error) {
          reject(new Error(`Delete from Cloudinary failed: ${error.message}`));
          return;
        }

        resolve({
          deleted: result?.result === "ok",
          result,
          publicId,
        });
      }
    );
  });
};

module.exports = {
  deleteCloudinaryAssetByUrl,
  extractManagedCloudinaryPublicId,
  isManagedCloudinaryUrl,
  uploadBookCoverToCloudinary,
  uploadRemoteBookCoverToCloudinary,
};
