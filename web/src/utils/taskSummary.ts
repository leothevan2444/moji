import { TaskListSummaryFragmentDoc, type TaskListSummaryFragment } from "../graphql/generated/graphql";
import { useFragment, type FragmentType } from "../graphql/generated/fragment-masking";
import type { DashboardTask } from "./taskUtils";

export function taskSummaryToDashboard(value: FragmentType<typeof TaskListSummaryFragmentDoc> | TaskListSummaryFragment): DashboardTask {
  const summary = useFragment(TaskListSummaryFragmentDoc, value as FragmentType<typeof TaskListSummaryFragmentDoc>);
  const summaryWithMeta = summary as TaskListSummaryFragment & {
    filmTitle?: string | null;
    performerNames?: readonly string[];
    performerLinks?: readonly { name: string; stashPerformerId?: string | null }[];
    stashSceneUrl?: string | null;
  };
  const hasFilmMeta = Boolean(summaryWithMeta.filmTitle || summaryWithMeta.performerNames?.length);
  const film = hasFilmMeta
    ? {
        endpoint: "",
        sceneId: "",
        code: summary.code,
        title: summaryWithMeta.filmTitle ?? "",
        date: summary.releaseDate ?? null,
        studio: null,
        performers: [...(summaryWithMeta.performerNames ?? [])],
        imageUrl: null,
        url: null,
        durationSeconds: null,
        confirmationDigest: "",
      }
    : undefined;
  return { files: [], torrentUrl: "", contentPath: null, torrentHash: null, savePath: null, category: null, tags: null,
    mojiSourcePath: null, transferAction: null, mojiTransferPath: null, transferError: null,
    stashGenerateJobId: null, stashIdentifyJobId: null, stashScanJobId: null,
    stashScanPath: null, stashScanError: null, stashScanHint: null, stashScanStartedAt: null,
    ...summary,
    performerLinks: summaryWithMeta.performerLinks ?? [],
    stashSceneUrl: summaryWithMeta.stashSceneUrl ?? null,
    ...(film ? { film } : {}),
    stashSceneIds: summary.stashSceneId ? [summary.stashSceneId] : [],
    __typename: "Task" } as DashboardTask;
}
