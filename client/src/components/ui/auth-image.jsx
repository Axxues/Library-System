import { useEffect, useState } from 'react';
import { API_BASE } from '../../api.js';

// Member photos need the login token, which an <img> tag cannot send. Each photo is fetched once with
// the token, kept as an object URL, and reused for the rest of the session. The browser's HTTP cache
// also keeps the bytes between visits because the URL carries a content hash.
const cache = new Map();

function loadBlobUrl(path) {
  if (!cache.has(path)) {
    const token = localStorage.getItem('token');
    const request = fetch(API_BASE + path, { headers: token ? { Authorization: 'Bearer ' + token } : {} })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('no image'))))
      .then((b) => URL.createObjectURL(b))
      .catch(() => {
        cache.delete(path);
        return null;
      });
    cache.set(path, request);
  }
  return cache.get(path);
}

function useAuthImageSrc(src) {
  const inline = !src || !src.startsWith('/');
  const [loaded, setLoaded] = useState({ src: null, url: null });

  useEffect(() => {
    if (inline) return undefined;
    let live = true;
    loadBlobUrl(src).then((url) => {
      if (live) setLoaded({ src, url });
    });
    return () => {
      live = false;
    };
  }, [src, inline]);

  if (inline) return src || null;
  return loaded.src === src ? loaded.url : null;
}

// Drop-in <img> for a member photo. Shows `fallback` (default nothing) while loading or when there is no photo.
export function AuthImage({ src, alt = '', fallback = null, ...imgProps }) {
  const resolved = useAuthImageSrc(src);
  if (!resolved) return fallback;
  return <img src={resolved} alt={alt} {...imgProps} />;
}
