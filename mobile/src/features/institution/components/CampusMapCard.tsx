import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import { CampusPlace } from '../types';

interface CampusMapCardProps {
  places: CampusPlace[];
  onSelectPlace: (place: CampusPlace) => void;
  onMyLocationPress?: () => void;
}

export const CampusMapCard: React.FC<CampusMapCardProps> = ({
  places,
  onSelectPlace,
  onMyLocationPress,
}) => {
  const { colors, isDark } = useTheme();
  const [zoomLevel, setZoomLevel] = useState(1);

  const handleZoomIn = () => {
    Haptics.selectionAsync().catch(() => {});
    setZoomLevel((prev) => Math.min(prev + 0.15, 1.4));
  };

  const handleZoomOut = () => {
    Haptics.selectionAsync().catch(() => {});
    setZoomLevel((prev) => Math.max(prev - 0.15, 0.85));
  };

  const handleLocation = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setZoomLevel(1);
    onMyLocationPress?.();
  };

  return (
    <View className="px-4 py-3">
      {/* Section Header */}
      <View className="flex-row items-center justify-between mb-3">
        <Text
          style={{ color: colors.textPrimary }}
          className="text-lg font-extrabold tracking-tight"
        >
          Campus Map
        </Text>

        <Pressable
          onPress={handleLocation}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          className="flex-row items-center active:opacity-75"
        >
          <Ionicons
            name="navigate-circle-outline"
            size={16}
            color="#8B5CF6"
            style={{ marginRight: 4 }}
          />
          <Text className="text-xs font-semibold text-purple-400">
            My Location
          </Text>
          <Ionicons
            name="chevron-forward"
            size={14}
            color="#8B5CF6"
            style={{ marginLeft: 2 }}
          />
        </Pressable>
      </View>

      {/* Styled Dark Blueprint Map Canvas */}
      <View
        style={{
          backgroundColor: isDark ? '#0C0F17' : '#111827',
          borderColor: isDark ? '#232838' : '#374151',
          height: 250,
        }}
        className="w-full rounded-3xl border overflow-hidden relative shadow-lg"
      >
        {/* Background Campus Grid / Pathways Graphic */}
        <View className="absolute inset-0 opacity-20">
          {/* Faux Campus Roads & Building Footprints */}
          <View className="absolute top-10 left-0 right-0 h-1 bg-white/40" />
          <View className="absolute top-28 left-0 right-0 h-1 bg-white/30" />
          <View className="absolute top-44 left-0 right-0 h-1 bg-white/40" />
          <View className="absolute top-0 bottom-0 left-16 w-1 bg-white/30" />
          <View className="absolute top-0 bottom-0 left-48 w-1 bg-white/40" />
          <View className="absolute top-0 bottom-0 right-20 w-1 bg-white/30" />
          {/* Building Blocks */}
          <View className="absolute top-6 left-28 w-24 h-16 rounded-lg border border-white/40 bg-white/10" />
          <View className="absolute top-20 right-10 w-28 h-20 rounded-lg border border-white/40 bg-white/10" />
          <View className="absolute bottom-6 left-12 w-20 h-20 rounded-lg border border-white/40 bg-white/10" />
          <View className="absolute bottom-10 right-28 w-24 h-16 rounded-lg border border-white/40 bg-white/10" />
        </View>

        {/* Current User Location Blue Pulse Ring */}
        <View
          style={{
            position: 'absolute',
            left: '22%',
            top: '32%',
            transform: [{ translateX: -12 }, { translateY: -12 }],
          }}
          className="items-center justify-center pointer-events-none"
        >
          <View className="w-8 h-8 rounded-full bg-blue-500/25 items-center justify-center">
            <View className="w-4 h-4 rounded-full bg-blue-500 border-2 border-white shadow-md shadow-blue-500" />
          </View>
        </View>

        {/* Dynamic Campus Place Pinpoints */}
        {places.slice(0, 6).map((place) => (
          <Pressable
            key={place.id}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onSelectPlace(place);
            }}
            style={{
              position: 'absolute',
              left: `${place.mapX}%`,
              top: `${place.mapY}%`,
              transform: [{ translateX: -30 }, { translateY: -18 }, { scale: zoomLevel }],
            }}
            className="items-center z-10 active:opacity-75"
          >
            {/* Purple Icon Pin Badge */}
            <View
              style={{
                backgroundColor: '#6D28D9',
                borderColor: '#A78BFA',
              }}
              className="w-8 h-8 rounded-full items-center justify-center border shadow-md shadow-purple-900"
            >
              <Ionicons
                name={place.iconName as any}
                size={16}
                color="#FFFFFF"
              />
            </View>

            {/* Place Label Badge */}
            <View className="mt-1 px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-sm">
              <Text className="text-[10px] font-bold text-gray-200 text-center whitespace-nowrap">
                {place.name}
              </Text>
            </View>
          </Pressable>
        ))}

        {/* Floating Zoom & Compass Controls on the right */}
        <View className="absolute right-3.5 top-1/2 -translate-y-1/2 items-center gap-2 z-20">
          <Pressable
            onPress={handleZoomIn}
            className="w-8 h-8 rounded-xl bg-black/65 border border-white/15 items-center justify-center active:opacity-70"
            accessibilityLabel="Zoom in"
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
          </Pressable>

          <Pressable
            onPress={handleZoomOut}
            className="w-8 h-8 rounded-xl bg-black/65 border border-white/15 items-center justify-center active:opacity-70"
            accessibilityLabel="Zoom out"
          >
            <Ionicons name="remove" size={18} color="#FFFFFF" />
          </Pressable>

          <Pressable
            onPress={handleLocation}
            className="w-8 h-8 rounded-xl bg-purple-600/80 border border-purple-400 items-center justify-center active:opacity-70 mt-1 shadow-md"
            accessibilityLabel="Recenter location"
          >
            <Ionicons name="navigate" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </View>
  );
};

