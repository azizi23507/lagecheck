import { useState } from "react";
import S from "../strings.js";
import FitScale from "./FitScale.jsx";
import { keepUnits, number, percent } from "../format.js";

const TOP = 5;   // rows a phone shows before "Show all" (large screens always show all, see base.css)

export default function Ranking({ rows }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <table className={all ? "ranking all" : "ranking"} id="ranking">
        <thead>
          <tr>
            <th scope="col">{S.match.col.type}</th>
            <th scope="col" className="num">{S.match.col.chance}</th>
            <th scope="col" className="num">{S.match.col.vsAverage}</th>
            <th scope="col">{S.match.col.fit}</th>
            <th scope="col" className="num">{S.match.col.areaScore}</th>
            <th scope="col">{S.match.col.reasons}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.type} className={i >= TOP ? "more" : undefined}>
              <th scope="row">{row.label}</th>
              <td className="num" data-label={S.match.col.chance}>{percent(row.chance)}</td>
              <td className="num" data-label={S.match.col.vsAverage}>{number(row.vs_average, 1)}×</td>
              <td data-label={S.match.col.fit}><FitScale fit={row.fit} /></td>
              <td className="num" data-label={S.match.col.areaScore}>{row.area_score}</td>
              <td className="reasons-cell">{row.reasons.length ? keepUnits(row.reasons.join("; ")) : S.match.noReasons}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > TOP && (
        <button type="button" className="secondary show-all" aria-expanded={all} aria-controls="ranking" onClick={() => setAll(!all)}>
          {all ? S.match.showTop(TOP) : S.match.showAll(rows.length)}
        </button>
      )}
    </>
  );
}
