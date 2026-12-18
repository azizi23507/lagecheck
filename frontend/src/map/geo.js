// Small geometry helpers in metres around a point (good enough for a few km).

const M_PER_DEG_LAT = 111320;

function mPerDegLon(lat) {
  return M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
}

export function offset(lat, lon, dxMetres, dyMetres) {
  return [lon + dxMetres / mPerDegLon(lat), lat + dyMetres / M_PER_DEG_LAT];
}

export function circle(lat, lon, radius, steps = 96) {
  const ring = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    ring.push(offset(lat, lon, radius * Math.sin(a), radius * Math.cos(a)));
  }
  return ring;
}

export function square(lat, lon, size) {
  const h = size / 2;
  return [offset(lat, lon, -h, -h), offset(lat, lon, h, -h), offset(lat, lon, h, h), offset(lat, lon, -h, h), offset(lat, lon, -h, -h)];
}

export function bounds(points, padMetres = 0) {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lon, lat] of points) {
    w = Math.min(w, lon); e = Math.max(e, lon); s = Math.min(s, lat); n = Math.max(n, lat);
  }
  const [w2, s2] = offset(s, w, -padMetres, -padMetres);
  const [e2, n2] = offset(n, e, padMetres, padMetres);
  return [[w2, s2], [e2, n2]];
}

// Compass direction of an offset (dx east, dy north), as the backend names it.
export function direction(dx, dy) {
  const names = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
  const angle = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  return names[Math.round(angle / 45) % 8];
}
