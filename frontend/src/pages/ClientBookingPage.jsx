import { useEffect, useMemo, useState } from "react";
import { listAvailableSlots } from "../services/availability";
import { reserveSlot } from "../services/reservations";
import { listServices } from "../services/services";

export default function ClientBookingPage() {
  const [services, setServices] = useState([]);
  const [form, setForm] = useState({
    fecha: "",
    hora: "",
    clienteNombre: "",
    clienteEmail: "",
    clienteTelefono: "",
    servicio: "",
  });
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const today = useMemo(() => new Date().toISOString().split("T")[0], []);

  useEffect(() => {
    async function loadServices() {
      try {
        const data = await listServices();
        const servicesArray = Array.isArray(data) ? data : [];
        setServices(servicesArray);
        if (servicesArray.length > 0) {
          setForm((current) => ({ ...current, servicio: servicesArray[0].nombre }));
        }
      } catch {
        setError("No se pudieron cargar los servicios");
        setServices([]);
      }
    }
    loadServices();
  }, []);

  useEffect(() => {
    setForm((current) => ({ ...current, fecha: today }));
  }, [today]);

  useEffect(() => {
    async function fetchSlots() {
      if (!form.fecha || !form.servicio) {
        setSlots([]);
        return;
      }

      try {
        const data = await listAvailableSlots({
          fecha: form.fecha,
          servicio: form.servicio,
        });
        console.log("Slots fetched:", data);
        const slotsArray = Array.isArray(data) ? data : [];
        setSlots(slotsArray);
        setForm((current) => ({
          ...current,
          hora: slotsArray.some((slot) => slot.hora === current.hora)
            ? current.hora
            : slotsArray[0]?.hora || "",
        }));
      } catch (err) {
        console.error("Error fetching slots:", err);
        setError("No se pudieron cargar los horarios: " + (err.message || "Error desconocido"));
        setSlots([]);
      }
    }

    fetchSlots();
  }, [form.fecha, form.servicio]);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    try {
      await reserveSlot(form);
      setMessage("Reserva confirmada correctamente.");
      const data = await listAvailableSlots({
        fecha: form.fecha,
        servicio: form.servicio,
      });
      setSlots(data);
      setForm((current) => ({ ...current, hora: data[0]?.hora || "" }));
    } catch (err) {
      setError(err?.response?.data?.error || "No se pudo crear la reserva");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="page-section">
      <div className="stack">
        <div className="panel panel--hero">
          <p className="app-eyebrow">Vista del cliente</p>
          <h2 className="page-title">Reserva tu cita sin fricción</h2>
          <p className="page-copy">
            Elige el servicio, revisa los bloques horarios disponibles en tiempo
            real y confirma tu reserva al instante.
          </p>
        </div>

        <form className="panel" onSubmit={handleSubmit}>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Servicio</span>
              <select
                value={form.servicio}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    servicio: event.target.value,
                  }))
                }
                className="field__control"
                disabled={services.length === 0}
              >
                {services.length === 0 ? (
                  <option value="">Cargando servicios...</option>
                ) : (
                  services.map((service) => (
                    <option key={service.id} value={service.nombre}>
                      {service.nombre} ({service.duracion} min)
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="field">
              <span className="field__label">Fecha</span>
              <input
                type="date"
                min={today}
                value={form.fecha}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    fecha: event.target.value,
                  }))
                }
                className="field__control"
              />
            </label>

            <label className="field">
              <span className="field__label">Horario disponible</span>
              <select
                value={form.hora}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    hora: event.target.value,
                  }))
                }
                className="field__control"
                disabled={slots.length === 0}
              >
                <option value="">
                  {slots.length === 0 && error
                    ? "Error al cargar horarios"
                    : slots.length === 0
                    ? "No hay horarios disponibles"
                    : "Selecciona un bloque"}
                </option>
                {slots.map((slot) => (
                  <option key={slot.id} value={slot.hora}>
                    {slot.hora}
                  </option>
                ))}
              </select>
              {slots.length === 0 && error && (
                <p className="muted-copy" style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>
                  {error}
                </p>
              )}
            </label>

            <label className="field">
              <span className="field__label">Teléfono</span>
              <input
                type="tel"
                value={form.clienteTelefono}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    clienteTelefono: event.target.value,
                  }))
                }
                className="field__control"
                placeholder="+56 9 1234 5678"
              />
            </label>

            <label className="field field--full">
              <span className="field__label">Nombre completo</span>
              <input
                type="text"
                value={form.clienteNombre}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    clienteNombre: event.target.value,
                  }))
                }
                className="field__control"
                placeholder="Ingresa tu nombre"
              />
            </label>

            <label className="field field--full">
              <span className="field__label">Correo electrónico</span>
              <input
                type="email"
                value={form.clienteEmail}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    clienteEmail: event.target.value,
                  }))
                }
                className="field__control"
                placeholder="correo@ejemplo.com"
              />
            </label>
          </div>

          {message ? <p className="notice notice--success">{message}</p> : null}
          {error ? <p className="notice notice--error">{error}</p> : null}

          <button disabled={loading || slots.length === 0} className="button button--primary">
            {loading ? "Procesando..." : "Confirmar reserva"}
          </button>
        </form>
      </div>
    </section>
  );
}