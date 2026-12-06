import { useEffect, useState } from 'react';
import studioBackdropImg from '../assets/images/smartspace_glass_studio_backdrop_1795873937695.jpg';
import courtyardImg from '../assets/images/campus_sunlit_courtyard_1796547472066.jpg';
import libraryAtriumImg from '../assets/images/academic_library_atrium_1796547474003.jpg';
import slateDuskImg from '../assets/images/slate_architecture_dusk_1796547473752.jpg';
import travertineHallImg from '../assets/images/travertine_hall_minimal_1796547473868.jpg';

export type WorkspacePortalRole = 'end_user' | 'university_admin' | 'super_admin';

export interface WorkspaceBackgroundPreset {
  id: string;
  label: string;
  subtitle: string;
  imageUrl: string;
  recommendedTheme?: 'light' | 'dark';
}

export const WORKSPACE_BACKGROUND_PRESETS: WorkspaceBackgroundPreset[] = [
  {
    id: 'studio',
    label: 'Warm Studio',
    subtitle: 'Default frosted glass backdrop',
    imageUrl: studioBackdropImg,
    recommendedTheme: 'light',
  },
  {
    id: 'courtyard',
    label: 'Campus Courtyard',
    subtitle: 'Sunlit walkways & glass pavilion',
    imageUrl: courtyardImg,
    recommendedTheme: 'light',
  },
  {
    id: 'library',
    label: 'Library Atrium',
    subtitle: 'Oak timber ceiling & daylight',
    imageUrl: libraryAtriumImg,
    recommendedTheme: 'light',
  },
  {
    id: 'slate_dusk',
    label: 'Slate Twilight',
    subtitle: 'Evening research hall glow',
    imageUrl: slateDuskImg,
    recommendedTheme: 'dark',
  },
  {
    id: 'travertine',
    label: 'Travertine Hall',
    subtitle: 'Minimalist sunlit gallery stone',
    imageUrl: travertineHallImg,
    recommendedTheme: 'light',
  },
];

export interface WorkspaceBackgroundPreference {
  mode: 'preset' | 'custom';
  presetId: string;
  customDataUrl?: string;
  customLabel?: string;
  overlayDim: number; // 0 to 65 (%)
}

const STORAGE_PREFIX = 'smartspace_workspace_bg_v1';
const CHANGE_EVENT = 'smartspace-workspace-bg-changed';

function buildStorageKey(portalRole: WorkspacePortalRole, userKey?: string): string {
  const normalizedUser = (userKey || 'guest')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9@._-]/g, '_');
  return `${STORAGE_PREFIX}:${portalRole}:${normalizedUser}`;
}

export function getDefaultBackgroundPreference(
  portalRole: WorkspacePortalRole
): WorkspaceBackgroundPreference {
  if (portalRole === 'super_admin') {
    return {
      mode: 'preset',
      presetId: 'slate_dusk',
      overlayDim: 22,
    };
  }
  return {
    mode: 'preset',
    presetId: 'studio',
    overlayDim: 16,
  };
}

export function readBackgroundPreference(
  portalRole: WorkspacePortalRole,
  userKey?: string
): WorkspaceBackgroundPreference {
  const fallback = getDefaultBackgroundPreference(portalRole);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(buildStorageKey(portalRole, userKey));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<WorkspaceBackgroundPreference>;
    const mode = parsed.mode === 'custom' && parsed.customDataUrl ? 'custom' : 'preset';
    const presetExists = WORKSPACE_BACKGROUND_PRESETS.some((p) => p.id === parsed.presetId);
    return {
      mode,
      presetId: presetExists && parsed.presetId ? parsed.presetId : fallback.presetId,
      customDataUrl:
        typeof parsed.customDataUrl === 'string' && parsed.customDataUrl.startsWith('data:image/')
          ? parsed.customDataUrl
          : undefined,
      customLabel: typeof parsed.customLabel === 'string' ? parsed.customLabel : undefined,
      overlayDim:
        typeof parsed.overlayDim === 'number'
          ? Math.max(0, Math.min(65, parsed.overlayDim))
          : fallback.overlayDim,
    };
  } catch {
    return fallback;
  }
}

export function saveBackgroundPreference(
  portalRole: WorkspacePortalRole,
  userKey: string | undefined,
  pref: WorkspaceBackgroundPreference
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(buildStorageKey(portalRole, userKey), JSON.stringify(pref));
    window.dispatchEvent(
      new CustomEvent(CHANGE_EVENT, { detail: { portalRole, userKey } })
    );
  } catch {
    // Fallback if quota exceeded: drop custom image if oversized
    if (pref.mode === 'custom') {
      throw new Error('Image is too large for browser storage. Please select a smaller photo.');
    }
  }
}

export function resetBackgroundPreference(
  portalRole: WorkspacePortalRole,
  userKey?: string
): WorkspaceBackgroundPreference {
  const defaults = getDefaultBackgroundPreference(portalRole);
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(buildStorageKey(portalRole, userKey));
      window.dispatchEvent(
        new CustomEvent(CHANGE_EVENT, { detail: { portalRole, userKey } })
      );
    } catch {
      // ignore
    }
  }
  return defaults;
}

export function resolveBackgroundImageUrl(pref: WorkspaceBackgroundPreference): string {
  if (pref.mode === 'custom' && pref.customDataUrl) {
    return pref.customDataUrl;
  }
  const preset =
    WORKSPACE_BACKGROUND_PRESETS.find((p) => p.id === pref.presetId) ||
    WORKSPACE_BACKGROUND_PRESETS[0];
  return preset.imageUrl;
}

/**
 * Compresses an uploaded File or HTMLVideoElement frame into a crisp <=1440px JPEG data URL
 * suitable for fast localStorage persistence across reloads.
 */
export async function compressImageSourceToDataUrl(
  source: File | HTMLVideoElement
): Promise<string> {
  if (source instanceof File) {
    if (!source.type.startsWith('image/')) {
      throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
    }
    const objectUrl = URL.createObjectURL(source);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Unable to read the selected image file.'));
        image.src = objectUrl;
      });
      return renderScaledCanvas(img, img.naturalWidth, img.naturalHeight);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  const width = source.videoWidth || 1280;
  const height = source.videoHeight || 720;
  return renderScaledCanvas(source, width, height);
}

function renderScaledCanvas(
  drawable: CanvasImageSource,
  srcWidth: number,
  srcHeight: number
): string {
  const maxWidth = 1440;
  const maxHeight = 900;
  const ratio = Math.min(1, maxWidth / Math.max(1, srcWidth), maxHeight / Math.max(1, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * ratio));
  const targetHeight = Math.max(1, Math.round(srcHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }
  ctx.drawImage(drawable, 0, 0, targetWidth, targetHeight);

  let quality = 0.8;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  // Keep payload compact for reliable storage
  while (dataUrl.length > 420_000 && quality > 0.45) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return dataUrl;
}

export function useWorkspaceBackground(
  portalRole: WorkspacePortalRole,
  userKey?: string
) {
  const [preference, setPreference] = useState<WorkspaceBackgroundPreference>(() =>
    readBackgroundPreference(portalRole, userKey)
  );

  useEffect(() => {
    setPreference(readBackgroundPreference(portalRole, userKey));
  }, [portalRole, userKey]);

  useEffect(() => {
    const onChange = (evt: Event) => {
      const custom = evt as CustomEvent<{ portalRole?: WorkspacePortalRole; userKey?: string }>;
      if (!custom.detail || custom.detail.portalRole === portalRole) {
        setPreference(readBackgroundPreference(portalRole, userKey));
      }
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => window.removeEventListener(CHANGE_EVENT, onChange);
  }, [portalRole, userKey]);

  const updatePreference = (next: WorkspaceBackgroundPreference) => {
    saveBackgroundPreference(portalRole, userKey, next);
    setPreference(next);
  };

  const resetPreference = () => {
    const defaults = resetBackgroundPreference(portalRole, userKey);
    setPreference(defaults);
  };

  return {
    preference,
    backgroundImageUrl: resolveBackgroundImageUrl(preference),
    backgroundScrimOpacity: Number((preference.overlayDim / 100).toFixed(2)),
    updatePreference,
    resetPreference,
  };
}
