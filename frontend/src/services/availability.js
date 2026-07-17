import api from "./api";

export async function listAvailableSlots(params) {
  const { data } = await api.get("/availability/slots", { params });
  return data;
}

export async function createAvailabilitySlot(payload) {
  const { data } = await api.post("/availability/slots", payload);
  return data;
}
