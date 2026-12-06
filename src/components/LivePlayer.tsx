import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import React from 'react';
import { View, StyleSheet } from 'react-native';

export default function LivePlayer({ url, onUnavailable }: {
  url: string;
  onUnavailable: () => void;
}) {
  const player = useVideoPlayer({ uri: url, contentType: 'hls' }, (instance) => {
    instance.play();
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  React.useEffect(() => {
    if (status === 'error') onUnavailable();
  }, [status, onUnavailable]);

  return <View style={styles.frame}>
    <VideoView player={player} nativeControls surfaceType="textureView" contentFit="contain" style={styles.video} />
  </View>;
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
  video: { flex: 1 },
});
