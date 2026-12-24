import S from "../strings.js";
import { switchCity } from "../url.js";
import AddressInput from "./AddressInput.jsx";
import CitySelect from "./CitySelect.jsx";

// City and address. value: { city, text, point }, point as in AddressInput.
// Another city empties the address. live: the whole page follows the chosen city at once (pages
// without a result); with a result only the form changes, until someone sends it.
export default function PlaceInput({ value, onChange, live }) {
  function change(city) {
    onChange({ city, text: "", point: null });
    if (live) switchCity(city);
  }
  return (
    <>
      <CitySelect value={value.city} onChange={change} />
      <AddressInput id="address" label={S.form.address} city={value.city} value={value.text}
        onChange={(text, point) => onChange({ ...value, text, point })} />
    </>
  );
}
