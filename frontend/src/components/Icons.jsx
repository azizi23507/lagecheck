// The only icons in the app: simple 1.5 px line drawings.
const base = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };

export const SearchIcon = () => (
  <svg {...base}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
);
export const CloseIcon = () => (
  <svg {...base}><path d="M6 6l12 12M18 6L6 18" /></svg>
);
export const PinIcon = () => (
  <svg {...base}><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.2" /></svg>
);
export const StreetIcon = () => (
  <svg {...base}><circle cx="12" cy="5" r="2.5" /><path d="M8.5 15v-3.5a3.5 3.5 0 0 1 7 0V15M10 21v-6.5M14 21v-6.5M5 18c-1.3.6-2 1.2-2 1.9M19 18c1.3.6 2 1.2 2 1.9" /></svg>
);
export const PlusIcon = () => (
  <svg {...base}><path d="M12 5v14M5 12h14" /></svg>
);
