const express = require("express");
const { requireProfessional } = require("../middleware/authMiddleware");
const {
  handleReserveSlot,
  handleCancelReservation,
  handleListAgenda,
  handleListReservedAgenda,
} = require("../controllers/reservationController");

const router = express.Router();

router.get("/agenda", requireProfessional, handleListAgenda);
router.get("/agenda/reserved", requireProfessional, handleListReservedAgenda);
router.post("/reserve", handleReserveSlot);
router.patch("/:id/cancel", requireProfessional, handleCancelReservation);

module.exports = router;
