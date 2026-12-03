import { lazy } from "react";
import { Route, Routes } from "react-router";
import AppLayout from "./layouts/AppLayout";
import CourseDetailsPage from "./pages/CourseDetailsPage";
import Dashboard from "./pages/Dashboard";
import ManualSessionPage from "./pages/ManualSessionPage";
import NotFoundPage from "./pages/NotFoundPage";
import SchedulePage from "./pages/SchedulePage";
import SettingsPage from "./pages/SettingsPage";
import StudyHistoryPage from "./pages/StudyHistoryPage";
import StudySessionPage from "./pages/StudySessionPage";
import SubjectDetailsPage from "./pages/SubjectDetailsPage";
import SubjectsPage from "./pages/SubjectsPage";
import "./App.css";
import "./planner.css";
import "./sessions.css";
import "./materials.css";

const CurriculumExportPage = lazy(() => import("./pages/CurriculumExportPage"));
const CurriculumImportPage = lazy(() => import("./pages/CurriculumImportPage"));
const KnowledgePage = lazy(() => import("./pages/KnowledgePage"));
const LessonDetailsPage = lazy(() => import("./pages/LessonDetailsPage"));

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="subjects" element={<SubjectsPage />} />
        <Route path="subjects/:subjectId" element={<SubjectDetailsPage />} />
        <Route path="subjects/:subjectId/courses/:courseId" element={<CourseDetailsPage />} />
        <Route path="subjects/:subjectId/courses/:courseId/lessons/:lessonId" element={<LessonDetailsPage />} />
        <Route path="knowledge" element={<KnowledgePage />} />
        <Route path="curriculum/import" element={<CurriculumImportPage />} />
        <Route path="curriculum/export" element={<CurriculumExportPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="schedule" element={<SchedulePage />} />
        <Route path="session" element={<StudySessionPage />} />
        <Route path="session/manual" element={<ManualSessionPage />} />
        <Route path="history" element={<StudyHistoryPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
