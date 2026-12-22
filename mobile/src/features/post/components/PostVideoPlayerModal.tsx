import React, { useEffect, useState } from 'react';
import {
  Modal,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoPlayer, VideoView } from 'expo-video';

interface PostVideoPlayerModalProps {
  visible: boolean;
  videoUrl: string | null;
  title: string;
  authorName?: string;
  onClose: () => void;
}

export function PostVideoPlayerModal({
  visible,
  videoUrl,
  title,
  authorName,
  onClose,
}: PostVideoPlayerModalProps) {
  const insets = useSafeAreaInsets();
  const [isPlaying, setIsPlaying] = useState(true);

  const trimmedUrl = videoUrl?.trim() || '';
  const activeSource =
    trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://')
      ? trimmedUrl
      : null;

  const player = useVideoPlayer(activeSource, (p: VideoPlayer) => {
    p.loop = false;
    if (activeSource) {
      p.play();
    }
  });

  useEffect(() => {
    if (!player) return;
    const playingSub = player.addListener('playingChange', ({ isPlaying: playing }) => {
      setIsPlaying(playing);
    });
    return () => {
      playingSub.remove();
    };
  }, [player]);

  useEffect(() => {
    if (!player) return;
    if (visible && activeSource) {
      player.play();
    } else {
      player.pause();
    }
  }, [visible, activeSource, player]);

  const handleTogglePlay = () => {
    if (!player || !activeSource) return;
    if (isPlaying) {
      player.pause();
    } else {
      player.play();
    }
  };

  const handleReplay10 = () => {
    if (!player || !activeSource) return;
    player.seekBy(-10);
  };

  const handleForward10 = () => {
    if (!player || !activeSource) return;
    player.seekBy(10);
  };

  const handleClose = () => {
    if (player) {
      player.pause();
    }
    onClose();
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <StatusBar barStyle="light-content" />
      <View className="flex-1 bg-black justify-between" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        {/* Top Header Bar */}
        <View className="flex-row items-center justify-between px-4 py-3 z-10">
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleClose}
            className="w-10 h-10 rounded-full bg-white/10 items-center justify-center"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>

          <View className="flex-1 mx-3 items-center">
            <Text
              numberOfLines={1}
              className="text-white text-sm font-bold text-center"
            >
              {title}
            </Text>
            {Boolean(authorName) && (
              <Text
                numberOfLines={1}
                className="text-white/60 text-xs text-center mt-0.5"
              >
                {authorName}
              </Text>
            )}
          </View>

          <View className="w-10" />
        </View>

        {/* Video Player Display */}
        <View className="w-full flex-1 justify-center items-center bg-black px-6">
          {activeSource ? (
            <VideoView
              style={{ width: '100%', height: '100%' }}
              player={player}
              nativeControls={true}
              allowsPictureInPicture
              contentFit="contain"
            />
          ) : (
            <View className="items-center justify-center">
              <Ionicons name="videocam-off-outline" size={44} color="rgba(255,255,255,0.65)" />
              <Text className="text-white text-base font-semibold mt-3">
                Video unavailable
              </Text>
              <Text className="text-white/60 text-xs text-center mt-1 max-w-[260px]">
                This post does not have a playable video stream URL.
              </Text>
            </View>
          )}
        </View>

        {/* Quick Media Controls Bottom Bar */}
        {activeSource ? (
          <View className="flex-row items-center justify-center gap-8 py-5 bg-black/80 px-6">
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleReplay10}
              className="items-center"
            >
              <Ionicons name="play-back" size={26} color="#FFFFFF" />
              <Text className="text-[10px] text-white/70 mt-1">-10s</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleTogglePlay}
              className="w-14 h-14 rounded-full bg-white/20 items-center justify-center border border-white/30"
            >
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={28}
                color="#FFFFFF"
                style={{ marginLeft: isPlaying ? 0 : 2 }}
              />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleForward10}
              className="items-center"
            >
              <Ionicons name="play-forward" size={26} color="#FFFFFF" />
              <Text className="text-[10px] text-white/70 mt-1">+10s</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="h-6" />
        )}
      </View>
    </Modal>
  );
}
