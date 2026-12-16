export function Brand({ hero = false }: { hero?: boolean }) {
  return hero ? (
    <div className="brand-hero">
      <div className="hero-wordmark">
        <svg viewBox="0 0 180 60" aria-hidden="true">
          <path
            d="M20 35C47-5 123-8 152 28"
            fill="none"
            stroke="#ff6b00"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M15 31c18-5 28-13 54-13 20 0 37 14 50 14 22 0 34-2 36 12 1 6-9 7-15 7m-37-1H64M44 51c-20 3-22-12-8-13m83 13c22 5 27-10 16-13"
            fill="none"
            stroke="#11202e"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M49 33c17 13 42 13 62 9"
            fill="none"
            stroke="#ff6b00"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
        <div>
          AutoCare <strong>Tanzania</strong>
        </div>
      </div>
      <p>Reliable Cars. Greener Roads. A Better Tanzania.</p>
    </div>
  ) : (
    <div className="brand-mark">
      <svg viewBox="0 0 64 40" aria-hidden="true">
        <path
          d="M5 23c8-17 40-23 52-6"
          fill="none"
          stroke="#ff6b00"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M4 25h6l8-10h23l10 9h8v7h-5m-36 0h23"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <circle
          cx="15"
          cy="31"
          r="5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        />
        <circle
          cx="46"
          cy="31"
          r="5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        />
      </svg>
      <span>
        AutoCare <strong>Tanzania</strong>
        <small>ADMIN</small>
      </span>
    </div>
  );
}
