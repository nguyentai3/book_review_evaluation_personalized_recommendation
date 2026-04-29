const express = require('express');
const { createAOrder, getOrderByEmail, getMyOrders, cancelMyOrder } = require('./order.controller');
const { submitEvaluation, getMyEvaluations, getOrderEvaluation, getEvaluationSummary } = require('./evaluation.controller');
const asyncHandler = require("../middleware/asyncHandler");
const verifyUserToken = require("../middleware/verifyUserToken");
const {
  validateCreateOrder,
  validateEmailParam,
  validateNumericIdParam,
} = require('../middleware/requestValidators');

const router =  express.Router();

router.post('/', verifyUserToken, validateCreateOrder, asyncHandler(createAOrder));

router.get('/mine', verifyUserToken, asyncHandler(getMyOrders));

router.get('/evaluations/mine', verifyUserToken, asyncHandler(getMyEvaluations));

router.get('/evaluations/summary', asyncHandler(getEvaluationSummary));

router.get(
  '/email/:email',
  verifyUserToken,
  validateEmailParam('email'),
  asyncHandler(getOrderByEmail)
);

router.patch(
  '/:id/cancel',
  verifyUserToken,
  validateNumericIdParam('id'),
  asyncHandler(cancelMyOrder)
);

router.post(
  '/:id/evaluate',
  verifyUserToken,
  validateNumericIdParam('id'),
  asyncHandler(submitEvaluation)
);

router.get(
  '/:id/evaluation',
  verifyUserToken,
  validateNumericIdParam('id'),
  asyncHandler(getOrderEvaluation)
);

module.exports = router;
