import React, { useEffect, useRef } from 'react';
import HlsPlayer, { Events } from 'hls.js';

export default function LivePlayer({ url, onUnavailable }: {
  url: string;
  onUnavailable: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      return () => {
        video.removeAttribute('src');
        video.load();
      };
    }
    if (!HlsPlayer.isSupported()) {
      onUnavailable();
      return;
    }
    const hls = new HlsPlayer();
    hls.on(Events.ERROR, (_event, data) => {
      if (data.fatal) onUnavailable();
    });
    hls.loadSource(url);
    hls.attachMedia(video);
    return () => hls.destroy();
  }, [url, onUnavailable]);

  return <video
    ref={videoRef}
    aria-label="ASPEKT Livestream"
    controls
    playsInline
    autoPlay
    onError={onUnavailable}
    style={{ display: 'block', width: '100%', aspectRatio: '16 / 9', backgroundColor: '#000' }}
  />;
}
