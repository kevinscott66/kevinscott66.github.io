import { ContactAddress } from "./components/ContactAddress.jsx";
import { Scene } from "./Scene.jsx";
import { About } from "./components/About.jsx";
import { Evidence } from "./components/Evidence.jsx";
import { ProjectGallery } from "./components/ProjectGallery.jsx";
import { ProjectJourney } from "./components/ProjectJourney.jsx";
import { Out } from "./components/Out.jsx";
import { useState, useEffect } from "react";
import { ArrowUpRight, ArrowRight, Menu, X, ArrowDown } from "lucide-react";
import { mainProjects } from "./projects.js";
export function App({ initialLang = "en" }) {
  const [lang] = useState(initialLang),
    [menu, setMenu] = useState(false),
    [filter, setFilter] = useState("all"),
    [simple, setSimple] = useState(false);
  const ru = lang === "ru";
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = ru
      ? "DOBROPALM — COREVERSE · Александр Павлович"
      : "DOBROPALM — COREVERSE · Alexander Pavlovich";
  }, [lang, ru]);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setSimple(mq.matches);
    change();
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, []);
  function skip() {
    setSimple(true);
    setMenu(false);
    setTimeout(() => {
      document.getElementById("agent")?.scrollIntoView({ behavior: "instant" });
      document.getElementById("agent-title")?.focus({ preventScroll: true });
    }, 0);
  }
  const nav = () => (
    <>
      <a href="#agent" onClick={() => setMenu(false)}>
        {ru ? "Проекты" : "Projects"}
      </a>
      <a href="#about" onClick={() => setMenu(false)}>
        {ru ? "Обо мне" : "About"}
      </a>
      <a href="#contact" onClick={() => setMenu(false)}>
        {ru ? "Контакт" : "Contact"}
      </a>
    </>
  );
  return (
    <>
      <a className="skip-link" href="#main">
        {ru ? "К содержимому" : "Skip to content"}
      </a>
      <header className="header">
        <a href="#top" className="brand">
          dobropalm
        </a>
        <span className="universe">COREVERSE</span>
        <nav
          className="desktop-nav"
          aria-label={ru ? "Основная навигация" : "Main navigation"}
        >
          {nav()}
        </nav>
        <a
          className="lang language"
          href={ru ? "/" : "/ru/"}
          hrefLang={ru ? "en" : "ru"}
          lang={ru ? "en" : "ru"}
          aria-label={ru ? "Switch to English" : "Переключить на русский"}
        >
          <span className={ru ? "selected" : ""}>RU</span>
          <span>·</span>
          <span className={!ru ? "selected" : ""}>EN</span>
        </a>
        <button
          className="menu-button"
          onClick={() => setMenu(!menu)}
          aria-label={ru ? "Меню" : "Menu"}
          aria-expanded={menu}
        >
          {menu ? <X /> : <Menu />}
        </button>
        {menu && <nav className="mobile-menu">{nav()}</nav>}
      </header>
      <main id="main">
        <div className={`journey ${simple ? "simple" : ""}`}>
          <section className="hero" id="top">
            <Scene still={simple} />
            <div className="hero-copy">
              <h1>
                {ru ? (
                  <>
                    Из идеи —<br />в работающий
                    <br />
                    <em>продукт.</em>
                  </>
                ) : (
                  <>
                    From idea
                    <br />
                    to a working
                    <br />
                    <em>product.</em>
                  </>
                )}
              </h1>
              <p>
                {ru
                  ? "Александр Павлович. Продуктовая логика, сценарии и проверка. Разработка с ИИ."
                  : "Alexander Pavlovich. Product logic, workflows and validation. AI-assisted development."}
              </p>
              <div className="hero-actions">
                <a className="button primary" href="#agent">
                  {ru ? "Смотреть проекты" : "Explore projects"}
                  <ArrowRight size={21} />
                </a>
                <a className="button secondary" href="#contact">
                  {ru ? "Связаться" : "Get in touch"}
                </a>
              </div>
              <button className="skip-experience" onClick={skip}>
                {ru ? "К проектам без анимации" : "Skip animation"}
              </button>
            </div>
            <nav
              className="world-nav"
              aria-label={ru ? "Главы проектов" : "Project chapters"}
            >
              {mainProjects.map((p) => (
                <a
                  href={"#" + p.id}
                  key={p.id}
                  style={{ "--project": p.color }}
                >
                  <span className="slash">//</span>
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p[lang][0]}</small>
                  </span>
                  <ArrowDown size={18} />
                </a>
              ))}
            </nav>
          </section>
          <ProjectJourney lang={lang} ru={ru} />
        </div>
        <aside className="winter-pick" aria-label={ru ? "Снеграмма" : "Snegramma"}>
          <a href="/invitik/newyear/" hrefLang="ru">
            <img src="/invitik/newyear/icon.png?v=1" width="104" height="104" loading="lazy" alt={ru ? "Звезда в конверте" : "Star in an envelope"} />
            <span>
              <strong>{ru ? "Новогодняя открытка из вашей фотографии" : "Turn a photo into a New Year card"}</strong>
              <small>{ru ? "Снеграмма собирает портрет из звёзд. Напишите письмо и отправьте его в Telegram." : "Send a letter in Telegram and reveal a portrait made of stars. Editor in Russian."}</small>
            </span>
            <b>{ru ? "Создать открытку" : "Create a card"} <ArrowUpRight size={18}/></b>
          </a>
        </aside>
        <ProjectGallery
          lang={lang}
          ru={ru}
          filter={filter}
          setFilter={setFilter}
        />
        <Evidence lang={lang} ru={ru} />
        <About lang={lang} ru={ru} />
        <section className="section approach" id="services">
          <h2>
            {ru ? "От задачи до проверки." : "From brief to verification."}
          </h2>
          <p>
            {ru
              ? "Задача → требования → интерфейс → реализация с ИИ → проверка сценария."
              : "Problem → requirements → interface → AI-assisted implementation → scenario checks."}
          </p>
          <div id="collaboration">
            <h3>{ru ? "Форматы сотрудничества" : "Ways to collaborate"}</h3>
            <p>
              {ru
                ? "Задачи для начинающего разработчика с технической проверкой, небольшие проекты и партнёрство. Объём и критерии приёмки согласуем до старта."
                : "Junior tasks with technical review, small projects and partnerships. Scope and acceptance criteria are agreed before work begins."}
            </p>
          </div>
        </section>
        <section className="contact section" id="contact">
          <h2>
            {ru ? (
              <>
                Что создадим
                <br />
                <em>дальше?</em>
              </>
            ) : (
              <>
                What shall we
                <br />
                <em>build next?</em>
              </>
            )}
          </h2>
          <div>
            <p>
              {ru
                ? "Расскажите о задаче, идее или проекте."
                : "Tell me about a problem, idea or project."}
            </p>
            <Out href="https://t.me/dobropalm" className="contact-link">
              Telegram
            </Out>
            <ContactAddress />
          </div>
        </section>
      </main>
      <footer>
        <a className="brand" href="#top">
          dobropalm
        </a>
        <span>COREVERSE · 2026</span>
        <a className="device-credits" href="/assets/media/devices/credits.html">
          {ru ? "Фото устройств" : "Device photos"}
        </a>
        <Out href={ru ? "https://github.com/kevinscott66/kevinscott66/blob/main/README.ru.md" : "https://github.com/kevinscott66"}>GitHub</Out>
        <button className="mode" onClick={() => setSimple(!simple)}>
          {simple
            ? ru
              ? "Включить анимацию"
              : "Enable animation"
            : ru
              ? "Остановить анимацию"
              : "Pause animation"}
        </button>
      </footer>
    </>
  );
}
