import { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { CartProvider } from "./contexts/CartContext";

import ProtectedRoute from "./components/admin/ProtectedRoute";
import SuperAdminRoute from "./components/admin/SuperAdminRoute";
import FeatureGuard from "./components/common/FeatureGuard";

// Route-level code splitting
const LandingPage       = lazy(() => import("./pages/LandingPage"));
const SignupPage        = lazy(() => import("./pages/SignupPage"));
const SetupWizard       = lazy(() => import("./pages/SetupWizard"));
const Login             = lazy(() => import("./pages/admin/Login"));
const DashboardLayout   = lazy(() => import("./pages/admin/DashboardLayout"));
const KanbanBoard       = lazy(() => import("./pages/admin/KanbanBoard"));
const Analytics         = lazy(() => import("./pages/admin/Analytics"));
const SubscriptionPlans = lazy(() => import("./pages/admin/SubscriptionPlans"));
const MenuManager       = lazy(() => import("./pages/admin/MenuManager"));
const Settings          = lazy(() => import("./pages/admin/Settings"));
const SuperAdminPortal  = lazy(() => import("./pages/admin/SuperAdminPortal"));
const CustomerMenu      = lazy(() => import("./pages/customer/CustomerMenu"));
const DemoCustomerMenu  = lazy(() => import("./pages/customer/DemoCustomerMenu"));
const ScanTable         = lazy(() => import("./pages/customer/ScanTable"));

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg, #050505)" }}>
      <div className="w-8 h-8 rounded-full border-t-2 border-blue-500 animate-spin" />
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Landing & Onboarding */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/setup-wizard" element={<SetupWizard />} />

              {/* Public 1-Click Live Customer Demo (must appear before /:restaurant_slug) */}
              <Route path="/demo" element={<Navigate to="/demo/table/1" replace />} />
              <Route
                path="/demo/table/:table_number"
                element={
                  <CartProvider>
                    <DemoCustomerMenu />
                  </CartProvider>
                }
              />

              {/* Admin Routes */}
              <Route path="/login" element={<Login />} />
              <Route path="/admin" element={<ProtectedRoute />}>
                <Route element={<DashboardLayout />}>
                  <Route index element={<Navigate to="/admin/orders" replace />} />
                  <Route path="orders" element={<KanbanBoard />} />
                  <Route
                    path="analytics"
                    element={
                      <FeatureGuard>
                        <Analytics />
                      </FeatureGuard>
                    }
                  />
                  <Route path="subscription" element={<SubscriptionPlans />} />
                  <Route path="billing" element={<Navigate to="/admin/settings" replace />} />
                  <Route path="taxes" element={<Navigate to="/admin/settings" replace />} />
                  <Route path="menu" element={<MenuManager />} />
                  <Route path="settings" element={<Settings />} />
                </Route>
              </Route>

              {/* Super Admin Route */}
              <Route path="/super-admin-portal" element={<SuperAdminRoute />}>
                <Route index element={<SuperAdminPortal />} />
              </Route>

              {/* Customer QR Routes */}
              <Route path="/:restaurant_slug/scan/:table_number" element={<ScanTable />} />
              <Route
                path="/:restaurant_slug/table/:table_number"
                element={
                  <CartProvider>
                    <CustomerMenu />
                  </CartProvider>
                }
              />
              <Route
                path="/:restaurant_slug/menu"
                element={<Navigate to="/" replace />}
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
