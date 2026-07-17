const {
  reserveSlot,
  cancelReservation,
  listAgenda,
  listReservedAgenda,
} = require("../services/reservationService");

async function handleReserveSlot(req, res, next) {
  try {
    const result = await reserveSlot(req.body);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

async function handleCancelReservation(req, res, next) {
  try {
    const result = await cancelReservation(req.params.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

async function handleListAgenda(req, res, next) {
  try {
    const result = await listAgenda();
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

async function handleListReservedAgenda(req, res, next) {
  try {
    const result = await listReservedAgenda();
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  handleReserveSlot,
  handleCancelReservation,
  handleListAgenda,
  handleListReservedAgenda,
};
