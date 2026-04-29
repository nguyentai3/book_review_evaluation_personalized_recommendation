const express = require("express");
const {
  listAdminUsers,
  createAdminUser,
  updateAdminUser,
  deleteAdminUser,
} = require("./admin.user.controller");
const {
  validateNumericIdParam,
  validateCreateUser,
  validateUpdateUser,
} = require("../middleware/requestValidators");

const router = express.Router();

router.get("/", listAdminUsers);
router.post("/", validateCreateUser, createAdminUser);
router.patch(
  "/:id",
  validateNumericIdParam("id"),
  validateUpdateUser,
  updateAdminUser
);
router.delete("/:id", validateNumericIdParam("id"), deleteAdminUser);

module.exports = router;
