export type V2BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

export interface V2StatusBadgeProps {
  readonly label: string;
  readonly tone?: V2BadgeTone;
  readonly mono?: boolean;
}

export function V2StatusBadge({ label, tone = "neutral", mono = false }: Readonly<V2StatusBadgeProps>) {
  const toneClass = tone === "neutral" ? "" : ` v2-badge--${tone}`;
  const monoClass = mono ? " v2-mono" : "";
  return <span className={`v2-badge${toneClass}${monoClass}`}>{label}</span>;
}
