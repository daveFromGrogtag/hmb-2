import React from 'react';
import { isHttpsThumbnail } from '../lib/thumbnailSize';

export default function LineItemThumbnail({ src, alt = '' }) {
  if (!src?.startsWith('data:image/png;base64,') && !isHttpsThumbnail(src)) return null;
  return <img key={src} className="line-item-thumbnail" src={src} alt={alt} referrerPolicy="no-referrer"
    onError={event => { event.currentTarget.style.display = 'none'; }} />;
}
