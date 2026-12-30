import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  clearDriveAccessToken,
  connectGoogleDrive,
  getDriveAccessToken,
} from '../lib/firebase';
import {
  createDriveFolder,
  DRIVE_FOLDER_MIME,
  DriveApiError,
  formatDriveFileSize,
  getDriveTypeLabel,
  listDriveFiles,
  listRecentDriveActivity,
  renameDriveFile,
  trashDriveFile,
  uploadDriveFile,
  type DriveActivityEntry,
  type DriveFileItem,
} from '../lib/driveService';
import { GoogleSignInMark } from './GmailConfirmModal';

interface GoogleDriveVaultProps {
  title?: string;
  subtitle?: string;
  exportCsvLabel?: string;
  buildExportCsv?: () => { filename: string; content: string };
}

interface FolderCrumb {
  id: string;
  name: string;
}

export const GoogleDriveVault: React.FC<GoogleDriveVaultProps> = ({
  title = 'Google Drive Document Vault',
  subtitle = 'Store KYC documents, brokerage statements, CSV exports, and compliance records directly in your Google Drive.',
  exportCsvLabel,
  buildExportCsv,
}) => {
  const [accessToken, setAccessToken] = useState<string | null>(() => getDriveAccessToken());
  const [connecting, setConnecting] = useState(false);
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [panelTab, setPanelTab] = useState<'files' | 'activity'>('files');

  const [folderStack, setFolderStack] = useState<FolderCrumb[]>([{ id: 'root', name: 'My Drive' }]);
  const currentFolder = folderStack[folderStack.length - 1];

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'folders' | 'docs' | 'images' | 'sheets'>('all');

  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [activities, setActivities] = useState<DriveActivityEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [activityLoading, setActivityLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Explicit confirmation modals for mutating / destructive operations
  const [renameTarget, setRenameTarget] = useState<DriveFileItem | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DriveFileItem | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleApiError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof DriveApiError && err.status === 401) {
      clearDriveAccessToken();
      setAccessToken(null);
      setNeedsReauth(true);
      setErrorMsg('Your Google Drive session expired. Please reconnect to continue.');
      return;
    }
    setErrorMsg(err instanceof Error ? err.message : fallback);
  }, []);

  const fetchFiles = useCallback(
    async (token: string, folderId: string, search: string, cat: typeof category) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const list = await listDriveFiles(token, {
          folderId,
          search,
          category: cat,
        });
        setFiles(list);
        setNeedsReauth(false);
      } catch (err) {
        handleApiError(err, 'Unable to load Google Drive files.');
      } finally {
        setLoading(false);
      }
    },
    [handleApiError]
  );

  const fetchActivity = useCallback(
    async (token: string) => {
      setActivityLoading(true);
      setErrorMsg(null);
      try {
        const items = await listRecentDriveActivity(token);
        setActivities(items);
      } catch (err) {
        handleApiError(err, 'Unable to load recent Drive activity.');
      } finally {
        setActivityLoading(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (!accessToken) return;
    if (panelTab === 'files') {
      void fetchFiles(accessToken, currentFolder.id, searchQuery, category);
    } else {
      void fetchActivity(accessToken);
    }
  }, [accessToken, panelTab, currentFolder.id, searchQuery, category, fetchFiles, fetchActivity]);

  const handleConnect = async () => {
    setConnecting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { user, accessToken: nextToken } = await connectGoogleDrive();
      setAccessToken(nextToken);
      setConnectedEmail(user.email ?? null);
      setNeedsReauth(false);
      setFolderStack([{ id: 'root', name: 'My Drive' }]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Google Drive connection was cancelled or blocked. Allow pop-ups and try again.'
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearDriveAccessToken();
    setAccessToken(null);
    setConnectedEmail(null);
    setFiles([]);
    setActivities([]);
    setSuccessMsg(null);
    setErrorMsg(null);
    setNeedsReauth(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !accessToken) return;
    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg('Please select a file smaller than 25 MB.');
      return;
    }

    setBusyAction(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const uploaded = await uploadDriveFile(
        accessToken,
        file,
        file.name,
        file.type || 'application/octet-stream',
        currentFolder.id
      );
      setSuccessMsg(`Uploaded "${uploaded.name}" to ${currentFolder.name}.`);
      await fetchFiles(accessToken, currentFolder.id, searchQuery, category);
    } catch (err) {
      handleApiError(err, 'Unable to upload file to Google Drive.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !newFolderName.trim()) return;
    setBusyAction(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const folder = await createDriveFolder(accessToken, newFolderName, currentFolder.id);
      setNewFolderName('');
      setNewFolderOpen(false);
      setSuccessMsg(`Created folder "${folder.name}".`);
      await fetchFiles(accessToken, currentFolder.id, searchQuery, category);
    } catch (err) {
      handleApiError(err, 'Unable to create folder in Google Drive.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleExportCsvToDrive = async () => {
    if (!accessToken || !buildExportCsv) return;
    setBusyAction(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { filename, content } = buildExportCsv();
      const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
      const created = await uploadDriveFile(
        accessToken,
        blob,
        filename,
        'text/csv',
        currentFolder.id
      );
      setSuccessMsg(`Exported "${created.name}" directly to Google Drive.`);
      await fetchFiles(accessToken, currentFolder.id, searchQuery, category);
    } catch (err) {
      handleApiError(err, 'Unable to export CSV to Google Drive.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !renameTarget || !renameDraft.trim()) return;
    setBusyAction(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await renameDriveFile(accessToken, renameTarget.id, renameDraft);
      setSuccessMsg(`Renamed to "${updated.name}".`);
      setRenameTarget(null);
      setRenameDraft('');
      await fetchFiles(accessToken, currentFolder.id, searchQuery, category);
    } catch (err) {
      handleApiError(err, 'Unable to rename file in Google Drive.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!accessToken || !deleteTarget) return;
    setBusyAction(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await trashDriveFile(accessToken, deleteTarget.id);
      setSuccessMsg(`Moved "${deleteTarget.name}" to Google Drive Trash.`);
      setDeleteTarget(null);
      await fetchFiles(accessToken, currentFolder.id, searchQuery, category);
    } catch (err) {
      handleApiError(err, 'Unable to move file to trash.');
    } finally {
      setBusyAction(false);
    }
  };

  if (!accessToken) {
    return (
      <section className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-10 text-center space-y-5">
        <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
          <HardDrive className="w-6 h-6 text-amber-500" />
        </div>
        <div className="space-y-2 max-w-lg mx-auto">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {subtitle} Connect your Google account to browse, upload, organize, export CSV snapshots, and manage files with your explicit permission.
          </p>
        </div>

        {(errorMsg || needsReauth) && (
          <div className="max-w-md mx-auto p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg || 'Your Google Drive session expired. Reconnect below.'}
          </div>
        )}

        <div className="flex flex-col items-center gap-3 pt-1">
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="inline-flex items-center justify-center gap-3 px-6 py-3 rounded-lg bg-white text-slate-900 border border-slate-300 hover:bg-slate-50 shadow-sm text-sm font-medium transition-colors disabled:opacity-60"
          >
            <GoogleSignInMark />
            <span>{connecting ? 'Connecting Google Drive...' : 'Sign in with Google'}</span>
          </button>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Access tokens stay strictly in memory for this session and are cleared on sign-out.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5 text-amber-500" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Connected to Google Drive{connectedEmail ? ` · ${connectedEmail}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
            <button
              type="button"
              onClick={() => setPanelTab('files')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                panelTab === 'files'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Files
            </button>
            <button
              type="button"
              onClick={() => setPanelTab('activity')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                panelTab === 'activity'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Activity</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleDisconnect}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Disconnect</span>
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="mx-5 sm:mx-6 mt-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} aria-label="Dismiss message">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="mx-5 sm:mx-6 mt-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void fetchFiles(accessToken, currentFolder.id, searchQuery, category)}
            className="font-semibold underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {panelTab === 'files' ? (
        <>
          {/* Action Toolbar */}
          <div className="p-5 sm:px-6 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Breadcrumbs */}
              <div className="flex flex-wrap items-center gap-1 text-xs font-medium">
                {folderStack.map((crumb, idx) => (
                  <React.Fragment key={crumb.id}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                    <button
                      type="button"
                      onClick={() => {
                        setFolderStack((prev) => prev.slice(0, idx + 1));
                        setSearchInput('');
                        setSearchQuery('');
                      }}
                      className={
                        idx === folderStack.length - 1
                          ? 'text-slate-900 dark:text-slate-100 font-semibold'
                          : 'text-slate-500 dark:text-slate-400 hover:text-amber-500'
                      }
                    >
                      {crumb.name}
                    </button>
                  </React.Fragment>
                ))}
              </div>

              {/* Upload / Folder / Export / Refresh */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => void handleFileUpload(e)}
                />
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload File</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => setNewFolderOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>New Folder</span>
                </button>
                {buildExportCsv && exportCsvLabel && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleExportCsvToDrive()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{exportCsvLabel}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void fetchFiles(accessToken, currentFolder.id, searchQuery, category)}
                  aria-label="Refresh Drive files"
                  className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {newFolderOpen && (
              <form
                onSubmit={(e) => void handleCreateFolder(e)}
                className="flex flex-wrap items-center gap-2 pt-2"
              >
                <input
                  type="text"
                  maxLength={120}
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Enter new folder name..."
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={busyAction || !newFolderName.trim()}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-50"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewFolderOpen(false);
                    setNewFolderName('');
                  }}
                  className="px-3 py-2 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              </form>
            )}

            {/* Search + Type Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearchQuery(searchInput);
                }}
                className="relative flex-1 min-w-[220px] max-w-sm"
              >
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search Drive files..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
              </form>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'folders', label: 'Folders' },
                    { id: 'docs', label: 'Docs & PDF' },
                    { id: 'sheets', label: 'Sheets & CSV' },
                    { id: 'images', label: 'Images' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategory(item.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      category === item.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Files List */}
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No files found here
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {searchQuery
                  ? `No Google Drive items matched "${searchQuery}".`
                  : 'Upload a file, create a folder, or export a CSV snapshot to this folder.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5 font-medium">Name</th>
                    <th className="py-3 px-5 font-medium hidden sm:table-cell">Type</th>
                    <th className="py-3 px-5 font-medium text-right hidden md:table-cell">Size</th>
                    <th className="py-3 px-5 font-medium text-right hidden lg:table-cell">Modified</th>
                    <th className="py-3 px-5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                  {files.map((item) => {
                    const isFolder = item.mimeType === DRIVE_FOLDER_MIME;
                    const isImage = item.mimeType.startsWith('image/');
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-5">
                          <button
                            type="button"
                            onClick={() => {
                              if (isFolder) {
                                setFolderStack((prev) => [...prev, { id: item.id, name: item.name }]);
                                setSearchInput('');
                                setSearchQuery('');
                              } else if (item.webViewLink) {
                                const link = document.createElement('a');
                                link.href = item.webViewLink;
                                link.target = '_blank';
                                link.rel = 'noopener noreferrer';
                                link.click();
                              }
                            }}
                            className="inline-flex items-center gap-2.5 text-left font-medium text-slate-900 dark:text-slate-100 hover:text-amber-600 dark:hover:text-amber-400"
                          >
                            {isFolder ? (
                              <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                            ) : isImage ? (
                              <ImageIcon className="w-4 h-4 text-sky-500 shrink-0" />
                            ) : (
                              <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate max-w-[260px] sm:max-w-[340px]">
                              {item.name}
                            </span>
                          </button>
                        </td>
                        <td className="py-3 px-5 text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                          {getDriveTypeLabel(item.mimeType)}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden md:table-cell">
                          {isFolder ? '—' : formatDriveFileSize(item.size)}
                        </td>
                        <td className="py-3 px-5 text-right text-slate-500 dark:text-slate-400 hidden lg:table-cell">
                          {item.modifiedTime
                            ? new Date(item.modifiedTime).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })
                            : '—'}
                        </td>
                        <td className="py-3 px-5">
                          <div className="flex items-center justify-end gap-1.5">
                            {item.webViewLink && (
                              <a
                                href={item.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open ${item.name} in Google Drive`}
                                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-500"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRenameTarget(item);
                                setRenameDraft(item.name);
                              }}
                              aria-label={`Rename ${item.name}`}
                              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-500"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              aria-label={`Move ${item.name} to trash`}
                              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <div className="p-5 sm:p-6">
          {activityLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-9 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : activities.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No recent Google Drive activity returned for this account.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {activities.map((act) => (
                <li key={act.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {act.actionLabel}
                    </span>{' '}
                    <span className="text-slate-600 dark:text-slate-400">· {act.targetName}</span>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {act.timestamp ? new Date(act.timestamp).toLocaleString('en-US') : '—'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Rename Confirmation Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleConfirmRename(e)}
            className="w-full max-w-md bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Rename Google Drive Item?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Confirm the new name for <strong>{renameTarget.name}</strong> in your Google Drive.
            </p>
            <input
              type="text"
              maxLength={160}
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRenameTarget(null);
                  setRenameDraft('');
                }}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction || !renameDraft.trim()}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50"
              >
                {busyAction ? 'Renaming...' : 'Confirm Rename'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move to Trash Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Move File to Google Drive Trash?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Are you sure you want to move <strong>{deleteTarget.name}</strong> to your Google Drive Trash? You can restore it from Drive Trash if needed.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50"
              >
                {busyAction ? 'Moving...' : 'Move to Trash'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
