import { useLayoutEffect, useRef, type ReactNode } from "react";

const CARD_SELECTOR = "[data-slot='card'], article, [data-reveal-card]";

export function PageMotion({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shouldReveal = !reducedMotion;
    const observer = shouldReveal && "IntersectionObserver" in window
      ? new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.setAttribute("data-scroll-reveal", "visible");
            observer?.unobserve(entry.target);
          }
        }, { rootMargin: "0px 0px -36px 0px", threshold: 0.08 })
      : null;

    const isInView = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > 24 && rect.top < window.innerHeight - 24;
    };
    const revealVisible = () => {
      root.querySelectorAll("[data-scroll-reveal='waiting']").forEach((element) => {
        if (!isInView(element)) return;
        element.setAttribute("data-scroll-reveal", "visible");
        observer?.unobserve(element);
      });
    };
    let scheduledFrame = 0;
    const scheduleReveal = () => {
      if (scheduledFrame) return;
      scheduledFrame = window.requestAnimationFrame(() => {
        scheduledFrame = 0;
        revealVisible();
      });
    };

    const prepare = (element: Element) => {
      if (element.hasAttribute("data-scroll-reveal")) return;
      element.classList.add("scroll-reveal-card");
      if (shouldReveal) {
        element.setAttribute("data-scroll-reveal", "waiting");
        observer?.observe(element);
        if (isInView(element)) {
          element.setAttribute("data-scroll-reveal", "visible");
          observer?.unobserve(element);
        }
      } else {
        element.setAttribute("data-scroll-reveal", "visible");
      }
    };

    const scan = (node: ParentNode) => {
      if (node instanceof Element && node.matches(CARD_SELECTOR)) prepare(node);
      node.querySelectorAll(CARD_SELECTOR).forEach(prepare);
    };

    scan(root);
    const mutations = new MutationObserver((records) => {
      for (const record of records) record.addedNodes.forEach((node) => {
        if (node instanceof Element) scan(node);
      });
      scheduleReveal();
    });
    mutations.observe(root, { childList: true, subtree: true });
    window.addEventListener("scroll", scheduleReveal, { passive: true });
    window.addEventListener("resize", scheduleReveal);
    scheduleReveal();

    return () => {
      mutations.disconnect();
      observer?.disconnect();
      window.removeEventListener("scroll", scheduleReveal);
      window.removeEventListener("resize", scheduleReveal);
      if (scheduledFrame) window.cancelAnimationFrame(scheduledFrame);
    };
  }, []);

  return <div className="route-motion-root" ref={rootRef}>{children}</div>;
}
