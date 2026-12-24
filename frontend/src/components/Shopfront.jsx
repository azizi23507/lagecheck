import S from "../strings.js";
import { iconPaths, iconOf } from "../map/icons.js";

const FOOD = ["cafe", "bakery", "fast_food", "restaurant", "bar", "pub", "ice_cream"];
const CARE = ["hair_salon", "beauty", "optician", "pharmacy"];
const awning = (type) => (!type ? "#8fa0ae" : FOOD.includes(type) ? "#e0503c" : CARE.includes(type) ? "#1f6fc4" : "#3f9b3f");

const FLOOR = 52;      // height of a floor in the drawing

function Windows({ y }) {
  return [52, 140, 228].map((x) => (
    <g key={x} transform={`translate(${x} ${y})`}>
      <path d="M0 4h40v34H0z" fill="#a9cfe4" />
      <path d="M0 38L26 4h14v34z" fill="#c4e0ee" />
      <path d="M-3 38h46v5H-3z" fill="#d5dcd8" />
    </g>
  ));
}

// A shop with a sign. type: the business (icon in the window, colour of the awning), or null for an
// empty shop. sign: other text for the sign. floors: floors above the shop.
export default function Shopfront({ type = null, label, sign, floors = 1 }) {
  const text = sign || label || S.match.toLet;
  const size = Math.min(27, 340 / text.length);
  const colour = awning(type);
  const top = -FLOOR * (floors - 1);
  return (
    <svg className="shopfront" viewBox={`0 ${top} 320 ${250 - top}`} role="img" aria-label={S.match.signAlt(text)}>
      <path d={`M24 ${top}h272V236H24z`} fill="#fff" />
      <path d={`M270 ${top}h26V236h-26z`} fill="#e4ebe4" />
      {Array.from({ length: floors }, (_, i) => <Windows key={i} y={-FLOOR * i} />)}
      <path d="M36 56h248v38H36z" fill="#0d2236" />
      <text x="160" y={75 + size * 0.36} textAnchor="middle" fontSize={size} fill="#fff" className="sign">{text}</text>
      {type ? (
        <>
          <path d="M44 110h150v100H44z" fill="#d8ecf6" />
          <path d="M44 210L134 110h40L84 210z" fill="#eaf6fb" />
          <g transform="translate(91 131) scale(3.8)" fill="#0d2236">
            {iconPaths(iconOf(type)).map((d) => <path key={d} d={d} />)}
          </g>
        </>
      ) : (
        <>
          <path d="M44 110h150v100H44z" fill="#c9d3d2" />
          <path d="M44 110h52v100H44zM100 110h44v100h-44zM148 110h46v100h-46z" fill="#dcd9c8" />
        </>
      )}
      <path d="M208 110h66v126h-66z" fill={colour} />
      <path d="M217 122h48v76h-48z" fill="#d8ecf6" />
      <path d="M217 198l34-76h14v18l-26 58z" fill="#eaf6fb" />
      <circle cx="219" cy="208" r="3" fill="#fff" />
      <path d="M44 210h150v26H44z" fill="#d5dcd8" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M${40 + i * 20} 92h20l${(i - 5) * 1.1} 34a10 9 0 0 1-21.1 0z`} fill={i % 2 ? "#fff" : colour} />
      ))}
      <path d="M40 92h240v6H40z" fill="#0d2236" opacity=".22" />
      <path d="M0 236h320v14H0z" fill="#0d2236" opacity=".18" />
    </svg>
  );
}
