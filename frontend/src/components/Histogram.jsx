import S from "../strings.js";

// All squares of Munich by score (bins: how many score 0-1, 2-3, ... 98-100), with this address marked.
export default function Histogram({ bins, score }) {
  const max = Math.max(...bins);
  const width = 100 / bins.length;
  const mine = Math.min(bins.length - 1, Math.floor(score / width));
  return (
    <figure className="histogram">
      <div className="bins" role="img" aria-label={S.score.distributionAlt(score)}>
        {bins.map((n, i) => (
          <i key={i} className={i === mine ? "mine" : i < mine ? "below" : undefined} style={{ height: `${Math.max(1.5, (n / max) * 100)}%`, "--from": i * width }} />
        ))}
      </div>
      <figcaption><span>0</span><span>{S.score.distribution}</span><span>100</span></figcaption>
    </figure>
  );
}
