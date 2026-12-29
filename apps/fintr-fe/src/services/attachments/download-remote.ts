import type { AxiosInstance } from "axios";

import { AuthStorage } from "@/lib/auth-storage";
import { getPublicBackendUrl } from "@/lib/public-backend-url";

import {
  listAttachmentsForOwner,
  putLocalAttachment,
} from "./local-store";
import type { RemoteFileAttachment } from "./remote-files";
import { normalizeAttachmentStorageUrl } from "./storage-url";
import type {
  AttachmentOwnerType,
  LocalAttachmentRecord,
} from "./types";

const ATTACHMENTS_DOWNLOAD_PATH = "/attachments/download";
const ATTACHMENT_DOWNLOAD_TIMEOUT_MS = 8_000;

const blobLooksLikeJsonError = (blob: Blob): boolean =>
  blob.type.includes("json") || blob.type.includes("application/problem");

const blobFromProxyResponse = (blob: unknown): Blob | null => {
  if (
    blob instanceof Blob &&
    blob.size > 0 &&
    !blobLooksLikeJsonError(blob)
  ) {
    return blob;
  }

  return null;
};

export async function fetchAttachmentBlob(
  url: string,
  api?: AxiosInstance | null,
): Promise<Blob | null> {
  const storageUrl = normalizeAttachmentStorageUrl(url);
  if (!storageUrl) {
    return null;
  }

  if (api) {
    try {
      const response = await api.get<Blob>(ATTACHMENTS_DOWNLOAD_PATH, {
        params: { url: storageUrl },
        responseType: "blob",
        timeout: ATTACHMENT_DOWNLOAD_TIMEOUT_MS,
      });
      return blobFromProxyResponse(response.data);
    } catch {
      // The attachment proxy can fail while the bucket file is still public.
    }
  }

  try {
    const response = await fetch(storageUrl);
    if (response.ok) {
      const blob = await response.blob();
      if (blob.size > 0 && !blobLooksLikeJsonError(blob)) {
        return blob;
      }
    }
  } catch {
    // Fall through to authenticated proxy below.
  }

  const backendUrl = getPublicBackendUrl() ?? process.env.NEXT_PUBLIC_BE_URL;
  const token = AuthStorage.getAccessToken();
  const spaceCode =
    typeof localStorage === "undefined" ? null : localStorage.getItem("spaceCode");
  if (!backendUrl || !token || !spaceCode) {
    return null;
  }

  try {
    const proxyUrl =
      `${backendUrl.replace(/\/$/, "")}/api/v1/attachments/download`
      + `?url=${encodeURIComponent(storageUrl)}`;
    const response = await fetch(proxyUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Space-Code": spaceCode,
      },
    });
    if (!response.ok) {
      return null;
    }

    const blob = await response.blob();
    if (blob.size > 0 && !blobLooksLikeJsonError(blob)) {
      return blob;
    }
  } catch {
    return null;
  }

  return null;
}

const publicFileCopies = new Map<string, string>();

export async function downloadPublicFileCopy(
  fileUrl: string,
): Promise<string | null> {
  if (!fileUrl || fileUrl.startsWith("blob:")) {
    return null;
  }

  const cached = publicFileCopies.get(fileUrl);
  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(fileUrl);
    if (!response.ok) {
      return null;
    }

    const blob = await response.blob();
    if (blob.size === 0 || blobLooksLikeJsonError(blob)) {
      return null;
    }

    const url = URL.createObjectURL(blob);
    publicFileCopies.set(fileUrl, url);
    return url;
  } catch {
    return null;
  }
}

export async function cacheRemoteFilesForOwner(params: {
  spaceId: string;
  ownerType: AttachmentOwnerType;
  ownerId: string;
  files: RemoteFileAttachment[];
  api?: AxiosInstance | null;
}): Promise<LocalAttachmentRecord[]> {
  const existing = await listAttachmentsForOwner({
    spaceId: params.spaceId,
    ownerType: params.ownerType,
    ownerId: params.ownerId,
  });

  if (existing.length > 0) {
    return existing;
  }

  for (const file of params.files) {
    if (!file.url) {
      continue;
    }

    const blob = await fetchAttachmentBlob(file.url, params.api);
    if (!blob) {
      continue;
    }

    const contentType = file.contentType || blob.type || "application/octet-stream";
    const storedBlob =
      contentType !== blob.type
        ? new Blob([blob], { type: contentType })
        : blob;

    try {
      await putLocalAttachment({
        spaceId: params.spaceId,
        ownerType: params.ownerType,
        ownerId: params.ownerId,
        file: storedBlob,
        filename: file.filename,
        source: "remote_download",
        remoteUrl: normalizeAttachmentStorageUrl(file.url),
        serverFileId: file.id,
      });
    } catch (error) {
      console.warn(
        "[attachments] Failed to store remote file in IndexedDB",
        params.ownerId,
        file.url,
        error,
      );
    }
  }

  return listAttachmentsForOwner({
    spaceId: params.spaceId,
    ownerType: params.ownerType,
    ownerId: params.ownerId,
  });
}

export async function cacheRemoteFilesForOwners(params: {
  spaceId: string;
  ownerType: AttachmentOwnerType;
  ownerIds: string[];
  files: RemoteFileAttachment[];
  api?: AxiosInstance | null;
}): Promise<LocalAttachmentRecord[]> {
  const uniqueIds = [...new Set(params.ownerIds.filter(Boolean))];
  let stored: LocalAttachmentRecord[] = [];

  for (const ownerId of uniqueIds) {
    if (stored.length === 0) {
      stored = await cacheRemoteFilesForOwner({
        spaceId: params.spaceId,
        ownerType: params.ownerType,
        ownerId,
        files: params.files,
        api: params.api,
      });
      continue;
    }

    const existing = await listAttachmentsForOwner({
      spaceId: params.spaceId,
      ownerType: params.ownerType,
      ownerId,
    });
    if (existing.length > 0) {
      continue;
    }

    for (const record of stored) {
      await putLocalAttachment({
        spaceId: params.spaceId,
        ownerType: params.ownerType,
        ownerId,
        file: record.blob,
        filename: record.filename,
        source: record.source,
        remoteUrl: record.remoteUrl,
        serverFileId: record.serverFileId,
      });
    }
  }

  return stored;
}
