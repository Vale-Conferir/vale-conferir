import Link from "next/link";

export function Brand() {
  return (
    <Link className="brand" href="/">
      <svg viewBox="0 0 512 512" aria-hidden="true">
        <polygon points="290,334 334,290 436,392 392,436" fill="#FFD447" />
        <circle cx="220" cy="220" r="121" fill="none" stroke="#FFD447" strokeWidth="38" />
        <polygon points="146.3,212.1 204.7,296.9 293.7,165.4 266.8,147.1 204.4,239.2 173.1,193.7" fill="#F4F1E6" />
      </svg>
      Vale Conferir
    </Link>
  );
}
