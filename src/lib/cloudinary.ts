import { isDemo } from './firebase';

const cloud = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const preset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

const hasCloudinary = Boolean(cloud && preset);

/** The demo keeps small photos in the browser so the feature can be tried without an account. */
export const canUploadPhotos = hasCloudinary || isDemo;

export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';

/** Phone photos are several MB. Resizing first makes uploads quick and saves the free storage. */
async function shrink(file: File, maxSide: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not read the photo'))), 'image/jpeg', 0.82);
  });
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the photo'));
    reader.readAsDataURL(blob);
  });

export class PhotoError extends Error {}

export async function uploadPhoto(file: File): Promise<string> {
  if (!PHOTO_TYPES.split(',').includes(file.type)) throw new PhotoError('Choose a JPG, PNG or WebP photo.');
  const photo = await shrink(file, hasCloudinary ? 900 : 240).catch(() => {
    throw new PhotoError('This photo could not be opened. Try another one.');
  });
  if (!hasCloudinary) return toDataUrl(photo);

  const form = new FormData();
  form.append('file', photo, 'photo.jpg');
  form.append('upload_preset', preset ?? '');
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: 'POST', body: form }).catch(() => {
    throw new PhotoError('The photo could not be uploaded. Check your internet and try again.');
  });
  const result = (await response.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!response.ok || !result.secure_url) {
    throw new PhotoError(`Cloudinary did not accept the photo. ${result.error?.message ?? ''}`.trim());
  }
  return result.secure_url;
}

/** Asks Cloudinary for a small square version, so lists never download full photos. */
export function thumbnail(url: string, size: number): string {
  const pixels = size * 2;
  return url.replace('/image/upload/', `/image/upload/c_fill,g_auto,w_${pixels},h_${pixels},q_auto,f_auto/`);
}
