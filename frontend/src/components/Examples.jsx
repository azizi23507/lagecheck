import S from "../strings.js";
import Link from "./Link.jsx";

// "Or try ...": links to results of saved addresses. pick: which ones of S.examples.
export default function Examples({ to, params, pick }) {
  return (
    <p className="examples">
      {S.start.tryExample}{" "}
      {pick.map((i) => (
        <Link key={i} to={to} params={{ address: S.examples[i], ...params }}>{S.exampleShort(S.examples[i])}</Link>
      ))}
    </p>
  );
}
