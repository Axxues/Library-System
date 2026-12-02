const LOGO_SRC = `${import.meta.env.BASE_URL}stlu-logo-128.png`;
const LOGO_HIRES_SRC = `${import.meta.env.BASE_URL}STLU-Logo-PNG-1024x1536.png`;

export function BrandLogo({ className = 'h-9 w-9', hires = false }) {
  return (
    <img
      src={hires ? LOGO_HIRES_SRC : LOGO_SRC}
      alt="Santo Tomas Municipal Library seal"
      className={`shrink-0 select-none object-contain ${className}`}
      draggable={false}
    />
  );
}
