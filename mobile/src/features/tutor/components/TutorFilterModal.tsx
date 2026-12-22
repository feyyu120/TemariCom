import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { ListTutorsFilter, PricingType } from '../types';

interface TutorFilterModalProps {
  visible: boolean;
  filter: ListTutorsFilter;
  onClose: () => void;
  onApply: (newFilter: Partial<ListTutorsFilter>) => void;
  onReset: () => void;
}

function TutorFilterModalContent({
  visible,
  filter,
  onClose,
  onApply,
  onReset,
}: TutorFilterModalProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [minRating, setMinRating] = useState<number | undefined>(filter.minRating);
  const [pricingType, setPricingType] = useState<PricingType | 'all'>(filter.pricingType || 'all');
  const [maxRate, setMaxRate] = useState<number | undefined>(filter.maxRate);
  const [sortBy, setSortBy] = useState<string>(filter.sortBy || 'rating');

  const ratingOptions = [
    { label: 'All', value: undefined },
    { label: '4.0+ ★', value: 4.0 },
    { label: '4.5+ ★', value: 4.5 },
    { label: '4.8+ ★', value: 4.8 },
  ];

  const pricingOptions: { label: string; value: PricingType | 'all' }[] = [
    { label: 'All', value: 'all' },
    { label: 'Per Session', value: 'per_session' },
    { label: 'Hourly', value: 'hourly' },
    { label: 'Free', value: 'free' },
  ];

  const maxRateOptions = [
    { label: 'Any Price', value: undefined },
    { label: 'Under 100 ETB', value: 100 },
    { label: 'Under 150 ETB', value: 150 },
    { label: 'Under 200 ETB', value: 200 },
    { label: 'Under 300 ETB', value: 300 },
  ];

  const sortOptions = [
    { label: 'Highest Rated', value: 'rating' },
    { label: 'Price: Low to High', value: 'price_low' },
    { label: 'Price: High to Low', value: 'price_high' },
    { label: 'Recently Joined', value: 'newest' },
  ];

  const handleApply = () => {
    onApply({
      minRating,
      pricingType,
      maxRate,
      sortBy: sortBy as any,
    });
    onClose();
  };

  const handleReset = () => {
    setMinRating(undefined);
    setPricingType('all');
    setMaxRate(undefined);
    setSortBy('rating');
    onReset();
    onClose();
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
            maxHeight: '85%',
          }}
          className="rounded-t-3xl border-t overflow-hidden"
        >
          {/* Header */}
          <View
            style={{
              borderColor: colors.borderSubtle,
              paddingTop: 12,
            }}
            className="px-4 pb-3 border-b flex-row items-center justify-between"
          >
            <Text
              style={{ color: colors.textPrimary }}
              className="text-base font-bold"
            >
              Filter & Sort Tutors
            </Text>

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

          {/* Body */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
            className="p-4"
          >
            {/* Sort By */}
            <View className="mb-5">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-2">
                Sort By
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {sortOptions.map((opt) => {
                  const isSelected = sortBy === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      activeOpacity={0.8}
                      onPress={() => setSortBy(opt.value)}
                      style={{
                        backgroundColor: isSelected
                          ? colors.active
                          : isDark
                          ? 'rgba(255, 255, 255, 0.05)'
                          : 'rgba(0, 0, 0, 0.04)',
                        borderColor: isSelected ? colors.active : colors.border,
                      }}
                      className="px-3.5 py-2 rounded-xl border"
                    >
                      <Text
                        style={{
                          color: isSelected ? colors.activeText : colors.textPrimary,
                        }}
                        className="text-xs font-semibold"
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Minimum Rating */}
            <View className="mb-5">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-2">
                Minimum Rating
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {ratingOptions.map((opt, idx) => {
                  const isSelected = minRating === opt.value;
                  return (
                    <TouchableOpacity
                      key={idx}
                      activeOpacity={0.8}
                      onPress={() => setMinRating(opt.value)}
                      style={{
                        backgroundColor: isSelected
                          ? colors.active
                          : isDark
                          ? 'rgba(255, 255, 255, 0.05)'
                          : 'rgba(0, 0, 0, 0.04)',
                        borderColor: isSelected ? colors.active : colors.border,
                      }}
                      className="px-3.5 py-2 rounded-xl border"
                    >
                      <Text
                        style={{
                          color: isSelected ? colors.activeText : colors.textPrimary,
                        }}
                        className="text-xs font-semibold"
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Pricing Type */}
            <View className="mb-5">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-2">
                Pricing Structure
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {pricingOptions.map((opt) => {
                  const isSelected = pricingType === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      activeOpacity={0.8}
                      onPress={() => setPricingType(opt.value)}
                      style={{
                        backgroundColor: isSelected
                          ? colors.active
                          : isDark
                          ? 'rgba(255, 255, 255, 0.05)'
                          : 'rgba(0, 0, 0, 0.04)',
                        borderColor: isSelected ? colors.active : colors.border,
                      }}
                      className="px-3.5 py-2 rounded-xl border"
                    >
                      <Text
                        style={{
                          color: isSelected ? colors.activeText : colors.textPrimary,
                        }}
                        className="text-xs font-semibold"
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Max Budget */}
            <View className="mb-5">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-2">
                Budget Limit
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {maxRateOptions.map((opt, idx) => {
                  const isSelected = maxRate === opt.value;
                  return (
                    <TouchableOpacity
                      key={idx}
                      activeOpacity={0.8}
                      onPress={() => setMaxRate(opt.value)}
                      style={{
                        backgroundColor: isSelected
                          ? colors.active
                          : isDark
                          ? 'rgba(255, 255, 255, 0.05)'
                          : 'rgba(0, 0, 0, 0.04)',
                        borderColor: isSelected ? colors.active : colors.border,
                      }}
                      className="px-3.5 py-2 rounded-xl border"
                    >
                      <Text
                        style={{
                          color: isSelected ? colors.activeText : colors.textPrimary,
                        }}
                        className="text-xs font-semibold"
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          {/* Bottom Actions */}
          <View
            style={{
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.borderSubtle,
              paddingBottom: insets.bottom > 0 ? insets.bottom + 6 : 16,
            }}
            className="p-4 border-t flex-row items-center gap-3"
          >
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleReset}
              style={{
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
                borderColor: colors.border,
              }}
              className="flex-1 py-3 rounded-xl border items-center justify-center"
            >
              <Text
                style={{ color: colors.textPrimary }}
                className="text-xs font-semibold"
              >
                Reset
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleApply}
              style={{
                backgroundColor: colors.active,
              }}
              className="flex-2 py-3 rounded-xl items-center justify-center shadow-xs"
            >
              <Text
                style={{ color: colors.activeText }}
                className="text-xs font-bold"
              >
                Apply Filters
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function TutorFilterModal(props: TutorFilterModalProps) {
  if (!props.visible) return null;
  return <TutorFilterModalContent {...props} />;
}

