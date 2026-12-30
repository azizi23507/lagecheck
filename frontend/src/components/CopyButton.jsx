import { useState } from "react";

// Copies a text and says so for a moment. text: a function that returns it.
export default function CopyButton({ text, label, done, className = "secondary" }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // not allowed: the text can still be selected, and the link is in the address bar
    }
  }
  return (
    <>
      <button type="button" className={className} onClick={copy}>{copied ? done : label}</button>
      <span className="visually-hidden" role="status">{copied ? done : ""}</span>
    </>
  );
}
