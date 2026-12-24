import { link, navigate } from "../url.js";

// A link to another screen of the app, without loading the page again.
export default function Link({ to, params, children, ...rest }) {
  return (
    <a
      href={link(to, params)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;    // new tab or window
        e.preventDefault();
        navigate(to, params);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
