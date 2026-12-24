// A result builds up once: the points grow from 0, and the number, the bars and the towers follow them.
import { useLayoutEffect, useRef } from "react";
import { animate } from "./gl/boxes.js";

export const GROW_MS = 1300;
// slows down only a little at the end, so the last factors do not crawl
export const gentle = (p) => 1 - (1 - p) ** 1.6;

const seen = new Set();
// true if this result has already built up: whoever comes back to it sees it finished
export const wasSeen = (key) => seen.has(key);
export const markSeen = (key) => { seen.add(key); };

// For the element of a result. While it grows, the element has the class "growing" and --grown (0 to `points`),
// which the styles use. An element inside with data-to counts up to that number: the page always holds the real
// number (screen readers, tests), the counting one is only drawn over it.
// Not through React: this runs on every picture. key: null while there is no result.
export function useGrow(key, points) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!key || !box || wasSeen(key)) return undefined;
    const numbers = [...box.querySelectorAll("[data-to]")];
    const finish = () => {
      box.classList.remove("growing");
      box.style.removeProperty("--grown");
    };
    box.classList.add("growing");
    const stop = animate(GROW_MS, (p) => {
      const grown = points * p;
      box.style.setProperty("--grown", grown.toFixed(2));
      numbers.forEach((n) => { n.dataset.shown = Math.round(Math.min(grown, n.dataset.to)); });
      if (p === 1) {
        markSeen(key);
        finish();
      }
    }, gentle);
    return () => {
      stop();
      finish();
    };
  }, [key]);
  return ref;
}
