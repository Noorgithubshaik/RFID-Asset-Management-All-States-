import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { can, isLoggedIn, isSuperAdmin, isEntityUser, getEntitySession } from "./permissions.js";

// Wrap a route element to protect it:
//
//   <RequirePermission module="Users" action="add"><OEMAdminAdd /></RequirePermission>
//   <RequirePermission superAdminOnly><OEMSuperAdmin /></RequirePermission>
//   <RequirePermission entityOnly><EntityHome /></RequirePermission>
//
// - not logged in            -> back to the login page
// - entity user (rice mill, godown, ...) on a page its type is not allowed -> their home page
// - entity user who must change the password -> the change password page
// - admin user on an entity page -> the dashboard
// - logged in, no permission -> back to the dashboard
export const ENTITY_HOME = "/entityhome";
export const ENTITY_PASSWORD = "/entitypassword";

export default function RequirePermission({
  module,
  action = "allow",
  superAdminOnly = false,
  entityOnly = false,
  children,
}) {
  const location = useLocation();

  if (!isLoggedIn()) {
    return <Navigate to="/" replace />;
  }

  if (isEntityUser()) {
    const session = getEntitySession();
    if (!session.token) return <Navigate to="/oemlogout" replace />;
    if (session.mustChange && location.pathname !== ENTITY_PASSWORD) {
      return <Navigate to={ENTITY_PASSWORD} replace />;
    }
    // own pages: always; SuperAdmin pages: never;
    // other pages: only what SuperAdmin allowed for this type
    if (entityOnly) return children;
    if (superAdminOnly) return <Navigate to={ENTITY_HOME} replace />;
    if (module) return can(module, action) ? children : <Navigate to={ENTITY_HOME} replace />;
    // pages without a module: the Dashboard, always open for supply chain users
    return children;
  }

  if (entityOnly) {
    return <Navigate to="/oemwelcome" replace />;
  }

  if (superAdminOnly) {
    return isSuperAdmin() ? children : <Navigate to="/oemwelcome" replace />;
  }

  if (module && !can(module, action)) {
    return <Navigate to="/oemwelcome" replace />;
  }

  return children;
}
