import { useEffect, useState } from "react";

export interface V2SceneThumbProps {
  readonly src?: string | null;
  readonly alt: string;
  readonly code?: string | null;
  readonly width?: number;
  readonly height?: number;
  readonly showVrBadge?: boolean;
}

export function V2SceneThumb({
  src,
  alt,
  code,
  width = 72,
  height = 48,
  showVrBadge = true,
}: Readonly<V2SceneThumbProps>) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const isVr = showVrBadge && Boolean(code && code.toUpperCase().includes("VR"));
  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        borderRadius: 6,
        overflow: "hidden",
        border: "1px solid var(--v2-rule)",
        background: "var(--v2-recessed)",
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          data-nsfw="true"
          onError={() => setFailed(true)}
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
        />
      ) : (
        <span className="v2-mono" style={{ fontSize: 10, color: "var(--v2-ash)" }}>
          —
        </span>
      )}
      {isVr ? (
        <span
          className="v2-mono"
          style={{
            position: "absolute",
            right: 3,
            bottom: 3,
            padding: "0 4px",
            fontSize: 10,
            fontWeight: 600,
            borderRadius: 3,
            background: "var(--v2-primary-btn)",
            color: "var(--v2-primary-btn-text)",
          }}
        >
          VR
        </span>
      ) : null}
    </div>
  );
}
