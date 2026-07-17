import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { login } from "../services/auth";

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      const result = await login(username, password);
      localStorage.setItem("agendapro_token", result.token);
      localStorage.setItem(
        "agendapro_professional",
        JSON.stringify(result.professional),
      );
      navigate("/dashboard");
    } catch (err) {
      setError(err?.response?.data?.error || "No se pudo iniciar sesión");
    }
  }

  return (
    <section className="page-grid page-grid--admin-login">
      <div className="panel panel--hero">
        <p className="app-eyebrow">Acceso privado</p>
        <h2 className="page-title">Panel del profesional</h2>
        <p className="page-copy">
          Gestiona horarios disponibles, revisa tu agenda, cancela reservas y
          sube la imagen o logo de tu servicio.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="panel form-card">
        <div className="stack stack--sm">
          <label className="field">
            <span className="field__label">Usuario</span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="field__control"
              placeholder="profesional"
            />
          </label>

          <label className="field">
            <span className="field__label">Contraseña</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="field__control"
              placeholder="********"
            />
          </label>
        </div>

        {error ? <p className="notice notice--error">{error}</p> : null}

        <button className="button button--secondary">Entrar al panel</button>
      </form>
    </section>
  );
}
