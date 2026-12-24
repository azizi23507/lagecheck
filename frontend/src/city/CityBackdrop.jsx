import { api } from "../api.js";
import { useLoad } from "../url.js";
import CityView from "./CityView.jsx";

// The city of scores in place of the map, when there is no address to show (outside Munich, not found).
export default function CityBackdrop({ type }) {
  const { data } = useLoad(() => api.city(type), type);
  return <CityView city={data} type={type} good={data?.scores.filter((s) => s >= 75).length} point={null} />;
}
