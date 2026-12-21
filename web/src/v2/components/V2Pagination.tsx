import { Pagination } from "../../components/common/pagination/Pagination";

export interface V2PaginationProps {
  readonly label: string;
  readonly position?: "top" | "bottom";
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number | null;
  readonly totalCount: number | null;
  readonly hasNextPage?: boolean;
  readonly loading?: boolean;
  readonly onPageChange: (nextPage: number) => void;
  readonly onPageSizeChange?: (nextPageSize: number) => void;
}

const noopPageSize = () => {};

/**
 * Unified v2 pagination wrapper delegating to the shared Pagination component
 * (first/previous/next/last, direct page jump, unknown-total handling, and
 * responsive collapse).
 */
export function V2Pagination({
  label,
  position = "bottom",
  page,
  pageSize,
  totalPages,
  totalCount,
  hasNextPage = false,
  loading = false,
  onPageChange,
  onPageSizeChange,
}: Readonly<V2PaginationProps>) {
  return (
    <div
      className={`v2-pagination-host${onPageSizeChange ? "" : " v2-pagination-host--fixed-size"}`}
    >
      <Pagination
        label={label}
        position={position}
        page={page}
        pageSize={pageSize}
        totalPages={totalPages}
        totalCount={totalCount}
        hasNextPage={hasNextPage}
        loading={loading}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange ?? noopPageSize}
      />
    </div>
  );
}
