import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { ANIMATIONS, emotionSchema, type Animation, type Emotion } from "@deep-notes/shared";
import { cn } from "@/lib/utils";

const emotionNames: Record<Emotion, string> = {
  idle: "tenang",
  senang: "senang",
  sedih: "sedih",
  marah: "marah",
  antusias: "antusias",
  semangat: "semangat",
};

const artworks: Record<Emotion, string> = {
  idle: "/assets/bubi-idle.svg",
  senang: "/assets/bubi-senang.svg",
  sedih: "/assets/bubi-sedih.svg",
  marah: "/assets/bubi-marah.svg",
  antusias: "/assets/bubi-antusias.svg",
  semangat: "/assets/bubi-semangat.svg",
};

const supportedMotions = new Set<Animation>(ANIMATIONS.filter((name) => name !== "idle"));

// three.js is only downloaded when a 3D Bubi is actually shown
const Bubi3D = lazy(() => import("./Bubi3D"));

function canRender3D() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  // automated browsers draw WebGL in software; they get the 2D mascot unless a run asks for 3D
  if (navigator.webdriver && window.localStorage.getItem("deep-notes:bubi3d") !== "on") return false;
  return "WebGLRenderingContext" in window;
}

type BubiPart = "head" | "arm-left" | "arm-right";

const armAnatomy: Record<Emotion, Record<Exclude<BubiPart, "head">, readonly string[]>> = {
  idle: {
    "arm-left": ["Vector 8"],
    "arm-right": ["Vector 5"],
  },
  senang: {
    "arm-left": ["Vector 29"],
    "arm-right": ["Vector 21"],
  },
  sedih: {
    "arm-left": ["Vector 29"],
    "arm-right": ["Vector 35"],
  },
  marah: {
    "arm-left": ["Vector 29"],
    "arm-right": ["Vector 43"],
  },
  antusias: {
    "arm-left": ["Vector 29"],
    "arm-right": ["Vector 21"],
  },
  semangat: {
    "arm-left": ["Vector 29"],
    "arm-right": ["Vector 49"],
  },
};

const mouthAnatomy: Record<Emotion, string> = {
  idle: "Vector 15",
  senang: "Vector 27",
  sedih: "Vector 27",
  marah: "Vector 27",
  antusias: "Vector 27",
  semangat: "Vector 27",
};

type PreparedArtwork = {
  width: string;
  height: string;
  viewBox: string;
  fill: string;
  overflow: string;
  innerMarkup: string;
};

const artworkCache = new Map<string, Promise<PreparedArtwork | null>>();

export function getBubiArtwork(emotion: unknown) {
  const parsed = emotionSchema.safeParse(emotion);
  return parsed.success ? parsed.data : "idle";
}

export function getBubiMotion(animation?: Animation, availableAnimations?: readonly Animation[]) {
  if (!animation || !supportedMotions.has(animation) || (availableAnimations && !availableAnimations.includes(animation))) return "idle";
  return animation;
}

export function getBubiPlaybackKey(animationKey: string | number | undefined, emotion: Emotion, motion: string) {
  return `${animationKey ?? "default"}:${emotion}:${motion}`;
}

export function prepareBubiArtwork(svg: string, emotion: Emotion): PreparedArtwork | null {
  const root = svg.match(/^\s*<svg\b([^>]*)>/i);
  const closingTag = svg.lastIndexOf("</svg>");
  const openingTag = root?.[0];
  const rootAttributes = root?.[1];
  if (!openingTag || !rootAttributes || closingTag <= openingTag.length) return null;

  const attribute = (name: string) => rootAttributes.match(new RegExp(`\\b${name}="([^"]+)"`, "i"))?.[1];
  const viewBox = attribute("viewBox");
  const width = attribute("width");
  const height = attribute("height");
  const fill = attribute("fill");
  const overflow = attribute("overflow");
  if (!viewBox || !width || !height || !fill || !overflow) return null;

  let innerMarkup = svg.slice(openingTag.length, closingTag);
  const bubiGroup = innerMarkup.match(/(<g\b[^>]*\bid="Bubi[^"]*"[^>]*)(>)/i);
  if (!bubiGroup) return null;
  innerMarkup = innerMarkup.replace(bubiGroup[0], `${bubiGroup[1]} class="bubi-part bubi-part--head"${bubiGroup[2]}`);

  const mouthId = mouthAnatomy[emotion].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const mouth = new RegExp(`(<path\\b[^>]*\\bid="${mouthId}"[^>]*)(>)`, "i");
  if (!mouth.test(innerMarkup)) return null;
  innerMarkup = innerMarkup.replace(mouth, '$1 class="bubi-part bubi-part--mouth"$2');

  for (const [part, ids] of Object.entries(armAnatomy[emotion]) as [Exclude<BubiPart, "head">, readonly string[]][]) {
    for (const id of ids) {
      const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const element = new RegExp(`(<(?:g|path)\\b[^>]*\\bid="${escapedId}"[^>]*)(>)`, "i");
      let found = false;
      innerMarkup = innerMarkup.replace(element, (_match, start: string, end: string) => {
        found = true;
        return `${start} class="bubi-part bubi-part--${part}"${end}`;
      });
      if (!found) return null;
    }
  }

  return { width, height, viewBox, fill, overflow, innerMarkup };
}

export function namespaceBubiArtwork(artwork: PreparedArtwork, prefix: string): PreparedArtwork {
  const ids = new Map<string, string>();
  let innerMarkup = artwork.innerMarkup.replace(/\bid="([^"]+)"/g, (_match, id: string) => {
    const namespacedId = `${prefix}-${id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    ids.set(id, namespacedId);
    return `id="${namespacedId}"`;
  });

  for (const [id, namespacedId] of ids) {
    innerMarkup = innerMarkup
      .replaceAll(`href="#${id}"`, `href="#${namespacedId}"`)
      .replaceAll(`url(#${id})`, `url(#${namespacedId})`)
      .replaceAll(`url("#${id}")`, `url("#${namespacedId}")`)
      .replaceAll(`url('#${id}')`, `url('#${namespacedId}')`);
  }

  return { ...artwork, innerMarkup };
}

function loadArtwork(emotion: Emotion): Promise<PreparedArtwork | null> {
  const cached = artworkCache.get(emotion);
  if (cached) return cached;

  const request = fetch(artworks[emotion], { cache: "force-cache" })
    .then((response) => (response.ok ? response.text() : null))
    .then((svg) => (svg ? prepareBubiArtwork(svg, emotion) : null))
    .catch(() => null);
  artworkCache.set(emotion, request);
  return request;
}

type BubiMascotProps = {
  emotion?: Emotion;
  animation?: Animation;
  availableAnimations?: readonly Animation[];
  animationKey?: string | number;
  className?: string;
  label?: string;
  decorative?: boolean;
  speaking?: boolean;
  entering?: boolean;
  three?: boolean;
};

export function BubiMascot({ emotion = "idle", animation, availableAnimations, animationKey, className, label, decorative = false, speaking = false, entering = false, three }: BubiMascotProps) {
  const currentEmotion = getBubiArtwork(emotion);
  const motion = getBubiMotion(animation, availableAnimations);
  const instancePrefix = `bubi-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const mascotRef = useRef<HTMLSpanElement>(null);
  const [inViewport, setInViewport] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(false);
  const [loaded, setLoaded] = useState<{ requestedEmotion: Emotion; artworkEmotion: Emotion; artwork: PreparedArtwork } | null>(null);
  const activeLoad = loaded?.requestedEmotion === currentEmotion ? loaded : null;
  const activeArtwork = useMemo(
    () => activeLoad ? namespaceBubiArtwork(activeLoad.artwork, instancePrefix) : null,
    [activeLoad, instancePrefix],
  );

  useEffect(() => {
    let active = true;
    void loadArtwork(currentEmotion).then((artwork) => {
      if (active && artwork) {
        setLoaded({ requestedEmotion: currentEmotion, artworkEmotion: currentEmotion, artwork });
        return;
      }
      if (active && currentEmotion !== "idle") {
        void loadArtwork("idle").then((fallback) => {
          if (active && fallback) setLoaded({ requestedEmotion: currentEmotion, artworkEmotion: "idle", artwork: fallback });
        });
      }
    });
    return () => {
      active = false;
    };
  }, [currentEmotion]);

  useEffect(() => {
    const mascot = mascotRef.current;
    if (!mascot) return;
    if (!("IntersectionObserver" in window)) setInViewport(true);
    else {
      const observer = new IntersectionObserver(([entry]) => setInViewport(entry?.isIntersecting ?? false), { rootMargin: "80px" });
      observer.observe(mascot);
      return () => observer.disconnect();
    }
  }, []);

  useEffect(() => {
    const updateVisibility = () => setDocumentVisible(document.visibilityState === "visible");
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  const [failed3D, setFailed3D] = useState(false);
  // large mascots are 3D unless told otherwise; avatars and inline spinners stay light
  const large = /(^|\s)h-(20|24|28|32|36|40|44|48|64)(\s|$)/.test(className ?? "");
  const use3D = (three ?? large) && !failed3D && canRender3D();
  const artworkName = activeLoad?.artworkEmotion ?? currentEmotion;
  const accessibleName = label ?? `Bubi ${emotionNames[artworkName]}`;
  return (
    <span className="bubi-mascot-motion" data-bubi-paused={!inViewport || !documentVisible || undefined} data-emotion={currentEmotion} data-expression={artworkName} data-speaking={speaking || undefined} ref={mascotRef}>
      <span className="bubi-mascot-motion__entrance" data-entering={entering || undefined}>
        <span className="bubi-mascot-motion__pose" data-motion={motion} data-motion-fallback={activeArtwork || use3D ? undefined : "still"} data-3d={use3D || undefined} key={use3D ? "three" : getBubiPlaybackKey(animationKey, currentEmotion, motion)}>
          {use3D ? (
            <span aria-hidden={decorative || undefined} aria-label={decorative ? undefined : accessibleName} className={cn("bubi-mascot-art bubi-mascot-art--3d h-14", className)} data-bubi-artwork={artworkName} data-renderer="three" role={decorative ? undefined : "img"}>
              <Suspense fallback={<img alt="" className="size-full object-contain" src={artworks[currentEmotion]} />}>
                <Bubi3D emotion={currentEmotion} motion={motion} onFail={() => setFailed3D(true)} playKey={animationKey} speaking={speaking} />
              </Suspense>
            </span>
          ) : activeArtwork ? (
            <svg
              aria-hidden={decorative || undefined}
              aria-label={decorative ? undefined : accessibleName}
              className={cn("bubi-mascot-art h-14 w-auto", className)}
              data-bubi-artwork={artworkName}
              data-renderer="inline-svg"
              fill={activeArtwork.fill}
              focusable="false"
              height={activeArtwork.height}
              overflow={activeArtwork.overflow}
              preserveAspectRatio="none"
              role={decorative ? undefined : "img"}
              viewBox={activeArtwork.viewBox}
              width={activeArtwork.width}
              xmlns="http://www.w3.org/2000/svg"
              xmlnsXlink="http://www.w3.org/1999/xlink"
              dangerouslySetInnerHTML={{ __html: activeArtwork.innerMarkup }}
            />
          ) : (
            <img
              alt={decorative ? "" : accessibleName}
              aria-hidden={decorative || undefined}
              className={cn("bubi-mascot-art h-14 w-auto", className)}
              data-bubi-artwork={currentEmotion}
              data-fallback-label="Bubi tenang"
              data-fallback-src={artworks.idle}
              data-renderer="image-fallback"
              onError={(event) => {
                const image = event.currentTarget;
                if (image.dataset.fallback === "true" || image.getAttribute("src") === artworks.idle) return;
                image.dataset.fallback = "true";
                image.alt = image.dataset.fallbackLabel ?? "";
                image.src = artworks.idle;
              }}
              src={artworks[currentEmotion]}
            />
          )}
        </span>
      </span>
    </span>
  );
}
