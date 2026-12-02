import { useEffect, useRef } from "react";
import { ImageAsset } from "./components/ImageAsset.jsx";
import { smoothRange } from "./camera-path.js";

/** Real device silhouettes and existing product captures, available before hydration. */
export function Scene({ still }) {
  const host = useRef(null);
  useEffect(() => {
    const el = host.current;
    const journey = el.closest(".journey");
    const chapters = [...journey.querySelectorAll(".chapter")];
    const objects = [el, ...journey.querySelectorAll(".project-screen")];
    let frame = 0;
    function update() {
      frame = 0;
      // Batch layout reads before writes. No continuously running JavaScript loop.
      const hero = el.parentElement.getBoundingClientRect();
      const bounds = chapters.map((chapter) => chapter.getBoundingClientRect());
      const p = Math.max(0, Math.min(1, -hero.top / hero.height));
      el.style.setProperty("--flight", String(p));
      chapters.forEach((chapter, i) => {
        const reveal = smoothRange(innerHeight, innerHeight * 0.18, bounds[i].top);
        chapter.style.setProperty("--screen-reveal", String(reveal));
      });
    }
    function request() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(update);
    }
    function visibility() {
      journey.classList.toggle("is-page-visible", !document.hidden);
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
      else request();
    }
    if (still) {
      el.style.setProperty("--flight", "0");
      chapters.forEach(c => c.style.removeProperty("--screen-reveal"));
      return;
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({ target, isIntersecting }) => target.classList.toggle("is-in-view", isIntersecting));
    });
    objects.forEach(object => observer.observe(object));
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
      document.removeEventListener("visibilitychange", visibility);
      journey.classList.remove("is-page-visible");
      objects.forEach(object => object.classList.remove("is-in-view"));
    };
  }, [still]);
  return (
    <div ref={host} className="hero-objects" aria-hidden="true">
      <div className="laptop-flight">
        <div className="device-float laptop">
          <div className="laptop-lid">
            <div className="laptop-camera" />
            <ImageAsset src="/assets/media/agent.webp" alt="Agent dashboard on a laptop" loading="eager" fetchPriority="high" sizes="(max-width: 700px) 260px, 480px" />
          </div>
          <div className="laptop-base">
            <div className="laptop-keys">{Array.from({ length: 60 }, (_, i) => <i key={i} />)}</div>
            <div className="laptop-trackpad" />
          </div>
        </div>
      </div>
      <div className="phone-flight">
        <div className="device-float hero-phone">
          <div className="device-phone">
            <ImageAsset src="/assets/media/airchat-profile.jpg" alt="AirChat profile on a phone" loading="eager" sizes="150px" />
          </div>
        </div>
      </div>
    </div>
  );
}
