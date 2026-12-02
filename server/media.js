// Images are stored as base64 data URLs in the database. List endpoints return a short URL instead,
// and these helpers serve the decoded bytes with long-lived caching (the URL carries a content hash).
const RASTER = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function sendDataUrlImage(res, dataUrl, cacheControl) {
  const m = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(String(dataUrl || ''));
  const type = m && m[1].toLowerCase();
  if (!m || !RASTER.has(type)) return res.status(404).json({ error: 'no image' });
  res.set({
    'Content-Type': type,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });
  return res.send(Buffer.from(m[2], 'base64'));
}

module.exports = { sendDataUrlImage };
