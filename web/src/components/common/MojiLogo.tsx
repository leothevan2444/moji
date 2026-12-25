const MOJI_M_PATH =
  "M 112.4 102.8 Q 143.6 99.0 174.8 96.5 L 256.0 263.8 L 337.2 96.5 Q 368.4 99.0 399.6 102.8 Q 448.1 256.0 399.6 409.2 Q 371.9 413.0 344.2 415.5 Q 376.7 296.9 360.8 178.4 L 275.8 351.3 L 236.2 351.3 L 151.2 178.4 Q 135.3 296.9 167.8 415.5 Q 140.1 413.0 112.4 409.2 Q 63.9 256.0 112.4 102.8 Z";

const MOJI_SPHERE_CUTOUT_PATH = `M 256 16 A 240 240 0 1 0 256 496 A 240 240 0 1 0 256 16 Z ${MOJI_M_PATH}`;

export interface MojiMarkProps {
  readonly size?: number;
  readonly className?: string;
}

/**
 * Monochrome spherical-M mark (E3 optical small-scale variant).
 * Inherits `currentColor` and uses an `evenodd` cutout for crisp rendering at 16px-32px.
 */
export function MojiMark({ size = 24, className }: Readonly<MojiMarkProps>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path fillRule="evenodd" clipRule="evenodd" d={MOJI_SPHERE_CUTOUT_PATH} />
    </svg>
  );
}

export interface MojiAppIconProps {
  readonly size?: number;
  readonly className?: string;
}

/**
 * Framed spherical-M app icon (E3 large-scale variant, >= 40px).
 * Adapts automatically to light and dark theme tokens via CSS custom properties.
 */
export function MojiAppIcon({ size = 40, className }: Readonly<MojiAppIconProps>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="1"
        y="1"
        width="510"
        height="510"
        rx="112"
        fill="var(--moji-icon-bg, #FFFFFF)"
        stroke="var(--moji-icon-border, #E2E5EC)"
        strokeWidth="2"
      />
      <g transform="translate(256 256) scale(0.78) translate(-256 -256)">
        <circle cx="256" cy="256" r="240" fill="var(--moji-icon-sphere, #16181D)" />
        <path fill="var(--moji-icon-m, #FFFFFF)" d={MOJI_M_PATH} />
      </g>
    </svg>
  );
}
