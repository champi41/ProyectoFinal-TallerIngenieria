const {
  listServices,
  getService,
  createService,
  updateService,
  deleteService,
  listWeeklySchedules,
  upsertWeeklySchedule,
  deleteWeeklySchedule,
  generateSlotsForService,
  generateSlotsForAllServices,
} = require("../services/serviceService");

async function handleListServices(req, res, next) {
  try {
    const services = await listServices();
    return res.json(services);
  } catch (error) {
    return next(error);
  }
}

async function handleGetService(req, res, next) {
  try {
    const service = await getService(req.params.id);
    if (!service) return res.status(404).json({ error: "Servicio no encontrado" });
    return res.json(service);
  } catch (error) {
    return next(error);
  }
}

async function handleCreateService(req, res, next) {
  try {
    const service = await createService(req.body);
    return res.status(201).json(service);
  } catch (error) {
    return next(error);
  }
}

async function handleUpdateService(req, res, next) {
  try {
    const service = await updateService(req.params.id, req.body);
    return res.json(service);
  } catch (error) {
    return next(error);
  }
}

async function handleDeleteService(req, res, next) {
  try {
    await deleteService(req.params.id);
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

async function handleListWeeklySchedules(req, res, next) {
  try {
    const schedules = await listWeeklySchedules();
    return res.json(schedules);
  } catch (error) {
    return next(error);
  }
}

async function handleUpsertWeeklySchedule(req, res, next) {
  try {
    const schedule = await upsertWeeklySchedule(req.body);
    return res.json(schedule);
  } catch (error) {
    return next(error);
  }
}

async function handleDeleteWeeklySchedule(req, res, next) {
  try {
    await deleteWeeklySchedule(Number(req.params.diaSemana));
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

async function handleGenerateSlotsForService(req, res, next) {
  try {
    const { startDate, endDate } = req.body;
    if (!startDate || !endDate) {
      return res.status(400).json({ error: "startDate y endDate son obligatorios" });
    }
    const result = await generateSlotsForService(req.params.id, startDate, endDate);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

async function handleGenerateSlotsForAllServices(req, res, next) {
  try {
    const { startDate, endDate } = req.body;
    if (!startDate || !endDate) {
      return res.status(400).json({ error: "startDate y endDate son obligatorios" });
    }
    const result = await generateSlotsForAllServices(startDate, endDate);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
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
};