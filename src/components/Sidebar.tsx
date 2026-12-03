import { ChartNoAxesCombined, GraduationCap, Layers3, PanelLeftClose, PanelLeftOpen, Settings2, Sunrise } from "lucide-react";
import { Link, NavLink } from "react-router";

const sections = [
  { to: "/", label: "Сегодня", Icon: Sunrise },
  { to: "/subjects", label: "Направления", Icon: Layers3 },
  { to: "/statistics", label: "Статистика", Icon: ChartNoAxesCombined },
  { to: "/settings", label: "Настройки", Icon: Settings2 },
];

export default function Sidebar({ compact, onToggle }: { compact: boolean; onToggle: () => void }) {
  const ToggleIcon = compact ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = compact ? "Развернуть боковую панель" : "Свернуть боковую панель";
  return (
    <aside className="workspace-sidebar">
      <Link to="/" className="workspace-brand" aria-label="Study System — сегодня" title="Study System">
        <span className="workspace-brand__mark"><GraduationCap aria-hidden="true" /></span>
        <span className="workspace-brand__name">Study System</span>
      </Link>
      <nav className="sidebar" aria-label="Основная навигация">
        {sections.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end aria-label={label} title={label}>
            <Icon aria-hidden="true" />
            <span className="sidebar__label">{label}</span>
          </NavLink>
        ))}
      </nav>
      <button className="workspace-sidebar__toggle subject-button" type="button" aria-label={toggleLabel}
        aria-expanded={!compact} title={toggleLabel} onClick={onToggle}>
        <ToggleIcon aria-hidden="true" />
      </button>
    </aside>
  );
}
