const express = require("express");
const router = express.Router();
const {
  handleListServices,
  handleGetService,
  handleCreateService,
  handleUpdateService,
  handleDeleteService,
  handleListWeeklySchedules,
  handleUpsertWeeklySchedule,
  handleDeleteWeeklySchedule,
  handleGenerateSlotsForService,
  handleGenerateSlotsForAllServices,
} = require("../controllers/serviceController");

router.get("/", handleListServices);
router.get("/schedule", handleListWeeklySchedules);
router.post("/schedule", handleUpsertWeeklySchedule);
router.delete("/schedule/:diaSemana", handleDeleteWeeklySchedule);

router.get("/:id", handleGetService);
router.post("/", handleCreateService);
router.put("/:id", handleUpdateService);
router.delete("/:id", handleDeleteService);

router.post("/:id/generate-slots", handleGenerateSlotsForService);
router.post("/generate-slots-all", handleGenerateSlotsForAllServices);

module.exports = router;