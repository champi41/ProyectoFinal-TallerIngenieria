import { Navigate, Route, Routes, Link, useLocation } from "react-router-dom";
import ClientBookingPage from "./pages/ClientBookingPage";
import AdminLoginPage from "./pages/AdminLoginPage";
import ProfessionalDashboardPage from "./pages/ProfessionalDashboardPage";
import ProtectedRoute from "./components/ProtectedRoute";

function Layout({ children }) {
  const location = useLocation();

  return (
    <>
      <header className="app-header">
        <div className="app-header__inner">
          <div>
            <p className="app-eyebrow">AgendaPro</p>
            <h1 className="app-title">Reservas en tiempo real</h1>
          </div>
          <nav className="app-nav">
            <Link
              className={
                location.pathname === "/"
                  ? "app-nav__link app-nav__link--active"
                  : "app-nav__link"
              }
              to="/"
            >
              Reservar
            </Link>
            <Link
              className={
                location.pathname === "/admin"
                  ? "app-nav__link app-nav__link--active"
                  : "app-nav__link"
              }
              to="/admin"
            >
              Ingresar
            </Link>
          </nav>
        </div>
      </header>
      <main className="app-main">{children}</main>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <Layout>
            <ClientBookingPage />
          </Layout>
        }
      />
      <Route
        path="/admin"
        element={
          <Layout>
            <AdminLoginPage />
          </Layout>
        }
      />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Layout>
              <ProfessionalDashboardPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
