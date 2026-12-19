import i18n from "../i18n/i18n";

export type MediaUploadFileRole = "MAIN" | "SUBTITLE";

export interface CreateMediaUploadFileInput {
  name: string;
  size: number;
  role: MediaUploadFileRole;
  partOrder: number;
}

export interface MediaUploadFileState {
  index: number;
  name: string;
  role: MediaUploadFileRole;
  partOrder: number;
  size: number;
  receivedBytes: number;
  relPath: string;
  completed: boolean;
}

export interface MediaUploadSession {
  sessionId: string;
  taskId: string;
  expectedRevision: number;
  chunkSize: number;
  createdAt: string;
  updatedAt: string;
  files: MediaUploadFileState[];
}

export interface CommitMediaUploadResult {
  id: string;
  stage: string;
  stageStatus: string;
  revision: number;
  sourcingMode: string;
  restartPending: boolean;
}

const VIDEO_EXTENSIONS = new Set([".mp4", ".mkv", ".avi", ".wmv", ".mov", ".ts", ".m2ts", ".webm", ".mpeg", ".mpg", ".m4v", ".iso", ".rmvb"]);
const SUBTITLE_EXTENSIONS = new Set([".srt", ".ass", ".ssa", ".vtt", ".sub", ".idx", ".sup", ".smi"]);

function fileExtension(name: string) {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx).toLowerCase() : "";
}

export function classifyUploadFileRole(name: string): MediaUploadFileRole | null {
  const ext = fileExtension(name);
  if (VIDEO_EXTENSIONS.has(ext)) return "MAIN";
  if (SUBTITLE_EXTENSIONS.has(ext)) return "SUBTITLE";
  return null;
}

export class MediaUploadApiError extends Error {
  code: string;
  correlationId?: string;
  status: number;

  constructor(code: string, message: string, status: number, correlationId?: string) {
    super(message);
    this.code = code;
    this.status = status;
    this.correlationId = correlationId;
  }
}

export function describeMediaUploadError(error: unknown): string {
  if (error instanceof MediaUploadApiError) {
    const key = i18n.exists(`errors.backend.${error.code}`)
      ? `errors.backend.${error.code}`
      : i18n.exists(`errorExtra.${error.code}`)
        ? `errorExtra.${error.code}`
        : "";
    const translated = key ? i18n.t(key) : error.message || i18n.t("errors.unknown");
    return error.correlationId
      ? `${translated} (${i18n.t("errorCorrelation", { id: error.correlationId })})`
      : translated;
  }
  if (error instanceof Error && error.message) {
    return i18n.t("errors.network", { message: error.message });
  }
  return i18n.t("errors.unknown");
}

async function parseErrorResponse(response: Response): Promise<MediaUploadApiError> {
  try {
    const data = (await response.json()) as { code?: string; message?: string; correlationId?: string; error?: string };
    const code = data.code || data.error || "INTERNAL_ERROR";
    return new MediaUploadApiError(code, data.message || code, response.status, data.correlationId);
  } catch {
    return new MediaUploadApiError("INTERNAL_ERROR", response.statusText || "HTTP error", response.status);
  }
}

export async function createMediaUploadSession(
  taskId: string,
  expectedRevision: number,
  files: CreateMediaUploadFileInput[],
  signal?: AbortSignal
): Promise<MediaUploadSession> {
  const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/media-uploads`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedRevision, files }),
    signal
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return (await response.json()) as MediaUploadSession;
}

export async function uploadMediaChunk(
  taskId: string,
  sessionId: string,
  fileIndex: number,
  chunk: Blob,
  start: number,
  total: number,
  signal?: AbortSignal
): Promise<MediaUploadFileState> {
  const end = start + chunk.size - 1;
  const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/media-uploads/${encodeURIComponent(sessionId)}/files/${fileIndex}`, {
    method: "PUT",
    credentials: "include",
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Range": `bytes ${start}-${end}/${total}`
    },
    body: chunk,
    signal
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return (await response.json()) as MediaUploadFileState;
}

export async function commitMediaUpload(
  taskId: string,
  sessionId: string,
  signal?: AbortSignal
): Promise<CommitMediaUploadResult> {
  const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/media-uploads/${encodeURIComponent(sessionId)}/commit`, {
    method: "POST",
    credentials: "include",
    signal
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return (await response.json()) as CommitMediaUploadResult;
}

export async function cancelMediaUpload(taskId: string, sessionId: string): Promise<void> {
  const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/media-uploads/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
    credentials: "include"
  });
  if (!response.ok && response.status !== 404) {
    throw await parseErrorResponse(response);
  }
}
