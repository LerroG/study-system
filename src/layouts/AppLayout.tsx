import { Suspense } from "react";
import { Outlet } from "react-router";
import EducationStorageGate from "../components/EducationStorageGate";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import ActiveSessionBanner from "../components/sessions/ActiveSessionBanner";

function AppLayout() {
  return (
    <div className="study-system">
      <Header />
      <Sidebar />
      <main className="study-system__content">
        <EducationStorageGate>
          <ActiveSessionBanner />
          <Suspense fallback={<p className="page-panel" role="status">Загрузка страницы…</p>}>
            <Outlet />
          </Suspense>
        </EducationStorageGate>
      </main>
    </div>
  );
}

export default AppLayout;
