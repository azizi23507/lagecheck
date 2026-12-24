import S from "../strings.js";
import { short, useCity } from "../cities.js";
import Link from "./Link.jsx";

// "Or try ...": links to results of saved addresses of the chosen city. pick: which ones of its examples.
export default function Examples({ to, params, pick }) {
  const c = useCity();
  return (
    <p className="examples">
      {S.start.tryExample}{" "}
      {pick.map((i) => (
        <Link key={i} to={to} params={{ address: c.examples[i], ...params }}>{short(c.examples[i])}</Link>
      ))}
    </p>
  );
}
