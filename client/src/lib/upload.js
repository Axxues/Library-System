// System-wide cap on an attached image file, checked before any picture is read or cropped.
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_LABEL = '10 MB';

function formatSize(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Returns an error message when the file is not an acceptable image, otherwise ''.
export function imageFileError(file) {
  if (!file) return '';
  if (!String(file.type || '').startsWith('image/')) return 'Please choose an image file (JPG or PNG).';
  if (file.size > MAX_IMAGE_BYTES) {
    return `That image is ${formatSize(file.size)}. The maximum image size is ${MAX_IMAGE_LABEL}.`;
  }
  return '';
}
