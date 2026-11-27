import { useState } from "react";
import { Route, Routes } from "react-router";
import { courses, lessons, modules, subjects } from "./data/mockData";
import AppLayout from "./layouts/AppLayout";
import CourseDetailsPage from "./pages/CourseDetailsPage";
import Dashboard from "./pages/Dashboard";
import NotFoundPage from "./pages/NotFoundPage";
import SubjectDetailsPage from "./pages/SubjectDetailsPage";
import SubjectsPage from "./pages/SubjectsPage";
import type { EducationData } from "./types";
import "./App.css";

function App() {
  const [data, setData] = useState<EducationData>({ subjects, courses, modules, lessons });

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard data={data} />} />
        <Route path="subjects" element={<SubjectsPage data={data} setData={setData} />} />
        <Route path="subjects/:subjectId" element={<SubjectDetailsPage data={data} setData={setData} />} />
        <Route path="subjects/:subjectId/courses/:courseId" element={<CourseDetailsPage data={data} setData={setData} />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
