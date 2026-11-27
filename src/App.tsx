import { Route, Routes } from "react-router";
import AppLayout from "./layouts/AppLayout";
import CourseDetailsPage from "./pages/CourseDetailsPage";
import Dashboard from "./pages/Dashboard";
import NotFoundPage from "./pages/NotFoundPage";
import SubjectDetailsPage from "./pages/SubjectDetailsPage";
import SubjectsPage from "./pages/SubjectsPage";
import "./App.css";

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="subjects" element={<SubjectsPage />} />
        <Route path="subjects/:subjectId" element={<SubjectDetailsPage />} />
        <Route path="subjects/:subjectId/courses/:courseId" element={<CourseDetailsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
