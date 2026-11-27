import { Outlet } from "react-router";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";

function AppLayout() {
  return (
    <div className="study-system">
      <Header />
      <Sidebar />
      <main className="study-system__content">
        <Outlet />
      </main>
    </div>
  );
}

export default AppLayout;
