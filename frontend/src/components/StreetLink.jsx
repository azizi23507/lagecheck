import S from "../strings.js";
import { short } from "../cities.js";
import { StreetIcon } from "./Icons.jsx";

// "Thomass-Eck, 1, Marienplatz, …, München, Bayern, 80331, Deutschland" -> "Marienplatz 1, 80331 München"
export function plain(address) {
  const parts = address.split(",").map((p) => p.trim());
  const i = parts.findIndex((p) => /^\d{1,4}\s?[a-z]?$/i.test(p));
  const code = parts.find((p) => /^\d{5}$/.test(p));
  const city = parts.find((p) => p === "München" || p === "Berlin");
  return i >= 0 && parts[i + 1] && code && city ? `${parts[i + 1]} ${parts[i]}, ${code} ${city}` : address;
}

// Opens the address in Google Maps, with photos and Street View of the right house. A direct Street View
// link would always look north, often at the house across the street.
// Only a link: nothing goes to Google before the click.
export default function StreetLink({ address, className }) {
  const place = plain(address);
  return (
    <a className={className} href={"https://www.google.com/maps/search/?" + new URLSearchParams({ api: 1, query: place })}
      target="_blank" rel="noopener noreferrer" title={S.street.title} aria-label={`${S.street.link}: ${short(place)}`}>
      <StreetIcon /> {S.street.link}
    </a>
  );
}
