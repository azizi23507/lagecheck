import { iconMarkup, iconOf } from "../map/icons.js";

// The map icon of a business type, in the colour of the text.
export default function PlaceIcon({ type }) {
  return <span className="place-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: iconMarkup(iconOf(type), "currentColor") }} />;
}
