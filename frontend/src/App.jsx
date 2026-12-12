import { useEffect, useState, useCallback } from "react";
import { api } from "./api/client";
import Layout from "./components/Layout";
import OnboardingModal from "./components/OnboardingModal";
import Toast from "./components/Toast";
import DashboardPage from "./pages/DashboardPage";
import DailyEntryPage from "./pages/DailyEntryPage";
import HistoryPage from "./pages/HistoryPage";
import ProductsPage from "./pages/ProductsPage";
import SalarySettingsPage from "./pages/SalarySettingsPage";
import MonthlyStatsPage from "./pages/MonthlyStatsPage";
import YearlyStatsPage from "./pages/YearlyStatsPage";
import SettingsPage from "./pages/SettingsPage";

export default function App() {
  const [activePage, setActivePage] = useState("dashboard");
  const [workers, setWorkers] = useState([]);
  const [currentWorker, setCurrentWorker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadWorkers = useCallback(async (preferredId = null) => {
    try {
      const list = await api.getWorkers();
      setWorkers(list);
      const savedId = preferredId || Number(localStorage.getItem("soghicong_worker_id"));
      const selected = list.find((w) => w.id === savedId) || list[0] || null;
      setCurrentWorker(selected);
      if (selected) {
        localStorage.setItem("soghicong_worker_id", String(selected.id));
      }
    } catch (err) {
      notify(err.message || "Không thể kết nối máy chủ.", "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadWorkers();
  }, [loadWorkers]);

  function handleDataChanged() {
    setRefreshTrigger((v) => v + 1);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF7F0] p-6 text-lg font-bold text-[#166534]">
        Đang mở Sổ Ghi Công...
      </div>
    );
  }

  return (
    <>
      {currentWorker && !currentWorker.onboarding_completed && (
        <OnboardingModal
          worker={currentWorker}
          notify={notify}
          onComplete={(updated) => {
            setCurrentWorker(updated);
            loadWorkers(updated.id);
            handleDataChanged();
          }}
        />
      )}

      <Layout activePage={activePage} onNavigate={setActivePage} worker={currentWorker}>
        {activePage === "dashboard" && (
          <DashboardPage
            worker={currentWorker}
            onNavigate={setActivePage}
            notify={notify}
            refreshTrigger={refreshTrigger}
          />
        )}
        {activePage === "daily" && (
          <DailyEntryPage
            worker={currentWorker}
            onNavigate={setActivePage}
            notify={notify}
            onDataChanged={handleDataChanged}
          />
        )}
        {activePage === "history" && (
          <HistoryPage
            worker={currentWorker}
            notify={notify}
            refreshTrigger={refreshTrigger}
            onDataChanged={handleDataChanged}
          />
        )}
        {activePage === "products" && (
          <ProductsPage
            worker={currentWorker}
            notify={notify}
            onDataChanged={handleDataChanged}
          />
        )}
        {activePage === "salary" && (
          <SalarySettingsPage
            worker={currentWorker}
            notify={notify}
            onDataChanged={handleDataChanged}
          />
        )}
        {activePage === "monthly" && (
          <MonthlyStatsPage
            worker={currentWorker}
            notify={notify}
            refreshTrigger={refreshTrigger}
            onDataChanged={handleDataChanged}
          />
        )}
        {activePage === "yearly" && (
          <YearlyStatsPage
            worker={currentWorker}
            notify={notify}
            refreshTrigger={refreshTrigger}
          />
        )}
        {activePage === "settings" && (
          <SettingsPage
            worker={currentWorker}
            workers={workers}
            onSelectWorker={(w) => {
              setCurrentWorker(w);
              localStorage.setItem("soghicong_worker_id", String(w.id));
              loadWorkers(w.id);
              handleDataChanged();
            }}
            onWorkerUpdated={(updated) => {
              setCurrentWorker(updated);
              loadWorkers(updated.id);
            }}
            notify={notify}
            onDataChanged={handleDataChanged}
          />
        )}
      </Layout>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
