import React from 'react';
import { isHttpsThumbnail } from '../lib/thumbnailSize';

export default function LineItemThumbnail({ src, alt = '' }) {
  if (!src?.startsWith('data:image/png;base64,') && !isHttpsThumbnail(src)) return null;
  return <img className="line-item-thumbnail" src={src} alt={alt} referrerPolicy="no-referrer" />;
}
