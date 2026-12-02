import { useCallback, useEffect, useState } from "react";
import { getDashboardSummary, getHealth } from "./lib/api.js";
import { AppShell } from "./components/layout/AppShell.jsx";
import { AlertsPage } from "./pages/AlertsPage.jsx";
import { DispensePage } from "./pages/DispensePage.jsx";
import { EditPrescriptionPage } from "./pages/EditPrescriptionPage.jsx";
import { HistoryPage } from "./pages/HistoryPage.jsx";
import { InventoryPage } from "./pages/InventoryPage.jsx";
import { NewPrescriptionPage } from "./pages/NewPrescriptionPage.jsx";
import { OverviewPage } from "./pages/OverviewPage.jsx";

export function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [selectedRxId, setSelectedRxId] = useState(null);
  const [alertCount, setAlertCount] = useState(0);
  const [dbInfo, setDbInfo] = useState(null);

  const refreshMeta = useCallback(async () => {
    try {
      const [health, summary] = await Promise.all([
        getHealth().catch(() => null),
        getDashboardSummary().catch(() => null),
      ]);
      if (health) setDbInfo(health);
      if (summary?.data?.alerts) {
        setAlertCount(summary.data.alerts.total ?? 0);
      }
    } catch {
      // ignore initial metadata errors
    }
  }, []);

  useEffect(() => {
    refreshMeta();
  }, [refreshMeta]);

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

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      alertCount={alertCount}
      dbInfo={dbInfo}
    >
      {activeTab === "overview" && (
        <OverviewPage
          onNavigate={handleSelectTab}
          onOpenPrescription={openPrescriptionIn}
          onSummaryLoad={(data) => {
            if (data?.alerts) setAlertCount(data.alerts.total ?? 0);
            if (data?.db) setDbInfo(data.db);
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
        <InventoryPage onInventoryChanged={refreshMeta} />
      )}
      {activeTab === "history" && <HistoryPage />}
      {activeTab === "alerts" && <AlertsPage onAlertsChanged={refreshMeta} />}
    </AppShell>
  );
}
export default App;
