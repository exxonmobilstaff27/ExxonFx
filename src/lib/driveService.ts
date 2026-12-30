export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  parents?: string[];
  trashed?: boolean;
}

export interface DriveActivityEntry {
  id: string;
  timestamp: string;
  actionLabel: string;
  targetName: string;
}

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

export class DriveApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function authHeaders(accessToken: string, extra?: Record<string, string>): Record<string, string> {
  return {
    Authorization: `Bearer ${accessToken}`,
    ...extra,
  };
}

async function parseDriveError(res: Response, fallback: string): Promise<DriveApiError> {
  let detail = fallback;
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    if (body?.error?.message) detail = body.error.message;
  } catch {
    // Keep fallback message
  }
  return new DriveApiError(detail, res.status);
}

export function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function listDriveFiles(
  accessToken: string,
  options: {
    folderId?: string;
    search?: string;
    category?: 'all' | 'folders' | 'docs' | 'images' | 'sheets';
    pageSize?: number;
  } = {}
): Promise<DriveFileItem[]> {
  const { folderId = 'root', search = '', category = 'all', pageSize = 40 } = options;
  const clauses: string[] = ['trashed = false'];

  if (search.trim()) {
    clauses.push(`name contains '${escapeDriveQueryValue(search.trim())}'`);
  } else {
    clauses.push(`'${escapeDriveQueryValue(folderId)}' in parents`);
  }

  if (category === 'folders') {
    clauses.push(`mimeType = '${DRIVE_FOLDER_MIME}'`);
  } else if (category === 'docs') {
    clauses.push(
      `(mimeType = 'application/pdf' or mimeType = 'application/vnd.google-apps.document' or mimeType = 'text/plain' or mimeType contains 'word')`
    );
  } else if (category === 'images') {
    clauses.push(`mimeType contains 'image/'`);
  } else if (category === 'sheets') {
    clauses.push(
      `(mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'text/csv' or mimeType contains 'spreadsheet')`
    );
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(pageSize),
    orderBy: 'folder,modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,parents,trashed)',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: authHeaders(accessToken),
  });
  if (!res.ok) {
    throw await parseDriveError(res, 'Unable to load files from Google Drive.');
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentId = 'root'
): Promise<DriveFileItem> {
  const cleanName = name.trim().slice(0, 120);
  if (!cleanName) throw new DriveApiError('Folder name cannot be empty.', 400);

  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,modifiedTime,webViewLink,parents',
    {
      method: 'POST',
      headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        name: cleanName,
        mimeType: DRIVE_FOLDER_MIME,
        parents: parentId ? [parentId] : undefined,
      }),
    }
  );
  if (!res.ok) {
    throw await parseDriveError(res, 'Unable to create folder in Google Drive.');
  }
  return (await res.json()) as DriveFileItem;
}

export async function uploadDriveFile(
  accessToken: string,
  file: File | Blob,
  fileName: string,
  mimeType: string,
  parentId = 'root'
): Promise<DriveFileItem> {
  const cleanName = fileName.trim().slice(0, 160) || 'untitled';
  const metadata = {
    name: cleanName,
    parents: parentId ? [parentId] : undefined,
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file, cleanName);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents',
    {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: form,
    }
  );
  if (!res.ok) {
    throw await parseDriveError(res, `Unable to upload "${cleanName}" to Google Drive.`);
  }
  // Ensure mimeType is referenced cleanly if needed by future callers
  void mimeType;
  return (await res.json()) as DriveFileItem;
}

export async function renameDriveFile(
  accessToken: string,
  fileId: string,
  newName: string
): Promise<DriveFileItem> {
  const cleanName = newName.trim().slice(0, 160);
  if (!cleanName) throw new DriveApiError('File name cannot be empty.', 400);

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    {
      method: 'PATCH',
      headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: cleanName }),
    }
  );
  if (!res.ok) {
    throw await parseDriveError(res, 'Unable to rename file in Google Drive.');
  }
  return (await res.json()) as DriveFileItem;
}

export async function trashDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'PATCH',
      headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ trashed: true }),
    }
  );
  if (!res.ok) {
    throw await parseDriveError(res, 'Unable to move file to trash in Google Drive.');
  }
}

export async function listRecentDriveActivity(
  accessToken: string
): Promise<DriveActivityEntry[]> {
  const res = await fetch('https://driveactivity.googleapis.com/v2/activity:query', {
    method: 'POST',
    headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ pageSize: 15 }),
  });
  if (!res.ok) {
    throw await parseDriveError(res, 'Unable to load recent Google Drive activity.');
  }
  const data = (await res.json()) as {
    activities?: Array<{
      timestamp?: string;
      timeRange?: { endTime?: string };
      primaryActionDetail?: Record<string, unknown>;
      targets?: Array<{ driveItem?: { title?: string } }>;
    }>;
  };
  return (data.activities ?? []).map((act, idx) => {
    const actionKey = Object.keys(act.primaryActionDetail ?? {})[0] ?? 'updated';
    const actionLabel = actionKey
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (c) => c.toUpperCase());
    const targetName = act.targets?.[0]?.driveItem?.title ?? 'Drive item';
    return {
      id: `act_${idx}_${act.timestamp ?? ''}`,
      timestamp: act.timestamp ?? act.timeRange?.endTime ?? '',
      actionLabel,
      targetName,
    };
  });
}

export function formatDriveFileSize(sizeStr?: string): string {
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function getDriveTypeLabel(mimeType: string): string {
  if (mimeType === DRIVE_FOLDER_MIME) return 'Folder';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Doc';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheet';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'Google Slides';
  if (mimeType === 'text/csv') return 'CSV';
  if (mimeType.startsWith('image/')) return 'Image';
  if (mimeType.startsWith('video/')) return 'Video';
  if (mimeType.startsWith('text/')) return 'Text';
  return 'File';
}
