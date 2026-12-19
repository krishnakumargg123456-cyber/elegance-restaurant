export const AVATAR_PRESETS = [
  { label: 'Classic Salon', url: '/assets/aistudio/image_f437e76c.png' },
  { label: 'Candlelight', url: '/assets/aistudio/image_b88fe880.png' },
  { label: 'Hearth Lounge', url: '/assets/aistudio/image_3f079438.png' },
  { label: 'Royal Crest', url: '/assets/aistudio/image_e8b4899b.png' },
] as const;

export function isPresetAvatarUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return AVATAR_PRESETS.some((preset) => preset.url === url);
}

/**
 * Center-crops and compresses a user-selected image file into a square 256x256 JPEG data URL.
 */
export async function resizeImageFileToAvatarDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Please choose an image smaller than 8 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Unable to read image file.'));
    };
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file could not be loaded as an image.'));
    el.src = rawDataUrl;
  });

  const targetSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser image processing is unavailable.');
  }

  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

  ctx.fillStyle = '#1C0F0A';
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

  const compressed = canvas.toDataURL('image/jpeg', 0.84);
  if (compressed.length > 340_000) {
    return canvas.toDataURL('image/jpeg', 0.68);
  }
  return compressed;
}
