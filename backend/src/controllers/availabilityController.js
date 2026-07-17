const {
  createAvailabilitySlot,
  listAvailableSlots,
} = require("../services/reservationService");

async function handleCreateAvailability(req, res, next) {
  try {
    const result = await createAvailabilitySlot(req.body);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

async function handleListAvailability(req, res, next) {
  try {
    const result = await listAvailableSlots({
      fecha: req.query.fecha,
      servicio: req.query.servicio,
    });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  handleCreateAvailability,
  handleListAvailability,
};
