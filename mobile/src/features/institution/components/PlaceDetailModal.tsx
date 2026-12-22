import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { CampusPlace } from '../types';

interface PlaceDetailModalProps {
  place: CampusPlace | null;
  visible: boolean;
  onClose: () => void;
  onNavigateToPlace?: (place: CampusPlace) => void;
}

const PlaceDetailModalContent: React.FC<PlaceDetailModalProps> = ({
  place,
  visible,
  onClose,
  onNavigateToPlace,
}) => {
  const { colors, isDark } = useTheme();

  if (!place) return null;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/60">
        <Pressable className="flex-1" onPress={onClose} />
        <View
          style={{
            backgroundColor: isDark ? '#141720' : '#FFFFFF',
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            maxHeight: '80%',
          }}
          className="w-full overflow-hidden shadow-2xl"
        >
          {/* Top Drag Handle */}
          <View className="w-full items-center pt-3 pb-1">
            <View className="w-12 h-1.5 rounded-full bg-gray-400/40 dark:bg-gray-600" />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="px-5 pb-8">
            {/* Hero Photo */}
            <View className="w-full h-52 rounded-2xl overflow-hidden mt-2 relative bg-gray-800">
              <Image
                source={{ uri: place.imageUrl }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
                transition={200}
              />
              {/* Close Button on Image */}
              <Pressable
                onPress={onClose}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 items-center justify-center active:opacity-75"
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>

              {/* Category Badge */}
              <View className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/70 backdrop-blur-md">
                <Text className="text-xs font-bold text-white capitalize">
                  {place.category}
                </Text>
              </View>
            </View>

            {/* Place Title & Building Code */}
            <View className="mt-4 flex-row items-center justify-between">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-2xl font-black tracking-tight flex-1 pr-3"
              >
                {place.name}
              </Text>
              {place.buildingCode && (
                <View
                  style={{
                    backgroundColor: isDark ? '#1F2430' : '#E2E8F0',
                  }}
                  className="px-2.5 py-1 rounded-lg"
                >
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-xs font-mono font-bold"
                  >
                    {place.buildingCode}
                  </Text>
                </View>
              )}
            </View>

            {/* Tags & Walk Time */}
            <View className="flex-row items-center gap-3 mt-2">
              <View className="flex-row items-center gap-1">
                <Ionicons name="location" size={14} color={colors.active} />
                <Text
                  style={{ color: colors.active }}
                  className="text-xs font-bold"
                >
                  {place.walkTime}
                </Text>
              </View>
              <Text style={{ color: colors.textSecondary }} className="text-xs">
                •
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs font-medium"
              >
                {place.tags}
              </Text>
            </View>

            {/* Description */}
            <View className="mt-4">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold mb-1"
              >
                About this Place
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs leading-relaxed"
              >
                {place.description}
              </Text>
            </View>

            {/* Hours */}
            {place.openingHours && (
              <View
                style={{
                  backgroundColor: isDark ? '#1C202C' : '#F8FAFC',
                  borderColor: isDark ? '#282F3E' : '#E2E8F0',
                }}
                className="mt-4 p-3.5 rounded-2xl border flex-row items-start gap-2.5"
              >
                <Ionicons
                  name="time-outline"
                  size={18}
                  color={colors.active}
                  style={{ marginTop: 1 }}
                />
                <View className="flex-1">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-xs font-bold mb-0.5"
                  >
                    Operating Hours
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs leading-relaxed"
                  >
                    {place.openingHours}
                  </Text>
                </View>
              </View>
            )}

            {/* Action Buttons */}
            <View className="mt-6 flex-row gap-3">
              <Pressable
                onPress={() => {
                  onClose();
                  onNavigateToPlace?.(place);
                }}
                style={{ backgroundColor: colors.active }}
                className="flex-1 py-3.5 rounded-2xl items-center justify-center flex-row gap-2 active:opacity-85 shadow-md"
              >
                <Ionicons name="navigate" size={18} color="#FFFFFF" />
                <Text className="text-white text-sm font-bold">
                  Get Directions
                </Text>
              </Pressable>

              <Pressable
                onPress={onClose}
                style={{
                  backgroundColor: isDark ? '#1F2430' : '#E2E8F0',
                }}
                className="px-5 py-3.5 rounded-2xl items-center justify-center active:opacity-75"
              >
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold"
                >
                  Close
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export const PlaceDetailModal: React.FC<PlaceDetailModalProps> = (props) => {
  if (!props.visible || !props.place) return null;
  return <PlaceDetailModalContent {...props} />;
};

