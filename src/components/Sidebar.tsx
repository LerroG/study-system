import { NavLink } from "react-router";

function Sidebar() {
  return (
    <nav className="sidebar" aria-label="Основная навигация">
      <NavLink to="/" end>Главная</NavLink>
      <NavLink to="/subjects">Направления</NavLink>
      <NavLink to="/knowledge">База знаний</NavLink>
      <NavLink to="/schedule">Расписание</NavLink>
      <NavLink to="/history">История обучения</NavLink>
      <NavLink to="/settings">Настройки</NavLink>
    </nav>
  );
}

export default Sidebar;
