import { ResourceEvaluationDetails } from "../tasks/ResourceEvaluationDetails";
import type {
  PreviewTorrentSelectionMutation,
  TorrentSearchFieldsFragment,
} from "../../graphql/generated/graphql";
import { useAppTimezone } from "../../hooks/useAppTimezone";
import { PreparedTorrentDownloadActions } from "../tasks/PreparedTorrentDownloadActions";
import { useTranslation } from "react-i18next";
import {
  CandidateSeeders,
  TorrentCandidateLinks,
  candidateURL,
} from "../tasks/TorrentCandidateLinks";
import { formatBytes, formatPublishDate } from "../../utils";

type Candidate = TorrentSearchFieldsFragment["candidates"][number];
export function TorrentSearchResults({
  searchId,
  candidates,
  pending,
  onQueue,
  evaluations,
}: {
  searchId: string;
  candidates: Candidate[];
  pending: boolean;
  evaluations?: PreviewTorrentSelectionMutation["previewTorrentSelection"]["evaluations"];
  onQueue: (id: string, code: string) => Promise<boolean>;
}) {
  useAppTimezone();
  const { t } = useTranslation();
  const byCandidate = new Map(
    evaluations?.map((value) => [value.candidateId, value]),
  );
  return (
    <ul className="discovery-resource-list">
      {candidates.map((candidate) => (
        <li
          key={candidate.id}
          className="sourcing-candidate discovery-resource"
        >
          <div className="sourcing-candidate__copy">
            <strong title={candidate.title}>{candidate.title}</strong>
            <div className="sourcing-candidate__meta">
              <span
                className="sourcing-candidate__tracker"
                title={candidate.instanceName}
              >
                {candidate.instanceName}
              </span>
              <span>
                {candidate.size != null
                  ? formatBytes(Number(candidate.size))
                  : t("torrentSearch.unknownSize")}
              </span>
              <CandidateSeeders seeders={candidate.seeders} />
              {candidate.publishedAt ? (
                <time>{formatPublishDate(candidate.publishedAt)}</time>
              ) : null}
            </div>
            <div className="sourcing-candidate__links">
              {candidateURL(candidate.detailsUrl) ? (
                <TorrentCandidateLinks
                  candidate={{ details: candidate.detailsUrl! }}
                />
              ) : null}
              <PreparedTorrentDownloadActions
                compact
                searchId={searchId}
                candidateId={candidate.id}
                disabled={pending}
              />
            </div>
            {byCandidate.has(candidate.id) ? (
              <ResourceEvaluationDetails
                evaluation={byCandidate.get(candidate.id)!}
              />
            ) : null}
          </div>
          <button
            type="button"
            className="ghost-button task-primary-action"
            disabled={pending}
            onClick={() => void onQueue(candidate.id, "")}
          >
            {t("discoverUi.result.create")}
          </button>
        </li>
      ))}
    </ul>
  );
}
