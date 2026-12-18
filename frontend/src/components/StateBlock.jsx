import S from "../strings.js";

export function Skeleton() {
  return (
    <div className="skeleton" role="status" aria-label={S.states.loading}>
      <span style={{ width: "60%" }} />
      <span className="big" style={{ width: "30%" }} />
      <span style={{ width: "100%" }} />
      <span style={{ width: "90%" }} />
      <span style={{ width: "75%" }} />
      <span style={{ width: "85%" }} />
    </div>
  );
}

// letterOf (Compare only): the letter of an address the user entered, to name the one that failed
export function ErrorBlock({ error, onRetry, letterOf }) {
  const letter = letterOf && error.address ? letterOf(error.address) : null;
  let text = S.states.server;
  if (error.kind === "outside") text = letter ? S.states.compareOutside(letter, error.address) : S.states.outside;
  else if (error.kind === "notFound") {
    text = letter ? S.states.compareNotFound(letter, error.address) : letterOf ? S.states.compareFailed : S.states.notFound;
  }
  else if (error.kind === "unavailable") text = S.states.unavailable;
  else if (error.kind === "network") text = S.states.network;
  else if (error.kind === "mockOnly") text = S.states.mockOnly;
  const canRetry = ["network", "server", "unavailable"].includes(error.kind);
  return (
    <div className="error" role="alert">
      <p>{text}</p>
      {canRetry && <button type="button" className="secondary" onClick={onRetry}>{S.states.retry}</button>}
    </div>
  );
}

export function StartBlock({ title, text, onExample }) {
  return (
    <div className="start">
      <h2>{title}</h2>
      <p>{text}</p>
      <p className="muted">{S.start.tryExample}</p>
      <ul className="examples">
        {S.examples.map((a) => (
          <li key={a}>
            <button type="button" className="link" onClick={() => onExample(a)}>{S.exampleShort(a)}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
