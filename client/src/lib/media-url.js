import { API_BASE } from '../api.js';

// Pictures arrive either as inline data URLs (forms, just-uploaded previews) or as short API paths
// such as /api/catalog/7/cover?v=123 (lists). Paths are resolved against the API origin.
export function mediaUrl(src) {
  if (!src) return null;
  return src.startsWith('/') ? API_BASE + src : src;
}
