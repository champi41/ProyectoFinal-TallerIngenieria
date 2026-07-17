import { useEffect, useState, memo, useCallback } from "react";
import {
  listWeeklySchedules,
  upsertWeeklySchedule,
} from "../services/services";

const DAYS = [
  { key: 0, label: "Domingo", short: "Do" },
  { key: 1, label: "Lunes", short: "Lu" },
  { key: 2, label: "Martes", short: "Ma" },
  { key: 3, label: "Miércoles", short: "Mi" },
  { key: 4, label: "Jueves", short: "Ju" },
  { key: 5, label: "Viernes", short: "Vi" },
  { key: 6, label: "Sábado", short: "Sá" },
];

const WeeklyScheduleManager = memo(function WeeklyScheduleManager() {
  const [schedules, setSchedules] = useState({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    loadSchedules();
  }, []);

  async function loadSchedules() {
    try {
      setLoading(true);
      const data = await listWeeklySchedules();
      const map = {};
      data.forEach((s) => (map[s.diaSemana] = s));
      setSchedules(map);
    } catch (err) {
      setError("No se pudo cargar el horario semanal");
    } finally {
      setLoading(false);
    }
  }

  const handleToggleDay = useCallback((diaSemana) => {
    const current = schedules[diaSemana] || { diaSemana, horaInicio: "09:00", horaFin: "18:00", activo: false };
    setError("");
    setMessage("");
    setSchedules((prev) => ({
      ...prev,
      [diaSemana]: { ...current, activo: !current.activo },
    }));
    setHasChanges(true);
  }, [schedules]);

  const handleTimeChange = useCallback((diaSemana, field, value) => {
    const current = schedules[diaSemana] || { diaSemana, horaInicio: "09:00", horaFin: "18:00", activo: false };
    setSchedules((prev) => ({
      ...prev,
      [diaSemana]: { ...current, [field]: value },
    }));
    setHasChanges(true);
  }, [schedules]);

  async function handleSaveAll() {
    setError("");
    setMessage("");
    try {
      const promises = Object.entries(schedules).map(([diaSemana, schedule]) => {
        const payload = {
          diaSemana: Number(diaSemana),
          horaInicio: schedule.horaInicio || "09:00",
          horaFin: schedule.horaFin || "18:00",
          activo: schedule.activo || false,
        };
        return upsertWeeklySchedule(payload);
      });
      await Promise.all(promises);
      setMessage("Horario guardado correctamente");
      setHasChanges(false);
    } catch (err) {
      setError(err?.response?.data?.error || "Error al guardar horario");
    }
  }

  if (loading) return <div className="loading">Cargando horario...</div>;

  return (
    <div className="panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h3 className="panel__title">Horario Semanal</h3>
        {hasChanges && (
          <button onClick={handleSaveAll} className="button button--primary">
            Guardar cambios
          </button>
        )}
      </div>

      <p className="page-copy page-copy--small" style={{ marginBottom: "1rem" }}>
        Configura los días y horarios. Los cambios se guardan todos juntos al pulsar "Guardar cambios".
      </p>

      {message && <p className="notice notice--success">{message}</p>}
      {error && <p className="notice notice--error">{error}</p>}

      <div className="weekly-schedule-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem" }}>
        {DAYS.map((day) => {
          const schedule = schedules[day.key];
          const isActive = schedule?.activo;
          return (
            <div key={day.key} className={`schedule-day ${isActive ? "active" : ""}`} style={{
              border: "1px solid var(--color-border)",
              borderRadius: "8px",
              padding: "1rem",
              background: isActive ? "var(--color-surface)" : "var(--color-bg)",
              transition: "all 0.2s"
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.75rem" }}>
                <span style={{ fontWeight: 600, textTransform: "capitalize" }}>{day.label}</span>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={() => handleToggleDay(day.key)}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>

              <div className="stack stack--sm" style={{ marginBottom: "0.75rem" }}>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <label style={{ flex: 1, fontSize: "0.75rem", color: "var(--color-muted)" }}>Inicio</label>
                  <label style={{ flex: 1, fontSize: "0.75rem", color: "var(--color-muted)" }}>Fin</label>
                </div>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <input
                    type="time"
                    value={schedule?.horaInicio || "09:00"}
                    onChange={(e) => handleTimeChange(day.key, "horaInicio", e.target.value)}
                    className="field__control"
                    style={{ flex: 1 }}
                  />
                  <input
                    type="time"
                    value={schedule?.horaFin || "18:00"}
                    onChange={(e) => handleTimeChange(day.key, "horaFin", e.target.value)}
                    className="field__control"
                    style={{ flex: 1 }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export default WeeklyScheduleManager;