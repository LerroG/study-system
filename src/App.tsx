import Dashboard from "./pages/Dashboard";
import "./App.css";

function App() {
  return (
    <main className="study-system">
      <header className="study-system__header">
        <span className="study-system__icon" aria-hidden="true" />
        <h1>Study System</h1>
      </header>
      <Dashboard />
    </main>
  );
}

export default App;
