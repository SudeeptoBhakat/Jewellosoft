import { useState } from 'react';

export default function ScreenshotFrame({ src, alt = 'JewelloSoft screen' }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="screenshot-frame">
      {src && !imgFailed ? (
        <img src={src} alt={alt} loading="lazy" onError={() => setImgFailed(true)} />
      ) : (
        <div className="screenshot-fallback">
          <i className="fa-solid fa-image" aria-hidden="true"></i>
          <span>Preview unavailable</span>
        </div>
      )}
    </div>
  );
}
