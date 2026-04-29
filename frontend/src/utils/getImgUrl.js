import getBaseUrl from "./baseURL";

const BOOK_IMAGE_PLACEHOLDER = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480" viewBox="0 0 320 480">
    <rect width="320" height="480" fill="#e5e7eb"/>
    <rect x="56" y="56" width="208" height="280" rx="18" fill="#cbd5e1"/>
    <rect x="80" y="364" width="160" height="16" rx="8" fill="#94a3b8"/>
    <rect x="96" y="392" width="128" height="12" rx="6" fill="#cbd5e1"/>
  </svg>`
)}`;

const isAbsoluteImageUrl = (value) =>
  value.startsWith("http://") ||
  value.startsWith("https://") ||
  value.startsWith("//") ||
  value.startsWith("data:image/");

const getImgPlaceholder = () => BOOK_IMAGE_PLACEHOLDER;

function getImgUrl(name) {
  const normalized = String(name || "").trim();
  if (!normalized) return getImgPlaceholder();

  if (normalized.startsWith("/uploads/")) {
    return `${getBaseUrl()}${normalized}`;
  }

  if (normalized.startsWith("uploads/")) {
    return `${getBaseUrl()}/${normalized}`;
  }

  if (normalized.startsWith("//")) {
    return `https:${normalized}`;
  }

  if (isAbsoluteImageUrl(normalized)) {
    return normalized;
  }

  try {
    return new URL(`../assets/books/${normalized}`, import.meta.url).href;
  } catch {
    return getImgPlaceholder();
  }
}

const applyCloudinaryThumbTransform = (url) => {
  const uploadMarker = "/upload/";
  const markerIndex = url.indexOf(uploadMarker);
  if (markerIndex === -1) return url;

  const prefix = url.slice(0, markerIndex + uploadMarker.length);
  const suffix = url.slice(markerIndex + uploadMarker.length);

  if (!suffix || /^[a-z]+_/.test(suffix)) {
    return url;
  }

  return `${prefix}f_auto,q_auto,w_240/${suffix}`;
};

function getImgThumb(name) {
  const url = getImgUrl(name);
  if (url.includes("res.cloudinary.com")) {
    return applyCloudinaryThumbTransform(url);
  }
  if (url && url.includes('covers.openlibrary.org') && url.endsWith('-L.jpg')) {
    return url.replace(/-L\.jpg$/, '-M.jpg');
  }
  return url;
}

export { getImgUrl, getImgThumb, getImgPlaceholder };
