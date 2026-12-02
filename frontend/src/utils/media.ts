/**
 * Normalizes media paths to ensure valid web URLs for images and videos.
 * Handles absolute Windows paths, local relative paths, and storage prefixes.
 */
export function getMediaUrl(path?: string | null): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  
  const normalized = path.replace(/\\/g, '/');
  
  const storageIdx = normalized.indexOf('/storage/');
  if (storageIdx !== -1) {
    return normalized.substring(storageIdx);
  }

  const uploadsIdx = normalized.indexOf('/uploads/');
  if (uploadsIdx !== -1) {
    return `/storage${normalized.substring(uploadsIdx)}`;
  }

  const annotatedIdx = normalized.indexOf('/annotated/');
  if (annotatedIdx !== -1) {
    return `/storage${normalized.substring(annotatedIdx)}`;
  }

  if (normalized.startsWith('storage/')) {
    return `/${normalized}`;
  }

  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}
