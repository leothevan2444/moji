import { LocalSearchSource } from "../../graphql/generated/graphql";

// Browser measurements include row padding: task 56, download (3 lines) 76,
// scene 64, performer 56px. Re-measure when changing row typography/artwork.
// Fixed counts keep a full search page balanced; layout tests check the slots.
export const SEARCH_LAYOUT = {
  [LocalSearchSource.Tasks]: { pageSize: 8, rowHeight: 56 },
  [LocalSearchSource.Downloads]: { pageSize: 6, rowHeight: 76 },
  [LocalSearchSource.Scenes]: { pageSize: 7, rowHeight: 64 },
  [LocalSearchSource.Performers]: { pageSize: 8, rowHeight: 56 },
};

export const SEARCH_PAGE_HEIGHT = Math.max(
  ...Object.values(SEARCH_LAYOUT).map(
    ({ pageSize, rowHeight }) => pageSize * rowHeight,
  ),
);
