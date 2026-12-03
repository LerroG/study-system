import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router";
import StorageGate from "../components/StorageGate";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import ActiveSessionBanner from "../components/sessions/ActiveSessionBanner";
import RouteBoundary from "../components/RouteBoundary";

export default function AppLayout() {
  const [compact, setCompact] = useState(false);
  const { pathname } = useLocation();
  const navigation = useNavigationType();

  useEffect(() => {
    if (navigation === "POP") return;
    window.scrollTo(0, 0);
    document.getElementById("main-content")?.focus({ preventScroll: true });
  }, [pathname, navigation]);

  return (
    <div className="study-system" data-compact={compact}>
      <a className="skip-link" href="#main-content">Перейти к содержимому</a>
      <Sidebar compact={compact} onToggle={() => setCompact((value) => !value)} />
      <Header />
      <main className="study-system__content" id="main-content" tabIndex={-1}>
        <StorageGate>
          {pathname !== "/" && <ActiveSessionBanner />}
          <RouteBoundary key={pathname}>
            <div className="route-content"><Outlet /></div>
          </RouteBoundary>
        </StorageGate>
      </main>
    </div>
  );
}
