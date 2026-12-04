import { useCallback, useEffect, useState } from "react";
import {
  clearAuthSession,
  getAuthToken,
  getCurrentUser,
  getDashboardSummary,
  getHealth,
  getStoredUser,
  logoutUser,
  setAuthSession,
} from "./lib/api.js";
import { AppShell } from "./components/layout/AppShell.jsx";
import { AlertsPage } from "./pages/AlertsPage.jsx";
import { DispensePage } from "./pages/DispensePage.jsx";
import { EditPrescriptionPage } from "./pages/EditPrescriptionPage.jsx";
import { HistoryPage } from "./pages/HistoryPage.jsx";
import { InventoryPage } from "./pages/InventoryPage.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { NewPrescriptionPage } from "./pages/NewPrescriptionPage.jsx";
import { OverviewPage } from "./pages/OverviewPage.jsx";
import { PatientDashboardPage } from "./pages/PatientDashboardPage.jsx";
import { PatientHistoryPage } from "./pages/PatientHistoryPage.jsx";
import { PatientListPage } from "./pages/PatientListPage.jsx";
import { UsersPage } from "./pages/UsersPage.jsx";

export function App() {
  const [user, setUser] = useState(() => getStoredUser());
  const [authChecked, setAuthChecked] = useState(() => !getAuthToken());
  const [activeTab, setActiveTab] = useState(() =>
    getStoredUser()?.role === "patient" ? "patient-dashboard" : "overview",
  );
  const [selectedRxId, setSelectedRxId] = useState(null);
  const [alertCount, setAlertCount] = useState(0);
  const [dbInfo, setDbInfo] = useState(null);

  const refreshMeta = useCallback(async (currentUser = user) => {
    try {
      const health = await getHealth().catch(() => null);
      if (health) setDbInfo(health);
      if (currentUser?.role === "admin") {
        const summary = await getDashboardSummary().catch(() => null);
        if (summary?.data?.alerts) {
          setAlertCount(summary.data.alerts.total ?? 0);
        }
      }
    } catch {
      // ignore initial metadata errors
    }
  }, [user]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      refreshMeta(null);
      return;
    }
    getCurrentUser()
      .then((res) => {
        const verifiedUser = res.data;
        setAuthSession(token, verifiedUser);
        setUser(verifiedUser);
        setActiveTab((prev) => {
          if (verifiedUser.role === "patient" && !prev.startsWith("patient-")) {
            return "patient-dashboard";
          }
          if (verifiedUser.role === "admin" && prev.startsWith("patient-")) {
            return "overview";
          }
          return prev;
        });
        refreshMeta(verifiedUser);
      })
      .catch(() => {
        clearAuthSession();
        setUser(null);
        refreshMeta(null);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setAlertCount(0);
    };
    window.addEventListener("clinic-auth-expired", onExpired);
    return () => window.removeEventListener("clinic-auth-expired", onExpired);
  }, []);

  const handleLoginSuccess = (token, loggedInUser) => {
    setAuthSession(token, loggedInUser);
    setUser(loggedInUser);
    setSelectedRxId(null);
    setActiveTab(
      loggedInUser.role === "patient" ? "patient-dashboard" : "overview",
    );
    refreshMeta(loggedInUser);
  };

  const handleLogout = async () => {
    await logoutUser();
    clearAuthSession();
    setUser(null);
    setAlertCount(0);
    setSelectedRxId(null);
  };

  const handleUserUpdated = (updatedUser) => {
    const token = getAuthToken();
    if (token && updatedUser) {
      setAuthSession(token, updatedUser);
    }
    setUser(updatedUser);
  };

  const openPrescriptionIn = (tab, rxId) => {
    setSelectedRxId(rxId);
    setActiveTab(tab);
  };

  const handleSelectTab = (tab) => {
    if (tab !== "edit" && tab !== "dispense") {
      setSelectedRxId(null);
    }
    setActiveTab(tab);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-sm text-muted-foreground">
        Loading session…
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} dbInfo={dbInfo} />;
  }

  const isPatient = user.role === "patient";

  return (
    <AppShell
      user={user}
      onLogout={handleLogout}
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      alertCount={alertCount}
      dbInfo={dbInfo}
    >
      {isPatient ? (
        <>
          {activeTab === "patient-dashboard" && (
            <PatientDashboardPage
              user={user}
              onNavigate={handleSelectTab}
              onUserUpdated={handleUserUpdated}
            />
          )}
          {activeTab === "patient-history" && (
            <PatientHistoryPage user={user} />
          )}
        </>
      ) : (
        <>
          {activeTab === "overview" && (
            <OverviewPage
              onNavigate={handleSelectTab}
              onOpenPrescription={openPrescriptionIn}
              onSummaryLoad={(data) => {
                if (data?.alerts) setAlertCount(data.alerts.total ?? 0);
              }}
            />
          )}
          {activeTab === "new" && (
            <NewPrescriptionPage
              onOpenDispense={(rxId) => openPrescriptionIn("dispense", rxId)}
            />
          )}
          {activeTab === "edit" && (
            <EditPrescriptionPage
              initialPrescriptionId={selectedRxId}
              onOpenDispense={(rxId) => openPrescriptionIn("dispense", rxId)}
            />
          )}
          {activeTab === "dispense" && (
            <DispensePage initialPrescriptionId={selectedRxId} />
          )}
          {activeTab === "inventory" && (
            <InventoryPage onInventoryChanged={() => refreshMeta(user)} />
          )}
          {activeTab === "history" && <HistoryPage />}
          {activeTab === "patients" && <PatientListPage />}
          {activeTab === "alerts" && (
            <AlertsPage onAlertsChanged={() => refreshMeta(user)} />
          )}
          {activeTab === "users" && <UsersPage currentUser={user} />}
        </>
      )}
    </AppShell>
  );
}
export default App;
