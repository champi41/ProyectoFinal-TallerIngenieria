import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { cancelReservation, listAgenda } from "../services/reservations";
import { uploadProfileAsset } from "../services/uploads";
import ServiceManager from "../components/ServiceManager";
import WeeklyScheduleManager from "../components/WeeklyScheduleManager";

export default function ProfessionalDashboardPage() {
  const navigate = useNavigate();
  const professional = useMemo(() => {
    try {
      return JSON.parse(
        localStorage.getItem("agendapro_professional") || "null",
      );
    } catch {
      return null;
    }
  }, []);

  const [agenda, setAgenda] = useState([]);
  const [upload, setUpload] = useState(null);
  const [assetUrl, setAssetUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const rowsPerPage = 20;

  const refreshAgenda = useCallback(async () => {
    const data = await listAgenda();
    // Agrupar reservas multi-bloque (misma fecha, servicio, cliente, estado)
    const grouped = new Map();
    data.forEach(item => {
      const key = `${item.fecha}-${item.servicio}-${item.clienteNombre}-${item.estado}`;
      if (!grouped.has(key)) {
        grouped.set(key, { ...item, horas: [item.hora], ids: [item.id] });
      } else {
        const existing = grouped.get(key);
        existing.horas.push(item.hora);
        existing.ids.push(item.id);
      }
    });
    
    // Crear items agrupados
    const result = Array.from(grouped.values()).map(item => ({
      ...item,
      hora: item.horas.length > 1 
        ? `${item.horas.sort()[0]} - ${item.horas.sort().slice(-1)[0]}` 
        : item.hora,
      bloques: item.horas.length
    })).sort((a, b) => {
      const left = `${a.fecha}${a.hora}`;
      const right = `${b.fecha}${b.hora}`;
      return left.localeCompare(right);
    });
    
    setAgenda(result);
  }, []);

  const totalPages = Math.ceil(agenda.length / rowsPerPage);
  const startIndex = (currentPage - 1) * rowsPerPage;
  const paginatedAgenda = agenda.slice(startIndex, startIndex + rowsPerPage);

  useEffect(() => {
    refreshAgenda().catch(() => setError("No se pudo cargar la agenda"));
  }, [refreshAgenda]);

  async function handleUpload(event) {
    event.preventDefault();
    setMessage("");
    setError("");

    if (!upload) {
      setError("Selecciona una imagen primero");
      return;
    }

    try {
      const result = await uploadProfileAsset(upload);
      setAssetUrl(result.url);
      setMessage("Imagen subida a S3 correctamente.");
    } catch (err) {
      setError(err?.response?.data?.error || "No se pudo subir la imagen");
    }
  }

  function logout() {
    localStorage.removeItem("agendapro_token");
    localStorage.removeItem("agendapro_professional");
    navigate("/admin");
  }

  async function handleCancel(item) {
    try {
      console.log("Canceling reservation:", item.id);
      // Si tiene múltiples IDs (reserva multi-bloque), cancelar todos
      const idsToCancel = item.ids || [item.id];
      await Promise.all(idsToCancel.map(id => cancelReservation(id)));
      console.log("Cancel result: success");
      setMessage("Reserva cancelada correctamente");
      await new Promise(r => setTimeout(r, 300));
      await refreshAgenda();
    } catch (err) {
      console.error("Error canceling:", err);
      setError(err?.response?.data?.error || err.message || "No se pudo cancelar");
    }
  }

  return (
    <section className="page-section">
      <div className="panel panel--toolbar">
        <div>
          <p className="app-eyebrow">Panel profesional</p>
          <h2 className="page-title page-title--compact">
            Agenda, disponibilidad y activos
          </h2>
          <p className="page-copy page-copy--small">
            Usuario autenticado: {professional?.username || "profesional"}
          </p>
        </div>
        <button onClick={logout} className="button button--ghost">
          Cerrar sesión
        </button>
      </div>

      {message ? <p className="notice notice--success">{message}</p> : null}
      {error ? <p className="notice notice--error">{error}</p> : null}

      <div className="dashboard-grid dashboard-grid--mt">
        <ServiceManager />
        <WeeklyScheduleManager />
      </div>

      <div className="panel panel--table panel--table-mt">
        <h3 className="panel__title">Agenda y reservas</h3>
        <div className="table-wrap">
          <table className="app-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Hora</th>
                <th>Servicio</th>
                <th>Cliente</th>
                <th>Bloques</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {paginatedAgenda.map((item) => (
                <tr key={item.id}>
                  <td>{item.fecha}</td>
                  <td>{item.hora}</td>
                  <td>{item.servicio}</td>
                  <td>{item.clienteNombre || "-"}</td>
                  <td>{item.bloques > 1 ? `${item.bloques} bloques` : "1"}</td>
                  <td>{item.estado}</td>
                  <td>
                    {item.estado === "reservado" ? (
                      <button
                        onClick={() => handleCancel(item)}
                        className="button button--danger button--small"
                      >
                        Cancelar
                      </button>
                    ) : (
                      <span className="muted-copy">Sin acción</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
        {totalPages > 1 && (
          <div className="pagination" style={{ display: "flex", justifyContent: "center", gap: "0.5rem", marginTop: "1rem", flexWrap: "wrap" }}>
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="button button--secondary button--small"
            >
              Anterior
            </button>
            <span style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`button button--small ${currentPage === page ? "button--primary" : "button--secondary"}`}
                  style={{ minWidth: "2rem" }}
                >
                  {page}
                </button>
              ))}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="button button--secondary button--small"
            >
              Siguiente
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
