

let _tfidfCache = null;
let _collabCache = null;
let _ratingCache = null;

// cache TTL: tfidf 10p, collab + rating 15p (test thay du de tranh tinh lai lien tuc)
const TFIDF_TTL = 10 * 60 * 1000;
const COLLAB_TTL = 15 * 60 * 1000;
const RATING_TTL = 15 * 60 * 1000;

const isFresh = (entry, ttl) =>
  entry !== null && Date.now() - entry.builtAt < ttl;

const getTfidfCache = () => (isFresh(_tfidfCache, TFIDF_TTL) ? _tfidfCache : null);

const setTfidfCache = (data) => {
  _tfidfCache = { ...data, builtAt: Date.now() };
};

const invalidateTfidf = () => {
  _tfidfCache = null;
};

const getCollabCache = () => (isFresh(_collabCache, COLLAB_TTL) ? _collabCache : null);

const setCollabCache = (data) => {
  _collabCache = { ...data, builtAt: Date.now() };
};

const invalidateCollab = () => {
  _collabCache = null;
};

const getRatingCache = () => (isFresh(_ratingCache, RATING_TTL) ? _ratingCache : null);

const setRatingCache = (data) => {
  _ratingCache = { ...data, builtAt: Date.now() };
};

const invalidateRatings = () => {
  _ratingCache = null;
};

let _bookCatalogCache = null;
const BOOK_CATALOG_TTL = 10 * 60 * 1000;

const getBookCatalogCache = () =>
  isFresh(_bookCatalogCache, BOOK_CATALOG_TTL) ? _bookCatalogCache : null;

const setBookCatalogCache = (data) => {
  _bookCatalogCache = { ...data, builtAt: Date.now() };
};

const invalidateBookCatalog = () => {
  _bookCatalogCache = null;
};

let _popularityCache = null;
const POPULARITY_TTL = 15 * 60 * 1000;

const getPopularityCache = () =>
  isFresh(_popularityCache, POPULARITY_TTL) ? _popularityCache : null;

const setPopularityCache = (data) => {
  _popularityCache = { ...data, builtAt: Date.now() };
};

const invalidatePopularity = () => {
  _popularityCache = null;
};

const _userProfileCache = new Map();
const USER_PROFILE_TTL = 10 * 60 * 1000;
const MAX_USER_PROFILES = 100;

const getUserProfileCache = (userId) => {
  const entry = _userProfileCache.get(String(userId));
  return entry && isFresh(entry, USER_PROFILE_TTL) ? entry : null;
};

const setUserProfileCache = (userId, data) => {
  const key = String(userId);
  _userProfileCache.delete(key);
  if (_userProfileCache.size >= MAX_USER_PROFILES) {
    const oldest = _userProfileCache.keys().next().value;
    _userProfileCache.delete(oldest);
  }
  _userProfileCache.set(key, { ...data, builtAt: Date.now() });
};

const invalidateUserProfile = () => {
  _userProfileCache.clear();
};

const invalidateAll = () => {
  invalidateTfidf();
  invalidateCollab();
  invalidateRatings();
  invalidateBookCatalog();
  invalidatePopularity();
  invalidateUserProfile();
};

module.exports = {
  getTfidfCache,
  setTfidfCache,
  invalidateTfidf,
  getCollabCache,
  setCollabCache,
  invalidateCollab,
  getRatingCache,
  setRatingCache,
  invalidateRatings,
  getBookCatalogCache,
  setBookCatalogCache,
  invalidateBookCatalog,
  getPopularityCache,
  setPopularityCache,
  invalidatePopularity,
  getUserProfileCache,
  setUserProfileCache,
  invalidateUserProfile,
  invalidateAll,
};
