import { Out } from "./Out.jsx";
import { other } from "../projects.js";
import { ImageAsset } from "./ImageAsset.jsx";
import { ArrowUpRight } from "lucide-react";
export function ProjectGallery({ lang, ru, filter, setFilter }) {
  return (
    <>
      <section id="work" className="work section">
        <div className="section-heading">
          <h2>{ru ? "Другие проекты." : "More projects."}</h2>
          <div
            className="filters"
            role="group"
            aria-label={ru ? "Фильтр работ" : "Filter work"}
          >
            {[
              ["all", ru ? "Все" : "All"],
              ["own", ru ? "Свои продукты" : "Own products"],
              ["test", ru ? "Тестовые" : "Assignments"],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className="result-count" role="status">
          {ru ? "Показано" : "Showing"}{" "}
          {other.filter((p) => filter === "all" || p.type === filter).length} /
          {other.length}
        </p>
        <div className="other-grid">
          {other
            .filter((p) => filter === "all" || p.type === filter)
            .map((p) => {
              const name = ru ? p.name : p.nameEn || p.name;
              return (
                <article className="other-card" key={p.id}>
                  <a
                    id={p.id}
                    className="other-project"
                    href={p.link}
                    target={p.link.startsWith("/") ? undefined : "_blank"}
                    rel="noreferrer"
                  >
                    <div className="other-image">
                      <ImageAsset
                        src={"/assets/media/" + p.image}
                        sizes="(max-width: 390px) 88vw, (max-width: 1100px) 41vw, 28vw"
                        alt={name}
                        loading="lazy"
                      />
                    </div>
                    <div>
                      <h3>{name}</h3>
                      <ArrowUpRight size={24} />
                    </div>
                    <p>{p[lang]}</p>
                  </a>
                  {p.source && (
                    <Out href={p.source} className="other-source">
                      {ru ? "Исходники на GitHub" : "Source on GitHub"}
                    </Out>
                  )}
                </article>
              );
            })}
        </div>
      </section>
    </>
  );
}
