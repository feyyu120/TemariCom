import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Tutor } from '../types';

interface TutorCardProps {
  tutor: Tutor;
  onPress: () => void;
  onBookPress: () => void;
  onViewProfilePress?: () => void;
}

export function TutorCard({ tutor, onPress, onBookPress, onViewProfilePress }: TutorCardProps) {
  const { colors, isDark, shadows } = useTheme();

  const authorName = tutor.author?.fullName || 'Tutor';
  const headline = tutor.headline || 'Instructor & Academic Tutor';
  const bio = tutor.bio || '';
  const primaryLocation = tutor.locations?.[0] || tutor.author?.institutionName || 'Campus';
  const availability = tutor.availability || 'Available on request';

  // Format delivery badge
  const renderDeliveryBadge = () => {
    let iconName: 'globe-outline' | 'location-outline' = 'globe-outline';
    let label = 'Online + In Person';

    if (tutor.tutoringType === 'online') {
      iconName = 'globe-outline';
      label = 'Online';
    } else if (tutor.tutoringType === 'in_person') {
      iconName = 'location-outline';
      label = 'In Person';
    }

    return (
      <View
        style={{
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
          borderColor: colors.borderSubtle,
        }}
        className="flex-row items-center px-2.5 py-1 rounded-full border mr-2 mt-2"
      >
        <Ionicons name={iconName} size={13} color={colors.textSecondary} style={{ marginRight: 4 }} />
        <Text style={{ color: colors.textSecondary }} className="text-[11px] font-medium">
          {label}
        </Text>
      </View>
    );
  };

  // Format pricing string
  const renderPricing = () => {
    const rate = tutor.hourlyRate ?? 0;
    const currency = tutor.currency || 'ETB';
    const unit = tutor.pricingType === 'per_session' ? 'session' : 'hr';

    if (tutor.pricingType === 'free') {
      return (
        <Text style={{ color: colors.textPrimary }} className="text-sm font-bold">
          Free
        </Text>
      );
    }

    if (tutor.pricingType === 'negotiable') {
      return (
        <Text style={{ color: colors.textPrimary }} className="text-sm font-bold">
          Negotiable
        </Text>
      );
    }

    return (
      <Text style={{ color: colors.textPrimary }} className="text-sm font-bold">
        {currency} {rate}
        <Text style={{ color: colors.textSecondary }} className="text-xs font-normal">
          {' '}/ {unit}
        </Text>
      </Text>
    );
  };

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      style={[
        shadows.card,
        {
          backgroundColor: colors.surface,
        },
      ]}
      className="mx-4 mb-4 p-4 rounded-2xl"
    >
      {/* Top Row: Avatar + Name & Specialty */}
      <View className="flex-row items-center">
        {/* Avatar */}
        <View
          style={{
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
            borderColor: colors.border,
          }}
          className="w-14 h-14 rounded-full overflow-hidden border mr-3.5 items-center justify-center"
        >
          {tutor.author?.avatarUrl ? (
            <Image
              source={{ uri: tutor.author.avatarUrl }}
              className="w-full h-full"
              resizeMode="cover"
            />
          ) : (
            <Text style={{ color: colors.textPrimary }} className="text-lg font-bold">
              {authorName.charAt(0).toUpperCase()}
            </Text>
          )}
        </View>

        {/* Name, Verified Badge, Headline */}
        <View className="flex-1 pr-1">
          <View className="flex-row items-center">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-base font-bold mr-1.5"
              numberOfLines={1}
            >
              {authorName}
            </Text>
            {tutor.isVerified && (
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={colors.textPrimary}
              />
            )}
          </View>
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs mt-0.5"
            numberOfLines={1}
          >
            {headline}
          </Text>
        </View>
      </View>

      {/* Middle: Bio snippet */}
      {bio ? (
        <Text
          style={{ color: colors.textSecondary }}
          className="text-xs mt-3 leading-relaxed"
          numberOfLines={2}
        >
          {bio}
        </Text>
      ) : null}

      {/* Badges Row */}
      <View className="flex-row flex-wrap items-center mt-2">
        {/* 1. Delivery Mode Badge */}
        {renderDeliveryBadge()}

        {/* 2. Campus / Location Badge */}
        {primaryLocation ? (
          <View
            style={{
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
              borderColor: colors.borderSubtle,
            }}
            className="flex-row items-center px-2.5 py-1 rounded-full border mr-2 mt-2"
          >
            <Ionicons name="location-outline" size={13} color={colors.textSecondary} style={{ marginRight: 4 }} />
            <Text style={{ color: colors.textSecondary }} className="text-[11px] font-medium">
              {primaryLocation}
            </Text>
          </View>
        ) : null}

        {/* 3. Availability Badge */}
        {availability ? (
          <View
            style={{
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
              borderColor: colors.borderSubtle,
            }}
            className="flex-row items-center px-2.5 py-1 rounded-full border mr-2 mt-2"
          >
            <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} style={{ marginRight: 4 }} />
            <Text style={{ color: colors.textSecondary }} className="text-[11px] font-medium">
              {availability}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Divider */}
      <View
        style={{ backgroundColor: colors.borderSubtle }}
        className="h-px w-full my-3.5"
      />

      {/* Bottom Row: Pricing & Action Buttons */}
      <View className="flex-row items-center justify-between">
        {/* Pricing */}
        {renderPricing()}

        {/* Actions */}
        <View className="flex-row items-center">
          {/* View Profile Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onViewProfilePress || onPress}
            style={{
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
              borderColor: colors.border,
            }}
            className="px-4 py-2 rounded-xl border mr-2"
          >
            <Text
              style={{ color: colors.textPrimary }}
              className="text-xs font-semibold"
            >
              View Profile
            </Text>
          </TouchableOpacity>

          {/* Book Button */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onBookPress}
            style={{
              backgroundColor: colors.active,
            }}
            className="px-5 py-2 rounded-xl shadow-xs"
          >
            <Text
              style={{ color: colors.activeText }}
              className="text-xs font-bold"
            >
              Book
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}

