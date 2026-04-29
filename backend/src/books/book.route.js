const express = require('express');
const {
  postABook,
  getAllBooks,
  searchBooks,
  getSingleBook,
  UpdateBook,
  deleteABook,
} = require('./book.controller');
const { getBookReviews, addBookReview, voteReview, reportReview, resubmitRejectedReview, editPublishedReview, deleteOwnReview } = require('../reviews/review.controller');
const { getBookRecommendations } = require('../recommender/recommender.controller');
const verifyAdminToken = require('../middleware/verifyAdminToken');
const verifyUserToken = require('../middleware/verifyUserToken');
const optionalUserToken = require('../middleware/optionalUserToken');
const asyncHandler = require('../middleware/asyncHandler');
const {
  validateNumericIdParam,
  validateCreateBook,
  validateUpdateBook,
  validateCreateReview,
} = require('../middleware/requestValidators');

const router = express.Router();

router.post('/create-book', verifyAdminToken, validateCreateBook, postABook);

router.get('/', getAllBooks);
router.get('/search', searchBooks);

router.get('/:id/recommendations', optionalUserToken, validateNumericIdParam('id'), getBookRecommendations);

router.get('/:id/reviews', optionalUserToken, validateNumericIdParam('id'), asyncHandler(getBookReviews));
router.post(
  '/:id/reviews',
  verifyUserToken,
  validateNumericIdParam('id'),
  validateCreateReview,
  asyncHandler(addBookReview)
);
router.patch(
  '/:id/reviews/:reviewId/resubmit',
  verifyUserToken,
  validateNumericIdParam('id'),
  validateNumericIdParam('reviewId'),
  validateCreateReview,
  asyncHandler(resubmitRejectedReview)
);
router.patch(
  '/:id/reviews/:reviewId/edit',
  verifyUserToken,
  validateNumericIdParam('id'),
  validateNumericIdParam('reviewId'),
  validateCreateReview,
  asyncHandler(editPublishedReview)
);
router.delete(
  '/:id/reviews/:reviewId',
  verifyUserToken,
  validateNumericIdParam('id'),
  validateNumericIdParam('reviewId'),
  asyncHandler(deleteOwnReview)
);
router.post(
  '/:id/reviews/:reviewId/vote',
  verifyUserToken,
  validateNumericIdParam('id'),
  validateNumericIdParam('reviewId'),
  asyncHandler(voteReview)
);
router.post(
  '/:id/reviews/:reviewId/report',
  verifyUserToken,
  validateNumericIdParam('id'),
  validateNumericIdParam('reviewId'),
  asyncHandler(reportReview)
);

router.get('/:id', validateNumericIdParam('id'), getSingleBook);

router.put('/edit/:id', verifyAdminToken, validateNumericIdParam('id'), validateUpdateBook, UpdateBook);

router.delete('/:id', verifyAdminToken, validateNumericIdParam('id'), deleteABook);

module.exports = router;
