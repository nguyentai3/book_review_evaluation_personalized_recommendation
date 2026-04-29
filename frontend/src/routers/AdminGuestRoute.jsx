import { Navigate } from "react-router-dom";
import { getAdminToken, hasValidAdminToken } from "../utils/adminAuth";

const AdminGuestRoute = ({ children }) => {
  const token = getAdminToken();

  if (hasValidAdminToken(token)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

export default AdminGuestRoute;
