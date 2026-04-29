const express = require('express');
const { getCart, syncCart } = require('./cart.controller');
const verifyUserToken = require('../middleware/verifyUserToken');

const router = express.Router();

router.use(verifyUserToken);

router.get('/', getCart);
router.post('/sync', syncCart);

module.exports = router;
