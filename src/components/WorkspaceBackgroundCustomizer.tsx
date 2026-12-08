import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import {
  WORKSPACE_BACKGROUND_PRESETS,
  WorkspacePortalRole,
  compressImageSourceToDataUrl,
  useWorkspaceBackground,
} from '../lib/workspaceBackground';
import { useApp } from '../context/AppContext';
import {
  FloatingPanelBody,
  FloatingPanelCloseButton,
  FloatingPanelContent,
  FloatingPanelFooter,
  FloatingPanelHeader,
  FloatingPanelRoot,
  FloatingPanelTrigger,
} from './ui/floating-panel';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCaptured: (dataUrl: string) => void;
  onFallbackFilePick: () => void;
}

const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  open,
  onClose,
  onCaptured,
  onFallbackFilePick,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      setIsReady(false);
      setCameraError(null);
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      setCameraError(null);
      setIsReady(false);
      stopStream();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Live camera access is unavailable in this browser window. Use "Choose Photo Instead" below.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setIsReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera permission was denied or no camera device was detected. You can select a photo from your album instead.'
          );
        }
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode]);

  if (!open) return null;

  const handleCapture = async () => {
    if (!videoRef.current || !isReady) return;
    setIsCapturing(true);
    try {
      const dataUrl = await compressImageSourceToDataUrl(videoRef.current);
      stopStream();
      onCaptured(dataUrl);
      onClose();
    } catch (err: unknown) {
      setCameraError(err instanceof Error ? err.message : 'Unable to capture photo.');
    } finally {
      setIsCapturing(false);
    }
  };

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-capture-modal-title"
        className="bg-white text-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#0077C8]" aria-hidden="true" />
            <h3 id="camera-capture-modal-title" className="text-sm font-bold text-slate-950">
              Take Background Photo
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera modal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {cameraError ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-3">
              <p className="leading-relaxed font-medium">{cameraError}</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onFallbackFilePick();
                }}
                className="px-3.5 py-2 rounded-lg bg-[#0077C8] hover:bg-[#0060a3] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Choose Photo from Device</span>
              </button>
            </div>
          ) : (
            <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-200">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {!isReady && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-300">
                  Starting camera...
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))}
              disabled={Boolean(cameraError)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Switch Camera</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!isReady || isCapturing || Boolean(cameraError)}
                onClick={handleCapture}
                className="px-4 py-2 rounded-lg bg-[#0077C8] hover:bg-[#0060a3] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isCapturing ? 'Saving...' : 'Capture Photo'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface WorkspaceBackgroundCustomizerProps {
  portalRole: WorkspacePortalRole;
  userKey?: string;
}

export const WorkspaceBackgroundCustomizer: React.FC<WorkspaceBackgroundCustomizerProps> = ({
  portalRole,
  userKey,
}) => {
  const { addToast } = useApp();
  const { preference, backgroundImageUrl, updatePreference, resetPreference } =
    useWorkspaceBackground(portalRole, userKey);

  const albumInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setIsProcessing(true);
    try {
      const dataUrl = await compressImageSourceToDataUrl(file);
      updatePreference({
        ...preference,
        mode: 'custom',
        customDataUrl: dataUrl,
        customLabel: file.name,
      });
      setStatusMessage('Custom background photo saved for your workspace.');
      addToast('success', 'Background Updated', `Applied custom photo "${file.name}".`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to apply selected photo.';
      setErrorMessage(msg);
      addToast('error', 'Background Failed', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--gd-line)]">
        <div>
          <h3 className="text-sm font-extrabold tracking-tight" style={{ color: 'var(--gd-ink)' }}>
            Workspace Background Photo
          </h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--gd-muted)' }}>
            Choose a curated architectural backdrop, select a photo from your album, or take a new photo. Saved privately for this account.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetPreference();
            setErrorMessage(null);
            setStatusMessage('Reset to default workspace backdrop.');
            addToast('info', 'Background Reset', 'Restored default workspace backdrop.');
          }}
          className="gd-secondary shrink-0 self-start sm:self-auto"
        >
          <RotateCcw aria-hidden="true" />
          <span>Reset Default</span>
        </button>
      </div>

      {/* Active Preview & Upload / Camera Actions */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div
          className="md:col-span-5 relative aspect-video rounded-xl overflow-hidden border"
          style={{ borderColor: 'var(--gd-line)', background: 'var(--gd-inner)' }}
        >
          <img
            src={backgroundImageUrl}
            alt="Current workspace background preview"
            className="w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundColor: `rgba(15, 23, 42, ${preference.overlayDim / 100})` }}
          />
          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] text-white font-semibold drop-shadow">
            <span className="truncate">
              {preference.mode === 'custom'
                ? preference.customLabel || 'Custom Photo'
                : WORKSPACE_BACKGROUND_PRESETS.find((p) => p.id === preference.presetId)?.label ||
                  'Studio'}
            </span>
            <span className="tabular-nums opacity-90">{preference.overlayDim}% dim</span>
          </div>
        </div>

        <div className="md:col-span-7 space-y-3">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => albumInputRef.current?.click()}
              className="gd-primary"
            >
              <Upload aria-hidden="true" />
              <span>{isProcessing ? 'Processing...' : 'Choose from Album'}</span>
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={() => setCameraOpen(true)}
              className="gd-secondary"
            >
              <Camera aria-hidden="true" />
              <span>Take Photo</span>
            </button>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor={`bg-dim-slider-${portalRole}`}
                className="font-semibold flex items-center gap-1.5"
                style={{ color: 'var(--gd-ink)' }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Contrast Overlay</span>
              </label>
              <span className="text-[11px] tabular-nums" style={{ color: 'var(--gd-muted)' }}>
                {preference.overlayDim}%
              </span>
            </div>
            <input
              id={`bg-dim-slider-${portalRole}`}
              type="range"
              min={0}
              max={65}
              step={5}
              value={preference.overlayDim}
              onChange={(e) =>
                updatePreference({
                  ...preference,
                  overlayDim: Number(e.target.value),
                })
              }
              className="w-full accent-[#0077C8] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Sample Architectural Photos Gallery */}
      <div className="space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--gd-muted)' }}>
          Sample Workspace Backgrounds
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {WORKSPACE_BACKGROUND_PRESETS.map((preset) => {
            const isSelected = preference.mode === 'preset' && preference.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  updatePreference({
                    ...preference,
                    mode: 'preset',
                    presetId: preset.id,
                  });
                  setStatusMessage(`Applied "${preset.label}" background.`);
                  addToast('success', 'Background Applied', `Switched backdrop to "${preset.label}".`);
                }}
                className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer ${
                  isSelected ? 'ring-2 ring-[#0077C8]' : 'hover:opacity-95'
                }`}
                style={{
                  borderColor: isSelected ? '#0077C8' : 'var(--gd-line)',
                  background: 'var(--gd-inner)',
                }}
              >
                <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                  <img
                    src={preset.imageUrl}
                    alt={preset.label}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  {isSelected && (
                    <span
                      className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#0077C8] text-white flex items-center justify-center shadow"
                      aria-hidden="true"
                    >
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <div className="p-2">
                  <span className="block text-[11px] font-bold truncate" style={{ color: 'var(--gd-ink)' }}>
                    {preset.label}
                  </span>
                  <span className="block text-[10px] truncate" style={{ color: 'var(--gd-muted)' }}>
                    {preset.subtitle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {statusMessage && (
        <p role="status" className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
          {statusMessage}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          {errorMessage}
        </p>
      )}

      {/* Hidden inputs for album upload & mobile camera capture fallback */}
      <input
        ref={albumInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={mobileCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCaptured={(dataUrl) => {
          updatePreference({
            ...preference,
            mode: 'custom',
            customDataUrl: dataUrl,
            customLabel: 'Camera Snapshot',
          });
          setStatusMessage('Camera photo applied to your workspace background.');
        }}
        onFallbackFilePick={() => mobileCameraInputRef.current?.click()}
      />
    </div>
  );
};

interface BackgroundThemeQuickPopoverProps {
  portalRole: WorkspacePortalRole;
  userKey?: string;
  onOpenAppearanceSettings: () => void;
}

/**
 * Replaces redundant "Quick Jump" buttons across portals with a functional live background theme switcher.
 */
export const BackgroundThemeQuickPopover: React.FC<BackgroundThemeQuickPopoverProps> = ({
  portalRole,
  userKey,
  onOpenAppearanceSettings,
}) => {
  const { addToast } = useApp();
  const { preference, updatePreference } = useWorkspaceBackground(portalRole, userKey);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleQuickUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageSourceToDataUrl(file);
      updatePreference({
        ...preference,
        mode: 'custom',
        customDataUrl: dataUrl,
        customLabel: file.name,
      });
      addToast('success', 'Background Updated', `Applied custom photo "${file.name}".`);
    } catch {
      addToast('error', 'Upload Failed', 'Opening full appearance settings to retry.');
      onOpenAppearanceSettings();
    }
  };

  return (
    <>
      <FloatingPanelRoot align="right">
        <FloatingPanelTrigger title="Customize Workspace Background" className="gd-secondary">
          <Palette className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Background</span>
        </FloatingPanelTrigger>
        <FloatingPanelContent className="w-72">
          <FloatingPanelHeader>Workspace Background</FloatingPanelHeader>
          <FloatingPanelBody className="p-3 space-y-3">
            <div className="grid grid-cols-5 gap-1.5">
              {WORKSPACE_BACKGROUND_PRESETS.map((preset) => {
                const isSelected = preference.mode === 'preset' && preference.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    aria-label={`Use ${preset.label} background`}
                    onClick={() => {
                      updatePreference({
                        ...preference,
                        mode: 'preset',
                        presetId: preset.id,
                      });
                      addToast('success', 'Background Applied', `Switched backdrop to "${preset.label}".`);
                    }}
                    className={`relative aspect-square rounded-lg overflow-hidden border transition-all cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-[#0077C8] border-[#0077C8]'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <img
                      src={preset.imageUrl}
                      alt={preset.label}
                      className="w-full h-full object-cover"
                    />
                    {isSelected && (
                      <span className="absolute inset-0 bg-[#0077C8]/25 flex items-center justify-center text-white">
                        <Check className="w-3.5 h-3.5 drop-shadow" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-1.5 pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => quickFileInputRef.current?.click()}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer text-left"
              >
                <Upload className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                <span>Upload Photo from Album</span>
              </button>
              <button
                type="button"
                onClick={onOpenAppearanceSettings}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer text-left"
              >
                <ImageIcon className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                <span>Camera &amp; Appearance Settings</span>
              </button>
            </div>
          </FloatingPanelBody>
          <FloatingPanelFooter>
            <FloatingPanelCloseButton label="Close" />
          </FloatingPanelFooter>
        </FloatingPanelContent>
      </FloatingPanelRoot>

      <input
        ref={quickFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleQuickUpload}
      />
    </>
  );
};
