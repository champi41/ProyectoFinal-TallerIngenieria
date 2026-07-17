import { useEffect, useState, memo, useCallback } from "react";
import {
  listServices,
  createService,
  updateService,
  deleteService,
} from "../services/services";

const ServiceManager = memo(function ServiceManager() {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    nombre: "",
    descripcion: "",
    duracion: 30,
    precio: 0,
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    loadServices();
  }, []);

  async function loadServices() {
    try {
      setLoading(true);
      const data = await listServices();
      setServices(data);
    } catch (err) {
      setError("No se pudieron cargar los servicios");
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    setForm({ nombre: "", descripcion: "", duracion: 30, precio: 0 });
    setEditingId(null);
    setError("");
    setMessage("");
  }

  function handleEdit(service) {
    setEditingId(service.id);
    setForm({
      nombre: service.nombre,
      descripcion: service.descripcion,
      duracion: service.duracion,
      precio: service.precio,
    });
    setError("");
    setMessage("");
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === "duracion" || name === "precio" ? Number(value) : value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      if (editingId) {
        await updateService(editingId, form);
        setMessage("Servicio actualizado correctamente");
      } else {
        await createService(form);
        setMessage("Servicio creado correctamente");
      }
      resetForm();
      await loadServices();
    } catch (err) {
      setError(err?.response?.data?.error || "Error al guardar el servicio");
    }
  }

  async function handleDelete(id) {
    if (!window.confirm("¿Eliminar este servicio? Se perderán los bloques asociados.")) return;
    try {
      await deleteService(id);
      setMessage("Servicio eliminado");
      await loadServices();
    } catch (err) {
      setError(err?.response?.data?.error || "Error al eliminar");
    }
  }

  if (loading) return <div className="loading">Cargando servicios...</div>;

  return (
    <div className="panel">
      <h3 className="panel__title">Gestión de Servicios</h3>

      {message && <p className="notice notice--success">{message}</p>}
      {error && <p className="notice notice--error">{error}</p>}

      <form onSubmit={handleSubmit} className="stack stack--sm" style={{ marginBottom: "2rem" }}>
        <h4 style={{ margin: "0 0 0.5rem" }}>{editingId ? "Editar Servicio" : "Nuevo Servicio"}</h4>
        <div className="form-grid">
          <label className="field">
            <span className="field__label">Nombre *</span>
            <input
              type="text"
              name="nombre"
              value={form.nombre}
              onChange={handleChange}
              className="field__control"
              required
              placeholder="Ej: Consulta Legal"
            />
          </label>
          <label className="field">
            <span className="field__label">Duración (min) *</span>
            <input
              type="number"
              name="duracion"
              value={form.duracion}
              onChange={handleChange}
              className="field__control"
              min="1"
              max="480"
              step="1"
              required
            />
          </label>
          <label className="field">
            <span className="field__label">Precio *</span>
            <input
              type="number"
              name="precio"
              value={form.precio}
              onChange={handleChange}
              className="field__control"
              min="0"
              step="100"
              required
              placeholder="0"
            />
          </label>
          <label className="field field--full">
            <span className="field__label">Descripción</span>
            <textarea
              name="descripcion"
              value={form.descripcion}
              onChange={handleChange}
              className="field__control"
              rows={2}
              placeholder="Descripción opcional del servicio"
            />
          </label>
        </div>
        <div className="button-group">
          <button type="submit" className="button button--primary">
            {editingId ? "Actualizar" : "Crear"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} className="button button--ghost">
              Cancelar
            </button>
          )}
        </div>
      </form>

      <div className="panel panel--table">
        <table className="app-table">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Duración</th>
              <th>Precio</th>
              <th>Descripción</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {services.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-state">
                  No hay servicios configurados
                </td>
              </tr>
            ) : (
              services.map((service) => (
                <tr key={service.id}>
                  <td>{service.nombre}</td>
                  <td>{service.duracion} min</td>
                  <td>${service.precio.toLocaleString()}</td>
                  <td>{service.descripcion || "-"}</td>
                  <td>
                    <span
                      className={`badge ${service.activo ? "badge--success" : "badge--muted"}`}
                    >
                      {service.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td>
                    <button
                      onClick={() => handleEdit(service)}
                      className="button button--small button--secondary"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => handleDelete(service.id)}
                      className="button button--small button--danger"
                    >
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
);
});
export default ServiceManager;