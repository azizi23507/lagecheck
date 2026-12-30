import S from "../strings.js";

// The questionnaire at Google Forms, one form per language. A new tab, so the result stays open.
export default function RateLink({ className }) {
  return <a className={className} href={S.rate.url} target="_blank" rel="noopener">{S.rate.link}</a>;
}
