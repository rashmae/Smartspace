import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookingAttachment } from '../types';
import {
  fetchBookingAttachmentBlobUrl,
  formatFileSize,
} from '../lib/storageService';
import {
  FileText,
  Image as ImageIcon,
  Eye,
  Download,
  Lock,
  AlertCircle,
  Loader2,
  X,
  Paperclip,
} from 'lucide-react';

interface BookingAttachmentsListProps {
  attachments?: BookingAttachment[];
  canView: boolean;
  compact?: boolean;
}

export const BookingAttachmentsList: React.FC<BookingAttachmentsListProps> = ({
  attachments,
  canView,
  compact = false,
}) => {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [viewError, setViewError] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    attachment: BookingAttachment;
    blobUrl: string;
    cleanup: () => void;
  } | null>(null);

  const modalTitleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!previewState) return;
    closeButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        previewState.cleanup();
        setPreviewState(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [previewState]);

  useEffect(() => {
    return () => {
      if (previewState) {
        previewState.cleanup();
      }
    };
  }, [previewState]);

  if (!attachments || attachments.length === 0) return null;

  if (!canView) {
    return (
      <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
        <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>
          {attachments.length} restricted attachment{attachments.length > 1 ? 's' : ''} (requester &amp; authorized approvers only)
        </span>
      </div>
    );
  }

  const handleOpenAttachment = async (att: BookingAttachment) => {
    setViewError(null);
    setLoadingId(att.id);
    try {
      const result = await fetchBookingAttachmentBlobUrl(att);
      if (previewState) {
        previewState.cleanup();
      }
      setPreviewState({
        attachment: att,
        blobUrl: result.blobUrl,
        cleanup: result.cleanup,
      });
    } catch (err) {
      setViewError(
        err instanceof Error
          ? err.message
          : 'Unable to retrieve attachment from Firebase Storage.'
      );
    } finally {
      setLoadingId(null);
    }
  };

  const closePreview = () => {
    if (previewState) {
      previewState.cleanup();
      setPreviewState(null);
    }
  };

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2 pt-1'}>
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
        <Paperclip className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
        <span>
          Supporting Attachments ({attachments.length}) · Restricted to Requester &amp; Approvers
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {attachments.map((att) => {
          const isPdf = att.contentType === 'application/pdf';
          const isLoading = loadingId === att.id;
          return (
            <button
              key={att.id}
              type="button"
              onClick={() => handleOpenAttachment(att)}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50/70 hover:border-blue-300 text-xs text-slate-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isPdf ? (
                <FileText className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />
              ) : (
                <ImageIcon className="w-3.5 h-3.5 text-[#0077C8] shrink-0" aria-hidden="true" />
              )}
              <span className="font-medium truncate max-w-[160px]" title={att.name}>
                {att.name}
              </span>
              <span className="text-[10px] text-slate-500 tabular-nums">
                ({formatFileSize(att.sizeBytes)})
              </span>
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0077C8]" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {viewError && (
        <div
          role="alert"
          className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2"
        >
          <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{viewError}</span>
        </div>
      )}

      {previewState &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) closePreview();
            }}
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={modalTitleId}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                <div className="min-w-0">
                  <h3 id={modalTitleId} className="text-sm font-bold text-slate-900 truncate">
                    {previewState.attachment.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {previewState.attachment.contentType} ·{' '}
                    {formatFileSize(previewState.attachment.sizeBytes)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={previewState.blobUrl}
                    download={previewState.attachment.name}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0077C8] hover:bg-[#0060a3] text-white text-xs font-semibold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </a>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={closePreview}
                    aria-label="Close attachment preview"
                    className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-200/70 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center min-h-[320px]">
                {previewState.attachment.contentType === 'application/pdf' ? (
                  <iframe
                    src={previewState.blobUrl}
                    title={previewState.attachment.name}
                    className="w-full h-[68vh] rounded-lg border border-slate-300 bg-white"
                  />
                ) : (
                  <img
                    src={previewState.blobUrl}
                    alt={previewState.attachment.name}
                    className="max-w-full max-h-[68vh] object-contain rounded-lg shadow-sm bg-white"
                  />
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
