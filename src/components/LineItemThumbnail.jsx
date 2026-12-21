import React from 'react';

export default function LineItemThumbnail({ src, alt = '' }) {
  if (!src?.startsWith('data:image/png;base64,')) return null;
  return <img className="line-item-thumbnail" src={src} alt={alt} />;
}
