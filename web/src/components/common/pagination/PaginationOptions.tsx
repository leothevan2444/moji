import { type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { PAGE_SIZE_OPTIONS } from "../../../constants";
import { AnchoredPopover } from "../AnchoredPopover";

interface Props {
  id: string;
  showEdges: boolean;
  anchor: RefObject<HTMLButtonElement | null>;
  pageSize: number;
  disabled: boolean;
  firstDisabled: boolean;
  lastDisabled: boolean;
  onPageSizeChange: (size: number) => void;
  onFirst: () => void;
  onLast: () => void;
  onClose: (restoreFocus: boolean) => void;
}

export function PaginationOptions({
  id,
  showEdges,
  anchor,
  pageSize,
  disabled,
  firstDisabled,
  lastDisabled,
  onPageSizeChange,
  onFirst,
  onLast,
  onClose
}: Props) {
  const { t } = useTranslation();

  return (
    <AnchoredPopover
      id={id}
      anchor={anchor}
      className="pagination-options"
      ariaLabel={t("pagination.options")}
      onClose={onClose}
    >
      <label>
        {t("pagination.pageSize")}
        <select
          aria-label={t("pagination.pageSize")}
          value={pageSize}
          disabled={disabled}
          onChange={(event) => {
            onPageSizeChange(Number(event.target.value));
            onClose(true);
          }}
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {t("pagination.sizeOption", { size })}
            </option>
          ))}
        </select>
      </label>
      {showEdges ? (
        <div className="pagination-options__actions">
          <button
            type="button"
            className="ghost-button"
            disabled={firstDisabled}
            onClick={() => {
              onFirst();
              onClose(true);
            }}
          >
            {t("pagination.first")}
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={lastDisabled}
            onClick={() => {
              onLast();
              onClose(true);
            }}
          >
            {t("pagination.last")}
          </button>
        </div>
      ) : null}
    </AnchoredPopover>
  );
}
