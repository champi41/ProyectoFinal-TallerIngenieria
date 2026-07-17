const express = require("express");
const { requireProfessional } = require("../middleware/authMiddleware");
const {
  handleCreateAvailability,
  handleListAvailability,
} = require("../controllers/availabilityController");

const router = express.Router();

router.get("/slots", handleListAvailability);
router.post("/slots", requireProfessional, handleCreateAvailability);

module.exports = router;
