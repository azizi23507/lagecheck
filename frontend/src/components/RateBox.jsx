import S from "../strings.js";
import RateLink from "./RateLink.jsx";

// The end of a result: please rate us.
export default function RateBox() {
  return (
    <section className="rate spring">
      <h2>{S.rate.ask}</h2>
      <p>{S.rate.text}</p>
      <RateLink className="button" />
    </section>
  );
}
