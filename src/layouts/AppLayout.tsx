import { Outlet } from "react-router";
import EducationStorageGate from "../components/EducationStorageGate";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";

function AppLayout() {
  return (
    <div className="study-system">
      <Header />
      <Sidebar />
      <main className="study-system__content">
        <EducationStorageGate>
          <Outlet />
        </EducationStorageGate>
      </main>
    </div>
  );
}

export default AppLayout;
