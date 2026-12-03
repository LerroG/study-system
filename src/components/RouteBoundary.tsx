import { Component } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router";

export default class RouteBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="page-panel page-flow" role="alert">
        <h1>Не удалось открыть страницу</h1>
        <p>Перезагрузите приложение или вернитесь на главный экран.</p>
        <div className="subject-form__actions">
          <button className="subject-button" type="button" onClick={() => window.location.reload()}>Перезагрузить</button>
          <Link className="page-link" to="/">Сегодня</Link>
        </div>
      </section>
    );
  }
}
