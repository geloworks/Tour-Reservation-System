function BrandMark({ className = "h-9 w-9" }) {
  return (
    <svg
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="64" cy="64" r="64" fill="#315B47" />
      <g
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M34 48 C43 41 52 55 61 48 C70 41 79 55 94 48" />
        <path d="M34 64 C43 57 52 71 61 64 C70 57 79 71 94 64" />
        <path d="M34 80 C43 73 52 87 61 80 C70 73 79 87 94 80" />
      </g>
    </svg>
  );
}

export default BrandMark;
