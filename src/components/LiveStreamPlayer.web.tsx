import React from 'react';

export default function LiveStreamPlayer() {
  const configured = process.env.EXPO_PUBLIC_ASPEKT_LIVE_EMBED_URL;
  let embed: URL | undefined;
  try {
    const url = new URL(configured ?? '');
    if (url.protocol === 'https:' && !url.username && !url.password
      && (typeof window === 'undefined' || url.origin !== window.location.origin)) embed = url;
  } catch {
    // The operator has not configured a valid player.
  }

  return embed ? (
    <iframe
      title="ASPEKT Live · Livestream"
      src={embed.href}
      allow="autoplay; fullscreen"
      allowFullScreen
      referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-same-origin allow-presentation"
      style={{ width: '100%', aspectRatio: '16 / 9', border: 0, borderRadius: 16 }}
    />
  ) : <p style={{ color: '#e4e4e7' }}>Es ist derzeit kein Stream eingerichtet.</p>;
}
