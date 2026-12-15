import type { TFunction } from "i18next";
import { TorrentFileBlockFieldsFragmentDoc } from "../../graphql/generated/graphql";
import { useFragment as readFragment, type FragmentType } from "../../graphql/generated/fragment-masking";

export function fileBlockMessage(t: TFunction, value?: FragmentType<typeof TorrentFileBlockFieldsFragmentDoc> | null) {
  const block = readFragment(TorrentFileBlockFieldsFragmentDoc, value);
  if (!block) return "";
  const target = block.targetPath || block.targetHash;
  const other = [block.otherName, block.otherHash, block.otherPath].filter(Boolean).join(" · ");
  return [
    t(`downloader.cleanupUi.reasons.${block.reason}`),
    target && t("downloader.cleanupUi.target", { target }),
    other && t("downloader.cleanupUi.other", { other }),
  ].filter(Boolean).join(" · ");
}
