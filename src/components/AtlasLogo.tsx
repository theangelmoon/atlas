interface AtlasLogoProps {
  size?: number;
}

export function AtlasLogo({ size = 46 }: AtlasLogoProps) {
  const simplified = size <= 28;

  if (simplified) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Logotipo do Atlas"
      >
        <rect width="64" height="64" rx="14" fill="#22a2e0" />
        <polygon points="32,7 38,26 55,32 38,38 32,55 26,38 9,32 26,26" fill="#e5e7ea" />
        <circle cx="32" cy="32" r="3" fill="#22a2e0" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Logotipo do Atlas"
    >
      <rect width="128" height="128" rx="28" fill="#22a2e0" />
      <polygon points="64,64 56,56 36,36 64,53" fill="#e5e7ea" opacity="0.72" />
      <polygon points="64,64 72,56 92,36 64,53" fill="#e5e7ea" opacity="0.72" />
      <polygon points="64,64 72,72 92,92 64,75" fill="#e5e7ea" opacity="0.72" />
      <polygon points="64,64 56,72 36,92 64,75" fill="#e5e7ea" opacity="0.72" />
      <polygon points="64,16 74,54 64,64 54,54" fill="#e5e7ea" />
      <polygon points="64,108 74,74 64,64 54,74" fill="#e5e7ea" />
      <polygon points="108,64 74,74 64,64 74,54" fill="#e5e7ea" />
      <polygon points="20,64 54,74 64,64 54,54" fill="#e5e7ea" />
      <circle cx="64" cy="64" r="5" fill="#22a2e0" />
      <circle cx="64" cy="64" r="2.5" fill="#e5e7ea" />
    </svg>
  );
}
