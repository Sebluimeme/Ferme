import Image from "next/image";

interface FarmLogoProps {
  size: number;
  className?: string;
}

export default function FarmLogo({ size, className }: FarmLogoProps) {
  return (
    <Image
      src="/icon-192.png"
      alt=""
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
    />
  );
}
