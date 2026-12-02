import { mainProjects } from "../projects.js";
import { Out } from "./Out.jsx";
import { MoveUpRight, ArrowDown } from "lucide-react";
export function ProjectJourney({ lang, ru }) {
  return (
    <>
      {mainProjects.map((p, i) => (
        <section
          className={`chapter chapter-${p.id}`}
          id={p.id}
          key={p.id}
          style={{ "--project": p.color }}
        >
          <div className="chapter-copy">
            <h2 id={p.id + "-title"} tabIndex="-1">
              {p.name}
            </h2>
            <h3>{p[lang][0]}</h3>
            <p>{p[lang][1]}</p>
            <p className="contribution">{p[lang][2]}</p>
            <div className="chapter-actions">
              <Out
                href={`/${ru ? "ru/" : ""}case-studies/${p.case}/`}
                newTab={false}
                className="button primary"
              >
                {ru ? "Разобрать кейс" : "Read the case"}
              </Out>
              <Out href={p.source}>{ru ? "Исходники" : "Source"}</Out>
              {p.id === "agent" && (
                <Out href="/assets/media/devices/agent-mac.webp">
                  {ru ? "Интерфейс на Mac" : "Interface on Mac"}
                </Out>
              )}
              {p.live && (
                <Out href={p.live}>
                  {ru ? "Открыть приложение" : "Open app"}
                </Out>
              )}
            </div>
            {p.id === "kom17" && (
              <p className="disclosure">
                {ru
                  ? "Скриншот реальной сборки мини-приложения. Пользователь, группы и суммы вымышлены."
                  : "Actual Mini App build. The user, groups and balances are fictional."}
              </p>
            )}
          </div>
          <a
            className="project-screen"
            href={"/assets/media/" + p.image}
            target="_blank"
            rel="noreferrer"
            aria-label={
              ru
                ? `Увеличить интерфейс ${p.name}`
                : `Enlarge ${p.name} screenshot`
            }
          >
            <div className="device-float">
              <img
                src={p.id === "airchat"
                  ? "/assets/media/devices/iphone-airchat-aligned.webp"
                  : `/assets/media/devices/iphone-${p.id}-detail.webp`}
                alt={ru ? `Интерфейс ${p.name} на iPhone 15 Pro` : `${p.name} interface on iPhone 15 Pro`}
                className="portrait"
                width="460"
                height="990"
                loading="lazy"
                decoding="async"
              />
            </div>
            <span>
              {ru ? "Открыть полный экран" : "View full screenshot"}
              <MoveUpRight size={16} />
            </span>
          </a>
          <a
            className="next-chapter"
            href={i < 2 ? "#" + mainProjects[i + 1].id : "#work"}
          >
            {i < 2
              ? mainProjects[i + 1].name
              : ru
                ? "Другие проекты"
                : "More work"}
            <ArrowDown size={17} />
          </a>
        </section>
      ))}
    </>
  );
}
