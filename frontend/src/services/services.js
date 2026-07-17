import api from "./api";

export async function listServices() {
  const { data } = await api.get("/services");
  return data;
}

export async function getService(id) {
  const { data } = await api.get(`/services/${id}`);
  return data;
}

export async function createService(payload) {
  const { data } = await api.post("/services", payload);
  return data;
}

export async function updateService(id, payload) {
  const { data } = await api.patch(`/services/${id}`, payload);
  return data;
}

export async function deleteService(id) {
  const { data } = await api.delete(`/services/${id}`);
  return data;
}

export async function listWeeklySchedules() {
  const { data } = await api.get("/services/schedule");
  return data;
}

export async function upsertWeeklySchedule(payload) {
  const { data } = await api.post("/services/schedule", payload);
  return data;
}

export async function deleteWeeklySchedule(diaSemana) {
  const { data } = await api.delete(`/services/schedule/${diaSemana}`);
  return data;
}

export async function generateSlotsForService(serviceId, startDate, endDate) {
  const { data } = await api.post(`/services/generate/${serviceId}`, { startDate, endDate });
  return data;
}

export async function generateSlotsForAllServices(startDate, endDate) {
  const { data } = await api.post("/services/generate-all", { startDate, endDate });
  return data;
}