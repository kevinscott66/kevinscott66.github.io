export function IPhone({ project, alt, compact = false }) {
  const size = compact ? [240, 521] : [590, 1280];
  return (
    <div className="iphone-model">
      <div className="iphone-back" aria-hidden="true" />
      <div className="iphone-side iphone-volume" aria-hidden="true" />
      <div className="iphone-side iphone-power" aria-hidden="true" />
      <div className="iphone-face">
        <img
          src={`/assets/media/devices/iphone-${project}-display${compact ? "-240" : ""}.webp${project === "kom17" ? "?v=b00f21f6" : ""}`}
          className="portrait"
          alt={alt}
          width={size[0]}
          height={size[1]}
          loading={compact ? "eager" : "lazy"}
          decoding="async"
        />
        <div className="iphone-island" aria-hidden="true" />
      </div>
    </div>
  );
}
