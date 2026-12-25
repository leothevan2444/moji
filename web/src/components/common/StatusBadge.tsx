export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

export interface StatusBadgeProps {
  readonly label: string;
  readonly tone?: BadgeTone;
  readonly mono?: boolean;
}

export function StatusBadge({ label, tone = "neutral", mono = false }: Readonly<StatusBadgeProps>) {
  const toneClass = tone === "neutral" ? "" : ` v2-badge--${tone}`;
  const monoClass = mono ? " v2-mono" : "";
  return <span className={`v2-badge${toneClass}${monoClass}`}>{label}</span>;
}
