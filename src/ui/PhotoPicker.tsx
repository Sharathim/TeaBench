import { ImagePlus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { canUploadPhotos, PHOTO_TYPES, PhotoError, uploadPhoto } from '../lib/cloudinary';

interface Props {
  url: string;
  onChange: (url: string) => void;
  onBusy?: (busy: boolean) => void;
  preview: ReactNode;
  noun: string;
}

export function PhotoPicker({ url, onChange, onBusy, preview, noun }: Props) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError(undefined);
    setBusy(true);
    onBusy?.(true);
    try {
      onChange(await uploadPhoto(file));
    } catch (problem) {
      setError(problem instanceof PhotoError ? problem.message : 'The photo could not be uploaded. Try again.');
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  };

  return (
    <div className="photo-picker">
      {preview}
      <div>
        {canUploadPhotos ? (
          <div className="btn-row">
            <input
              id={id}
              type="file"
              accept={PHOTO_TYPES}
              className="hidden-text"
              disabled={busy}
              onChange={(event) => {
                void upload(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <label htmlFor={id} className="btn btn-small">
              <ImagePlus size={18} aria-hidden="true" />
              {busy ? 'Uploading…' : url ? `Change ${noun}` : `Add ${noun}`}
            </label>
            {url && !busy && (
              <button type="button" className="btn btn-small btn-danger" onClick={() => onChange('')}>
                <Trash2 size={18} aria-hidden="true" /> Remove
              </button>
            )}
          </div>
        ) : (
          <p className="field-hint">Add your Cloudinary keys to upload a {noun}.</p>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
