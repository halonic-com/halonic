/**
 * The Wi-Fi mark: three arcs over a dot, outline style, in the text colour. Used before a line
 * about the connection, such as the phone card's "wait for the computer" Callout (p03g).
 * Decoration: the words next to it say what it's about.
 */
export function WifiIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1.75 6a9 9 0 0 1 12.5 0" />
      <path d="M3.75 8.5a6 6 0 0 1 8.5 0" />
      <path d="M5.75 11a3 3 0 0 1 4.5 0" />
      <path d="M8 13.25h.01" />
    </svg>
  );
}
