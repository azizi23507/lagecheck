import S, { PLURALS } from "../strings.js";
import { number } from "../format.js";

export default function Counts({ result }) {
  const c = result.counts;
  const rows = [
    [S.counts.shops, c.shops],
    [S.counts.residents, c.residents],
    [S.counts.magnets, c.magnets],
    [S.counts.busStops, c.bus_stops],
    [S.counts.stations, c.stations],
    [S.counts.competitors(PLURALS[result.type]), c.competitors],
  ];
  return (
    <section>
      <h3>{S.counts.title}</h3>
      <table className="counts">
        <tbody>
          {rows.map(([label, n]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td className="num">{number(n)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
