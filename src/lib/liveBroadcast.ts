import { isSupabaseConfigured, supabase } from './supabase';

export type LiveBroadcast = {
  title: string;
  playback_id: string;
  active: boolean;
  revision: number;
};

export const playbackUrl = (id: string) => `https://stream.mux.com/${id}.m3u8`;

export function liveBroadcastQuery(client = supabase) {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured');
  return client.from('live_broadcast').select('title, playback_id, active, revision').eq('id', 1);
}

export async function muxStreamIsOnline(id: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(playbackUrl(id), { signal: controller.signal, cache: 'no-store' });
    if ([404, 410, 412].includes(response.status)) return false;
    if (!response.ok) throw new Error('Mux playlist request failed');
    const playlist = await response.text();
    return playlist.startsWith('#EXTM3U') && !playlist.includes('#EXT-X-ENDLIST');
  } finally {
    clearTimeout(timeout);
  }
}
