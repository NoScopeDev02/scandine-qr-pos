import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";

const SUPER_ADMIN_UID   = import.meta.env.VITE_SUPER_ADMIN_UID;
const SUPER_ADMIN_EMAIL = import.meta.env.VITE_SUPER_ADMIN_EMAIL;

/**
 * SuperAdminRoute — Double-checks both UID *and* email.
 * If either fails, redirects to /login (not just /).
 */
export default function SuperAdminRoute() {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="flex justify-center items-center h-screen bg-gray-900">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-yellow-500" />
            </div>
        );
    }

    const isAuthorized =
        user &&
        user.uid   === SUPER_ADMIN_UID &&
        user.email === SUPER_ADMIN_EMAIL;

    if (!isAuthorized) {
        return <Navigate to="/login" replace />;
    }

    return <Outlet />;
}
