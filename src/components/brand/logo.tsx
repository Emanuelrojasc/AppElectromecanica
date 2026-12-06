import Image from "next/image";

type LogoProps = {
  variant?: "dark-on-light" | "light-on-dark";
  // Alto en píxeles; nunca menos de 24.
  size?: number;
  priority?: boolean;
  className?: string;
};

// Proporción del símbolo original (670 × 536).
const RATIO = 670 / 536;

export function Logo({ variant = "dark-on-light", size = 40, priority, className }: LogoProps) {
  const height = Math.max(24, size);
  const src = variant === "light-on-dark" ? "/brand/simbolo-blanco.png" : "/brand/simbolo.png";
  return (
    <Image
      src={src}
      alt="My Maintenance Intelligence"
      width={Math.round(height * RATIO)}
      height={height}
      priority={priority}
      className={className}
    />
  );
}
