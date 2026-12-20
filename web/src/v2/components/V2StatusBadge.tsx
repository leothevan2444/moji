export type V2BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

export interface V2StatusBadgeProps {
  readonly label: string;
  readonly tone?: V2BadgeTone;
  readonly mono?: boolean;
}

export function mapTaskToneToV2(
  tone: "tone-success" | "tone-danger" | "tone-info" | "tone-warn" | "tone-neutral"
): V2BadgeTone {
  switch (tone) {
    case "tone-success":
      return "success";
    case "tone-danger":
      return "danger";
    case "tone-warn":
      return "warning";
    case "tone-info":
      return "info";
    default:
      return "neutral";
  }
}

export function V2StatusBadge({ label, tone = "neutral", mono = false }: Readonly<V2StatusBadgeProps>) {
  const toneClass = tone === "neutral" ? "" : ` v2-badge--${tone}`;
  const monoClass = mono ? " v2-mono" : "";
  return <span className={`v2-badge${toneClass}${monoClass}`}>{label}</span>;
}
