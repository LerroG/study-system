import { Link } from "react-router";

function NotFoundPage() {
  return (
    <section className="page-panel page-flow" aria-labelledby="not-found-heading">
      <h1 id="not-found-heading">Страница не найдена</h1>
      <Link className="page-link" to="/">← На главную</Link>
    </section>
  );
}

export default NotFoundPage;
