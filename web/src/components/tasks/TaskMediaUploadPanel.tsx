import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowDown,
  faArrowUp,
  faArrowUpFromBracket,
  faClosedCaptioning,
  faFilm,
  faTrashCan,
  faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  cancelMediaUpload,
  classifyUploadFileRole,
  commitMediaUpload,
  createMediaUploadSession,
  describeMediaUploadError,
  uploadMediaChunk,
  type CommitMediaUploadResult,
  type CreateMediaUploadFileInput,
} from "../../services/mediaUpload";
import { formatBytes, type DashboardTask } from "../../utils";
import { StatusBadge } from "../common/StatusBadge";

export interface TaskMediaUploadPanelProps {
  readonly task: DashboardTask;
  readonly onUploaded: (result: CommitMediaUploadResult) => void | Promise<void>;
  readonly onCancel?: () => void;
  readonly onNotify?: (tone: "tone-success" | "tone-danger", message: string) => void;
  readonly onBusyChange?: (busy: boolean) => void;
}

interface QueuedUploadItem {
  readonly key: string;
  readonly file: File;
  readonly role: "MAIN" | "SUBTITLE";
}

function compareNaturalNames(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function TaskMediaUploadPanel({
  task,
  onUploaded,
  onCancel,
  onNotify,
  onBusyChange,
}: Readonly<TaskMediaUploadPanelProps>) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeSessionRef = useRef<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const [mainFiles, setMainFiles] = useState<QueuedUploadItem[]>([]);
  const [subtitleFiles, setSubtitleFiles] = useState<QueuedUploadItem[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [currentFileName, setCurrentFileName] = useState("");

  const allItems = [...mainFiles, ...subtitleFiles];
  const totalBytes = allItems.reduce((sum, item) => sum + item.file.size, 0);
  const progressPercent =
    totalBytes > 0 ? Math.min(100, Math.round((uploadedBytes / totalBytes) * 100)) : 0;
  const hasExistingTorrent = Boolean(task.torrentHash?.trim());
  const busy = uploading || committing;

  const setBusy = (next: boolean) => {
    onBusyChange?.(next);
  };

  const addSelectedFiles = (fileList: FileList | File[]) => {
    if (busy) return;
    const addedMains: QueuedUploadItem[] = [];
    const addedSubs: QueuedUploadItem[] = [];
    const rejected: string[] = [];
    const existingKeys = new Set(allItems.map((item) => item.key));
    for (const file of Array.from(fileList)) {
      if (file.size <= 0) {
        rejected.push(file.name);
        continue;
      }
      const role = classifyUploadFileRole(file.name);
      if (!role) {
        rejected.push(file.name);
        continue;
      }
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      if (role === "MAIN") addedMains.push({ key, file, role });
      else addedSubs.push({ key, file, role });
    }
    if (rejected.length > 0) {
      onNotify?.("tone-danger", t("taskUpload.rejectedFiles", { names: rejected.join(", ") }));
    }
    if (addedMains.length > 0) {
      addedMains.sort((a, b) => compareNaturalNames(a.file.name, b.file.name));
      setMainFiles((prev) => [...prev, ...addedMains]);
    }
    if (addedSubs.length > 0) {
      addedSubs.sort((a, b) => compareNaturalNames(a.file.name, b.file.name));
      setSubtitleFiles((prev) => [...prev, ...addedSubs]);
    }
  };

  const moveMainFile = (index: number, delta: -1 | 1) => {
    if (busy) return;
    const target = index + delta;
    if (target < 0 || target >= mainFiles.length) return;
    setMainFiles((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleCancelUpload = async () => {
    abortRef.current?.abort();
    const sessionId = activeSessionRef.current;
    activeSessionRef.current = null;
    if (sessionId) {
      await cancelMediaUpload(task.id, sessionId).catch(() => undefined);
    }
    if (mounted.current) {
      setUploading(false);
      setCommitting(false);
      setUploadedBytes(0);
      setCurrentFileName("");
      setBusy(false);
    }
  };

  const handleStartUpload = async () => {
    if (busy || mainFiles.length === 0) return;
    const controller = new AbortController();
    abortRef.current = controller;
    activeSessionRef.current = null;
    setUploading(true);
    setCommitting(false);
    setUploadedBytes(0);
    setBusy(true);

    const orderedItems = [...mainFiles, ...subtitleFiles];
    const requestFiles: CreateMediaUploadFileInput[] = orderedItems.map((item, idx) => ({
      name: item.file.name,
      size: item.file.size,
      role: item.role,
      partOrder: item.role === "MAIN" ? idx + 1 : 0,
    }));

    try {
      const session = await createMediaUploadSession(
        task.id,
        task.revision ?? 0,
        requestFiles,
        controller.signal,
      );
      activeSessionRef.current = session.sessionId;
      const chunkSize = Math.max(1024 * 1024, session.chunkSize || 16 * 1024 * 1024);
      let completedBytes = 0;

      for (let i = 0; i < orderedItems.length; i++) {
        const item = orderedItems[i];
        if (mounted.current) setCurrentFileName(item.file.name);
        let offset = 0;
        while (offset < item.file.size) {
          if (controller.signal.aborted) {
            throw new DOMException("Upload aborted", "AbortError");
          }
          const nextEnd = Math.min(item.file.size, offset + chunkSize);
          const chunk = item.file.slice(offset, nextEnd);
          await uploadMediaChunk(
            task.id,
            session.sessionId,
            i,
            chunk,
            offset,
            item.file.size,
            controller.signal,
          );
          offset = nextEnd;
          if (mounted.current) {
            setUploadedBytes(completedBytes + offset);
          }
        }
        completedBytes += item.file.size;
      }

      if (mounted.current) {
        setUploading(false);
        setCommitting(true);
        setCurrentFileName("");
      }
      const result = await commitMediaUpload(task.id, session.sessionId, controller.signal);
      activeSessionRef.current = null;
      onNotify?.("tone-success", t("taskUpload.committed", { code: task.code }));
      await onUploaded(result);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      const sessionId = activeSessionRef.current;
      activeSessionRef.current = null;
      if (sessionId) {
        await cancelMediaUpload(task.id, sessionId).catch(() => undefined);
      }
      const message = describeMediaUploadError(error);
      onNotify?.("tone-danger", message);
    } finally {
      abortRef.current = null;
      if (mounted.current) {
        setUploading(false);
        setCommitting(false);
        setBusy(false);
      }
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (event.dataTransfer.files?.length) {
      addSelectedFiles(event.dataTransfer.files);
    }
  };

  return (
    <div className="v2-upload-dialog" aria-label={t("taskUpload.title")}>
      <p className="v2-upload-dialog__intro">{t("taskUpload.intro", { code: task.code })}</p>

      {hasExistingTorrent ? (
        <div className="v2-action-notice v2-action-notice--warning" role="note">
          <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
          <span>{t("taskUpload.cleanupNotice")}</span>
        </div>
      ) : null}

      <div
        className={`v2-dropzone${dragActive ? " is-dragging" : ""}${busy ? " is-disabled" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={onDrop}
      >
        <div className="v2-dropzone__icon" aria-hidden="true">
          <FontAwesomeIcon icon={faArrowUpFromBracket} />
        </div>
        <div className="v2-dropzone__copy">{t("taskUpload.dropHint")}</div>
        <button
          type="button"
          className="v2-btn"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          <FontAwesomeIcon icon={faArrowUpFromBracket} aria-hidden="true" />
          <span>{t("taskUpload.pickFiles")}</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          disabled={busy}
          accept=".mp4,.mkv,.avi,.wmv,.mov,.ts,.m2ts,.webm,.mpeg,.mpg,.m4v,.iso,.rmvb,.srt,.ass,.ssa,.vtt,.sub,.idx,.sup,.smi"
          aria-label={t("taskUpload.pickFiles")}
          onChange={(event) => {
            if (event.currentTarget.files?.length) {
              addSelectedFiles(event.currentTarget.files);
            }
            event.currentTarget.value = "";
          }}
        />
      </div>

      {mainFiles.length > 0 ? (
        <section className="v2-upload-section">
          <div className="v2-upload-section__head">
            <div className="v2-upload-section__title">
              <FontAwesomeIcon icon={faFilm} aria-hidden="true" />
              <h4>{t("taskUpload.mainVideosTitle", { count: mainFiles.length })}</h4>
            </div>
            {mainFiles.length > 1 ? (
              <span className="v2-upload-section__hint">{t("taskUpload.mergeOrderHint")}</span>
            ) : null}
          </div>
          <ul className="v2-upload-list">
            {mainFiles.map((item, idx) => (
              <li key={item.key} className="v2-upload-item">
                <div className="v2-upload-item__meta">
                  <StatusBadge
                    label={
                      mainFiles.length > 1
                        ? t("taskUpload.partBadge", { part: idx + 1 })
                        : t("mediaFiles.kinds.MAIN")
                    }
                    tone="accent"
                  />
                  <span className="v2-upload-item__name" title={item.file.name}>
                    {item.file.name}
                  </span>
                  <span className="v2-upload-item__size v2-mono">
                    {formatBytes(item.file.size)}
                  </span>
                </div>
                <div className="v2-upload-item__actions">
                  {mainFiles.length > 1 ? (
                    <>
                      <button
                        type="button"
                        className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                        disabled={busy || idx === 0}
                        aria-label={t("mediaFiles.moveUp", { file: item.file.name })}
                        title={t("mediaFiles.moveUp", { file: item.file.name })}
                        onClick={() => moveMainFile(idx, -1)}
                      >
                        <FontAwesomeIcon icon={faArrowUp} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                        disabled={busy || idx === mainFiles.length - 1}
                        aria-label={t("mediaFiles.moveDown", { file: item.file.name })}
                        title={t("mediaFiles.moveDown", { file: item.file.name })}
                        onClick={() => moveMainFile(idx, 1)}
                      >
                        <FontAwesomeIcon icon={faArrowDown} aria-hidden="true" />
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                    disabled={busy}
                    aria-label={t("taskUpload.removeFile", { file: item.file.name })}
                    title={t("taskUpload.removeFile", { file: item.file.name })}
                    onClick={() => setMainFiles((prev) => prev.filter((x) => x.key !== item.key))}
                  >
                    <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {subtitleFiles.length > 0 ? (
        <section className="v2-upload-section">
          <div className="v2-upload-section__head">
            <div className="v2-upload-section__title">
              <FontAwesomeIcon icon={faClosedCaptioning} aria-hidden="true" />
              <h4>{t("taskUpload.subtitlesTitle", { count: subtitleFiles.length })}</h4>
            </div>
          </div>
          <ul className="v2-upload-list">
            {subtitleFiles.map((item) => (
              <li key={item.key} className="v2-upload-item">
                <div className="v2-upload-item__meta">
                  <StatusBadge label={t("mediaFiles.kinds.SUBTITLE")} tone="neutral" />
                  <span className="v2-upload-item__name" title={item.file.name}>
                    {item.file.name}
                  </span>
                  <span className="v2-upload-item__size v2-mono">
                    {formatBytes(item.file.size)}
                  </span>
                </div>
                <div className="v2-upload-item__actions">
                  <button
                    type="button"
                    className="v2-btn v2-btn--ghost v2-btn--sm v2-btn--icon"
                    disabled={busy}
                    aria-label={t("taskUpload.removeFile", { file: item.file.name })}
                    title={t("taskUpload.removeFile", { file: item.file.name })}
                    onClick={() =>
                      setSubtitleFiles((prev) => prev.filter((x) => x.key !== item.key))
                    }
                  >
                    <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {busy ? (
        <div className="v2-upload-progress" role="status" aria-live="polite">
          <div className="v2-upload-progress__head">
            <span className="v2-upload-progress__file">
              {committing
                ? t("taskUpload.committing")
                : t("taskUpload.uploadingFile", { file: currentFileName })}
            </span>
            <span className="v2-mono">
              {progressPercent}% · {formatBytes(uploadedBytes)} / {formatBytes(totalBytes)}
            </span>
          </div>
          <div
            className="v2-progress"
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="v2-progress__fill" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      ) : null}

      <div className="v2-upload-footer">
        <span className="v2-mono v2-upload-footer__summary">
          {t("taskUpload.summary", { count: allItems.length, size: formatBytes(totalBytes) })}
        </span>
        <div className="v2-upload-footer__actions">
          {busy ? (
            <button type="button" className="v2-btn" onClick={() => void handleCancelUpload()}>
              {t("taskUpload.cancelUpload")}
            </button>
          ) : onCancel ? (
            <button type="button" className="v2-btn" onClick={onCancel}>
              {t("common.cancel")}
            </button>
          ) : null}
          <button
            type="button"
            className="v2-btn v2-btn--primary"
            disabled={busy || mainFiles.length === 0}
            aria-busy={busy}
            onClick={() => void handleStartUpload()}
          >
            {t(
              committing
                ? "taskUpload.committing"
                : uploading
                  ? "taskUpload.uploading"
                  : "taskUpload.submit",
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
