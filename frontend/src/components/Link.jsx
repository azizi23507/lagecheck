import { useCity } from "../cities.js";
import { link, navigate } from "../url.js";

// A link to another screen of the app, without loading the page again. The chosen city goes along.
export default function Link({ to, params, children, ...rest }) {
  const all = { city: useCity().id, ...params };
  return (
    <a
      href={link(to, all)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;    // new tab or window
        e.preventDefault();
        navigate(to, all);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
