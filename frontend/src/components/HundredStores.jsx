import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { animate, calm } from "../gl/boxes.js";
import { markSeen, wasSeen } from "../grow.js";

const LEFT = 36;             // stores that are still open at the end (S.home.hundredTitle)
const CLOSING_MS = 2600;
const KEY = "hundred-stores";

const STORES = Array.from({ length: 100 }, (_, i) => ({ turn: (i * 37) % 100, at: `M${(i % 10) * 30} ${Math.floor(i / 10) * 30}` }));
const WALL = "m3 10h18v13h-18z";
const AWNING = "m2 3h20l1 6a2.2 2.2 0 0 1-4.4 0 2.2 2.2 0 0 1-4.4 0 2.2 2.2 0 0 1-4.4 0 2.2 2.2 0 0 1-4.4 0a2.2 2.2 0 0 1-4.4 0z";
const CLOSED = [["#dfe5e2", WALL], ["#c6cfcb", "m5 13h14v10h-14z"], ["#b4bfba", AWNING]];
const OPEN = [["#0d2236", WALL], ["#bfe3f4", "m5 13h8v6h-8zm10 0h4v10h-4z"], ["#e0503c", AWNING]];

// One path per color, because 100 small drawings are slow on a phone.
const draw = (stores, shapes) => shapes.map(([color, shape]) => <path key={color} fill={color} d={stores.map((s) => s.at + shape).join("")} />);

// 100 new stores. When they come into view, 64 close one after the other, once.
export default function HundredStores() {
  const picture = useRef(null);
  const [open, setOpen] = useState(() => (calm() || wasSeen(KEY) ? LEFT : STORES.length));
  useEffect(() => {
    if (open === LEFT) return undefined;
    let stop = () => {};
    const watch = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      watch.disconnect();
      markSeen(KEY);
      stop = animate(CLOSING_MS, (p) => setOpen(Math.round(STORES.length - (STORES.length - LEFT) * p)), (p) => p);
    }, { threshold: 0.4 });
    watch.observe(picture.current);
    return () => {
      watch.disconnect();
      stop();
    };
  }, []);
  return (
    <svg ref={picture} className="hundred" viewBox="0 0 294 294" role="img" aria-label={S.home.hundredAlt}>
      {draw(STORES.filter((s) => s.turn >= open), CLOSED)}
      {draw(STORES.filter((s) => s.turn < open), OPEN)}
    </svg>
  );
}
