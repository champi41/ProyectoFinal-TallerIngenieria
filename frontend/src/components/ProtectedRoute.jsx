import { Navigate } from "react-router-dom";

export default function ProtectedRoute({ children }) {
  const token = localStorage.getItem("agendapro_token");

  if (!token) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}
