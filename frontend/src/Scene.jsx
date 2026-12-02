import { useEffect, useRef } from "react";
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
        <img
          className="device-float"
          src="/assets/media/devices/macbook-agent-detail.webp"
          srcSet="/assets/media/devices/macbook-agent-detail-480.webp 480w, /assets/media/devices/macbook-agent-detail.webp 960w"
          sizes="(max-width: 700px) 65vw, 35vw"
          width="960"
          height="920"
          alt="MacBook Pro"
          loading="eager"
          fetchPriority="high"
          decoding="async"
        />
      </div>
      <div className="phone-flight">
        <img
          className="device-float hero-phone portrait"
          src="/assets/media/devices/iphone-airchat-aligned-240.webp"
          width="240"
          height="516"
          alt="iPhone 15 Pro"
          loading="eager"
          decoding="async"
        />
      </div>
    </div>
  );
}
