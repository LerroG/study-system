import { Route, Routes } from "react-router";
import AppLayout from "./layouts/AppLayout";
import CourseDetailsPage from "./pages/CourseDetailsPage";
import Dashboard from "./pages/Dashboard";
import NotFoundPage from "./pages/NotFoundPage";
import SchedulePage from "./pages/SchedulePage";
import SettingsPage from "./pages/SettingsPage";
import SubjectDetailsPage from "./pages/SubjectDetailsPage";
import SubjectsPage from "./pages/SubjectsPage";
import "./App.css";
import "./planner.css";

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="subjects" element={<SubjectsPage />} />
        <Route path="subjects/:subjectId" element={<SubjectDetailsPage />} />
        <Route path="subjects/:subjectId/courses/:courseId" element={<CourseDetailsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="schedule" element={<SchedulePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
