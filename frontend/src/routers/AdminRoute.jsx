import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { getAdminToken, hasValidAdminToken } from "../utils/adminAuth";

const AdminRoute = ({ children }) => {
  const { currentUser } = useAuth();
  const location = useLocation();
  const token = getAdminToken();

  const isAdmin = currentUser?.role === "admin" || hasValidAdminToken(token);

  if (!isAdmin) {
    return <Navigate to="/admin" replace state={{ from: location }} />;
  }

  return children;
};

export default AdminRoute;
