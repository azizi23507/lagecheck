import { api } from "../api.js";
import { useCity } from "../cities.js";
import { useLoad } from "../url.js";
import CityView from "./CityView.jsx";

// The city of scores in place of the map, when there is no address to show (outside our area, not found).
export default function CityBackdrop({ type }) {
  const c = useCity();
  const { data } = useLoad(() => api.city(type, c.id), `${c.id}|${type}`);
  return <CityView c={c} city={data} type={type} good={data?.scores.filter((s) => s >= 75).length} />;
}
