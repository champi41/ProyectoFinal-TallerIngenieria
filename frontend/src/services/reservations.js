import api from "./api";

export async function reserveSlot(payload) {
  const { data } = await api.post("/reservations/reserve", payload);
  return data;
}

export async function listAgenda() {
  const { data } = await api.get("/reservations/agenda");
  return data;
}
export async function listAvailableSlots(params) {
  const { data } = await api.get("/reservations/available", { params });
  return data;
}
export async function cancelReservation(id) {
  const { data } = await api.patch(`/reservations/${encodeURIComponent(id)}/cancel`);
  return data;
}
