import { faFilm } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";

interface SceneArtworkProps {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
}

/** Shared scene poster geometry and fallback for catalog cards and media views. */
export function SceneArtwork({ src, alt, className = "performer-scene-card__image", loading = "lazy" }: SceneArtworkProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  return src && src !== failedSrc ? (
    <img data-nsfw src={src} alt={alt} loading={loading} className={className} onError={() => setFailedSrc(src)} />
  ) : (
    <div className="performer-scene-card__image-placeholder" aria-hidden="true">
      <FontAwesomeIcon icon={faFilm} />
    </div>
  );
}
