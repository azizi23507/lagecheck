import S from "../strings.js";
import FitScale from "./FitScale.jsx";
import { keepUnits, number, percent } from "../format.js";

// The whole ranking as a table (empty shop report). Types with a weak fit get no reasons:
// they would only distract, and the table has to fit on one A4 page.
export default function Ranking({ rows }) {
  return (
    <table className="ranking">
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
        {rows.map((row) => (
          <tr key={row.type}>
            <th scope="row">{row.label}</th>
            <td className="num">{percent(row.chance)}</td>
            <td className="num">{number(row.vs_average, 1)}×</td>
            <td><FitScale fit={row.fit} /></td>
            <td className="num">{row.area_score}</td>
            <td>{row.fit === "weak" ? "" : row.reasons.length ? keepUnits(row.reasons.join("; ")) : S.match.noReasons}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
