const LOGO_SRC = `${import.meta.env.BASE_URL}STLU-Logo-PNG-1024x1536.png`;

export function BrandLogo({ className = 'h-9 w-9' }) {
  return (
    <img
      src={LOGO_SRC}
      alt="Santo Tomas Municipal Library seal"
      className={`shrink-0 select-none object-contain ${className}`}
      draggable={false}
    />
  );
}
