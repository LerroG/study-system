import { useState } from "react";
import { Route, Routes } from "react-router";
import { subjects as initialSubjects } from "./data/mockData";
import AppLayout from "./layouts/AppLayout";
import Dashboard from "./pages/Dashboard";
import NotFoundPage from "./pages/NotFoundPage";
import SubjectDetailsPage from "./pages/SubjectDetailsPage";
import SubjectsPage from "./pages/SubjectsPage";
import "./App.css";

function App() {
  const [subjects, setSubjects] = useState(initialSubjects);

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard subjects={subjects} />} />
        <Route path="subjects" element={<SubjectsPage subjects={subjects} setSubjects={setSubjects} />} />
        <Route path="subjects/:subjectId" element={<SubjectDetailsPage subjects={subjects} />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
