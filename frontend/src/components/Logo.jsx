import S from "../strings.js";

// The L of "Lage" is a street corner, the orange square is your shop in the right place.
export function LogoMark() {
  return (
    <svg className="logo-mark" viewBox="8 4 48 56" aria-hidden="true">
      <path fill="currentColor" d="M10 6h18v34h26v18H10z" />
      <path fill="#f29100" d="M34 16h18v18H34z" />
    </svg>
  );
}

export default function Logo() {
  return <span className="logo"><LogoMark /><span>{S.appName}</span></span>;
}
