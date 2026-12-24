import { useRef } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { short, useCity } from "../cities.js";
import { useLoad } from "../url.js";
import Link from "./Link.jsx";
import Tower from "./Tower.jsx";

const PICK = [4, 3, 0];      // a quiet area, a middle score, a strong one
const EMPTY = PICK.map(() => ({ score: 0, points: {} }));

// Three examples of the chosen city as buildings on one street; each opens its result.
// They grow or shrink when someone chooses another type or city.
export default function ExampleTowers({ type }) {
  const c = useCity();
  const { data, error } = useLoad(() => api.compare(PICK.map((i) => ({ address: c.examples[i] })), type, c.id), `${c.id}|${type}`);
  const last = useRef(EMPTY);      // the old towers stay until the new ones are there
  if (data) last.current = data.results;
  if (error) return null;
  return (
    <section className="example-towers" aria-label={S.start.examples(c)}>
      <p>{S.start.examples(c)}</p>
      {last.current.map((r, i) => (
        <Link key={i} to="check" params={{ address: c.examples[PICK[i]], type }}>
          <strong>{r.score || ""}<span className="visually-hidden"> {S.score.points}</span></strong>
          <span className="rise" aria-hidden="true" style={{ "--s": r.score }}><Tower points={r.points} score={r.score} all /></span>
          <span className="ground">{short(c.examples[PICK[i]])}</span>
        </Link>
      ))}
    </section>
  );
}
