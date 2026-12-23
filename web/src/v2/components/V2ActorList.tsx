import { Fragment } from "react";
import { Link } from "react-router";
import type { ActorDisplayItem } from "../utils/actorDisplay";

export interface V2ActorListProps {
  readonly actors: readonly ActorDisplayItem[];
  readonly layout: "single-line" | "wrap";
  readonly emptyText?: string;
  readonly stopPropagation?: boolean;
  readonly accentLinks?: boolean;
}

/**
 * Unified performer list rendering across lists, grid cards, and detail inspectors.
 * Always separates names with Chinese enumeration comma (、), linking every performer
 * known to Stash and displaying non-Stash performers as plain text.
 */
export function V2ActorList({
  actors,
  layout,
  emptyText = "—",
  stopPropagation = false,
  accentLinks = false,
}: Readonly<V2ActorListProps>) {
  if (!actors.length) {
    return (
      <span className={layout === "single-line" ? "v2-actor-line" : "v2-actor-wrap"}>
        <span className="v2-actor-text">{emptyText}</span>
      </span>
    );
  }

  const tooltip = actors.map((actor) => actor.name).join("、");
  const linkClass = accentLinks ? "v2-actor-link v2-actor-link--accent" : "v2-actor-link";

  return (
    <div
      className={layout === "single-line" ? "v2-actor-line" : "v2-actor-wrap"}
      title={layout === "single-line" ? tooltip : undefined}
    >
      {actors.map((actor, index) => (
        <Fragment key={actor.id ? `stash:${actor.id}:${actor.name}` : `name:${actor.name}`}>
          {index > 0 ? <span className="v2-actor-sep" aria-hidden="true">、</span> : null}
          {actor.id ? (
            <Link
              to={`/performers/${encodeURIComponent(actor.id)}`}
              className={linkClass}
              onClick={stopPropagation ? (event) => event.stopPropagation() : undefined}
            >
              {actor.name}
            </Link>
          ) : (
            <span className="v2-actor-text">{actor.name}</span>
          )}
        </Fragment>
      ))}
    </div>
  );
}
