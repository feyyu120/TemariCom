import React from 'react';
import {
  Image,
  Linking,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { Tutor } from '../types';

interface TutorDetailModalProps {
  visible: boolean;
  tutor: Tutor | null;
  onClose: () => void;
  onBookPress: (tutor: Tutor) => void;
}

export function TutorDetailModal({
  visible,
  tutor,
  onClose,
  onBookPress,
}: TutorDetailModalProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  if (!tutor) return null;

  const authorName = tutor.author?.fullName || 'Tutor';
  const headline = tutor.headline || 'Academic Tutor';
  const institution = tutor.author?.institutionName || 'University Campus';
  const department = tutor.author?.departmentName;

  const handleOpenTelegram = () => {
    if (tutor.telegramUsername) {
      const handle = tutor.telegramUsername.replace('@', '');
      Linking.openURL(`https://t.me/${handle}`).catch(() => {});
    }
  };

  const handleCallPhone = () => {
    if (tutor.phone) {
      Linking.openURL(`tel:${tutor.phone}`).catch(() => {});
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/60">
        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            maxHeight: '90%',
          }}
          className="rounded-t-3xl border-t overflow-hidden"
        >
          {/* Header Bar */}
          <View
            style={{
              borderColor: colors.borderSubtle,
              paddingTop: 12,
            }}
            className="px-4 pb-3 border-b flex-row items-center justify-between"
          >
            <View className="flex-1">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-bold"
              >
                Tutor Profile
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.7}
              style={{
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
              }}
              className="w-8 h-8 rounded-full items-center justify-center"
            >
              <Ionicons name="close" size={18} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Scrollable Content */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
            className="p-4"
          >
            {/* Profile Overview Card */}
            <View className="flex-row items-center mb-4">
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                  borderColor: colors.border,
                }}
                className="w-18 h-18 rounded-full overflow-hidden border mr-4 items-center justify-center"
              >
                {tutor.author?.avatarUrl ? (
                  <Image
                    source={{ uri: tutor.author.avatarUrl }}
                    className="w-full h-full"
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={{ color: colors.textPrimary }} className="text-2xl font-bold">
                    {authorName.charAt(0).toUpperCase()}
                  </Text>
                )}
              </View>

              <View className="flex-1">
                <View className="flex-row items-center">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-lg font-bold mr-1.5"
                  >
                    {authorName}
                  </Text>
                  {tutor.isVerified && (
                    <Ionicons name="checkmark-circle" size={17} color={colors.textPrimary} />
                  )}
                </View>

                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs mt-0.5"
                >
                  {headline}
                </Text>

                <Text
                  style={{ color: colors.textTertiary }}
                  className="text-[11px] mt-1"
                >
                  {department ? `${institution} • ${department}` : institution}
                </Text>
              </View>
            </View>

            {/* Quick Metrics Bar */}
            <View
              style={{
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.03)',
                borderColor: colors.borderSubtle,
              }}
              className="flex-row items-center justify-around py-3 rounded-2xl border mb-5"
            >
              <View className="items-center">
                <View className="flex-row items-center">
                  <Ionicons name="star" size={14} color="#F59E0B" style={{ marginRight: 3 }} />
                  <Text style={{ color: colors.textPrimary }} className="text-sm font-bold">
                    {tutor.ratingAverage.toFixed(1)}
                  </Text>
                </View>
                <Text style={{ color: colors.textSecondary }} className="text-[10px] mt-0.5">
                  {tutor.reviewCount} Reviews
                </Text>
              </View>

              <View style={{ backgroundColor: colors.borderSubtle }} className="w-px h-6" />

              <View className="items-center">
                <Text style={{ color: colors.textPrimary }} className="text-sm font-bold">
                  {tutor.experienceYears} Years
                </Text>
                <Text style={{ color: colors.textSecondary }} className="text-[10px] mt-0.5">
                  Experience
                </Text>
              </View>

              <View style={{ backgroundColor: colors.borderSubtle }} className="w-px h-6" />

              <View className="items-center">
                <Text style={{ color: colors.textPrimary }} className="text-sm font-bold">
                  {tutor.studentCount}+
                </Text>
                <Text style={{ color: colors.textSecondary }} className="text-[10px] mt-0.5">
                  Students
                </Text>
              </View>
            </View>

            {/* About / Bio */}
            <View className="mb-5">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold mb-1.5"
              >
                About the Tutor
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs leading-relaxed"
              >
                {tutor.bio}
              </Text>
            </View>

            {/* Subjects Taught */}
            <View className="mb-5">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold mb-2"
              >
                Subjects & Skills
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {tutor.subjects.map((sub, idx) => (
                  <View
                    key={idx}
                    style={{
                      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
                      borderColor: colors.borderSubtle,
                    }}
                    className="px-3 py-1.5 rounded-full border"
                  >
                    <Text
                      style={{ color: colors.textPrimary }}
                      className="text-xs font-medium"
                    >
                      {sub}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Locations & Delivery */}
            <View className="mb-5">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold mb-2"
              >
                Delivery Mode & Locations
              </Text>
              <View className="flex-row items-center mb-1.5">
                <Ionicons
                  name={tutor.tutoringType === 'online' ? 'globe-outline' : 'location-outline'}
                  size={15}
                  color={colors.textSecondary}
                  style={{ marginRight: 6 }}
                />
                <Text style={{ color: colors.textSecondary }} className="text-xs">
                  {tutor.tutoringType === 'hybrid'
                    ? 'Available both Online and In-Person'
                    : tutor.tutoringType === 'online'
                    ? 'Online Only'
                    : 'In-Person Only'}
                </Text>
              </View>
              {tutor.locations && tutor.locations.length > 0 && (
                <Text style={{ color: colors.textTertiary }} className="text-xs ml-5">
                  Locations: {tutor.locations.join(', ')}
                </Text>
              )}
            </View>

            {/* Availability */}
            {tutor.availability && (
              <View className="mb-5">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold mb-1.5"
                >
                  Availability Schedule
                </Text>
                <View className="flex-row items-center">
                  <Ionicons name="time-outline" size={15} color={colors.textSecondary} style={{ marginRight: 6 }} />
                  <Text style={{ color: colors.textSecondary }} className="text-xs">
                    {tutor.availability}
                  </Text>
                </View>
              </View>
            )}

            {/* Direct Contact Options */}
            {(tutor.telegramUsername || tutor.phone) && (
              <View className="mb-5">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold mb-2"
                >
                  Direct Contact
                </Text>
                <View className="flex-row gap-2">
                  {tutor.telegramUsername && (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={handleOpenTelegram}
                      style={{
                        backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
                        borderColor: colors.border,
                      }}
                      className="flex-row items-center px-3.5 py-2 rounded-xl border flex-1 justify-center"
                    >
                      <Ionicons name="paper-plane-outline" size={15} color={colors.textPrimary} style={{ marginRight: 6 }} />
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold">
                        Telegram
                      </Text>
                    </TouchableOpacity>
                  )}

                  {tutor.phone && (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={handleCallPhone}
                      style={{
                        backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
                        borderColor: colors.border,
                      }}
                      className="flex-row items-center px-3.5 py-2 rounded-xl border flex-1 justify-center"
                    >
                      <Ionicons name="call-outline" size={15} color={colors.textPrimary} style={{ marginRight: 6 }} />
                      <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold">
                        Phone Call
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Sticky Bottom Action Bar */}
          <View
            style={{
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.borderSubtle,
              paddingBottom: insets.bottom > 0 ? insets.bottom + 6 : 16,
            }}
            className="p-4 border-t flex-row items-center justify-between"
          >
            <View>
              <Text style={{ color: colors.textTertiary }} className="text-[11px]">
                Rate
              </Text>
              <Text style={{ color: colors.textPrimary }} className="text-base font-bold">
                {tutor.currency} {tutor.hourlyRate ?? 0}
                <Text style={{ color: colors.textSecondary }} className="text-xs font-normal">
                  {' '}/ {tutor.pricingType === 'per_session' ? 'session' : 'hr'}
                </Text>
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                onClose();
                onBookPress(tutor);
              }}
              style={{
                backgroundColor: colors.active,
              }}
              className="px-7 py-3 rounded-xl shadow-xs"
            >
              <Text
                style={{ color: colors.activeText }}
                className="text-sm font-bold"
              >
                Book Session
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

