import { useTranslation } from "react-i18next";
import { PAGE_SIZE_OPTIONS } from "../../constants";

export interface V2PaginationProps {
  readonly label: string;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number | null;
  readonly totalCount: number | null;
  readonly loading?: boolean;
  readonly onPageChange: (nextPage: number) => void;
  readonly onPageSizeChange: (nextPageSize: number) => void;
}

export function V2Pagination({
  label,
  page,
  pageSize,
  totalPages,
  totalCount,
  loading = false,
  onPageChange,
  onPageSizeChange,
}: Readonly<V2PaginationProps>) {
  const { t } = useTranslation();
  const safeTotalPages = totalPages && totalPages > 0 ? totalPages : 1;
  const canPrev = !loading && page > 1;
  const canNext = !loading && totalPages !== null && page < totalPages;

  const totalText =
    totalCount !== null
      ? t("pagination.items", { total: totalCount })
      : t("pagination.unknownItems");

  return (
    <nav className="v2-pagination" aria-label={label}>
      <span className="v2-mono">
        {t("pagination.status", { page, pages: safeTotalPages, total: totalText })}
      </span>
      <div className="v2-pagination__controls">
        <select
          className="v2-select"
          aria-label={t("pagination.pageSize")}
          value={pageSize}
          disabled={loading}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {t("pagination.sizeOption", { size })}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="v2-btn v2-btn--sm"
          disabled={!canPrev}
          onClick={() => onPageChange(page - 1)}
        >
          {t("pagination.previous")}
        </button>
        <button
          type="button"
          className="v2-btn v2-btn--sm"
          disabled={!canNext}
          onClick={() => onPageChange(page + 1)}
        >
          {t("pagination.next")}
        </button>
      </div>
    </nav>
  );
}
