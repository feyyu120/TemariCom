import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { CreateTutorProfileInput, PricingType, TutoringType } from '../types';

interface ApplyTutorModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (input: CreateTutorProfileInput) => Promise<void>;
  isLoading?: boolean;
}

export function ApplyTutorModal({
  visible,
  onClose,
  onSubmit,
  isLoading,
}: ApplyTutorModalProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [tutoringType, setTutoringType] = useState<TutoringType>('hybrid');
  const [subjectsText, setSubjectsText] = useState('');
  const [locationsText, setLocationsText] = useState('');
  const [pricingType, setPricingType] = useState<PricingType>('hourly');
  const [rateText, setRateText] = useState('150');
  const [experienceText, setExperienceText] = useState('1');
  const [availability, setAvailability] = useState('');
  const [phone, setPhone] = useState('');
  const [telegramUsername, setTelegramUsername] = useState('');

  const handleSubmit = async () => {
    if (!headline.trim()) {
      Alert.alert('Required', 'Please enter a professional headline (e.g. "Mathematics & Calculus Tutor").');
      return;
    }
    if (!bio.trim() || bio.trim().length < 10) {
      Alert.alert('Required', 'Please provide a detailed bio of at least 10 characters.');
      return;
    }
    const subjects = subjectsText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (subjects.length === 0) {
      Alert.alert('Required', 'Please enter at least one subject (separated by commas).');
      return;
    }

    const locations = locationsText
      .split(',')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const parsedRate = parseFloat(rateText) || 0;
    const parsedExp = parseInt(experienceText, 10) || 0;

    try {
      await onSubmit({
        headline: headline.trim(),
        bio: bio.trim(),
        tutoringType,
        subjects,
        locations,
        pricingType,
        hourlyRate: parsedRate,
        currency: 'ETB',
        experienceYears: parsedExp,
        availability: availability.trim() || undefined,
        phone: phone.trim() || undefined,
        telegramUsername: telegramUsername.trim() || undefined,
      });
      onClose();
    } catch (err: any) {
      Alert.alert('Application Failed', err?.message || 'Could not submit tutor application. Please try again.');
    }
  };

  const deliveryOptions: { label: string; value: TutoringType; icon: 'globe-outline' | 'location-outline' | 'people-outline' }[] = [
    { label: 'Online', value: 'online', icon: 'globe-outline' },
    { label: 'In Person', value: 'in_person', icon: 'location-outline' },
    { label: 'Hybrid', value: 'hybrid', icon: 'people-outline' },
  ];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior="padding"
        className="flex-1 justify-end bg-black/60"
      >
        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            maxHeight: '92%',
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
            <View>
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-bold"
              >
                Apply to be a Tutor
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs"
              >
                Share your knowledge and earn on campus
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

          {/* Form */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
            className="p-4"
          >
            {/* Headline */}
            <View className="mb-4">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                Headline / Specialty *
              </Text>
              <TextInput
                value={headline}
                onChangeText={setHeadline}
                placeholder="e.g. Software Engineering & Python Tutor"
                placeholderTextColor={colors.textTertiary}
                style={{
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-3.5 py-3 rounded-xl border text-sm"
              />
            </View>

            {/* Delivery Mode */}
            <View className="mb-4">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                Delivery Mode *
              </Text>
              <View className="flex-row gap-2">
                {deliveryOptions.map((opt) => {
                  const isSelected = tutoringType === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      activeOpacity={0.8}
                      onPress={() => setTutoringType(opt.value)}
                      style={{
                        backgroundColor: isSelected
                          ? colors.active
                          : isDark
                          ? 'rgba(255, 255, 255, 0.05)'
                          : 'rgba(0, 0, 0, 0.04)',
                        borderColor: isSelected ? colors.active : colors.border,
                      }}
                      className="flex-1 py-2.5 rounded-xl border items-center justify-center flex-row"
                    >
                      <Ionicons
                        name={opt.icon}
                        size={14}
                        color={isSelected ? colors.activeText : colors.textSecondary}
                        style={{ marginRight: 5 }}
                      />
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

            {/* Subjects */}
            <View className="mb-4">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                Subjects / Skills (comma separated) *
              </Text>
              <TextInput
                value={subjectsText}
                onChangeText={setSubjectsText}
                placeholder="e.g. Calculus I, Python, Data Structures"
                placeholderTextColor={colors.textTertiary}
                style={{
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-3.5 py-3 rounded-xl border text-sm"
              />
            </View>

            {/* Locations */}
            <View className="mb-4">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                Locations / Campuses (comma separated)
              </Text>
              <TextInput
                value={locationsText}
                onChangeText={setLocationsText}
                placeholder="e.g. ASTU, Addis Ababa, Online"
                placeholderTextColor={colors.textTertiary}
                style={{
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-3.5 py-3 rounded-xl border text-sm"
              />
            </View>

            {/* Pricing & Rate */}
            <View className="flex-row gap-3 mb-4">
              <View className="flex-1">
                <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                  Rate (ETB)
                </Text>
                <TextInput
                  value={rateText}
                  onChangeText={setRateText}
                  keyboardType="numeric"
                  placeholder="150"
                  placeholderTextColor={colors.textTertiary}
                  style={{
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  }}
                  className="px-3.5 py-3 rounded-xl border text-sm"
                />
              </View>

              <View className="flex-1">
                <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                  Experience (Years)
                </Text>
                <TextInput
                  value={experienceText}
                  onChangeText={setExperienceText}
                  keyboardType="numeric"
                  placeholder="2"
                  placeholderTextColor={colors.textTertiary}
                  style={{
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  }}
                  className="px-3.5 py-3 rounded-xl border text-sm"
                />
              </View>
            </View>

            {/* Availability */}
            <View className="mb-4">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                Availability Schedule
              </Text>
              <TextInput
                value={availability}
                onChangeText={setAvailability}
                placeholder="e.g. Available Today, Weekdays after 4 PM"
                placeholderTextColor={colors.textTertiary}
                style={{
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-3.5 py-3 rounded-xl border text-sm"
              />
            </View>

            {/* Telegram Username & Phone */}
            <View className="flex-row gap-3 mb-4">
              <View className="flex-1">
                <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                  Telegram Username
                </Text>
                <TextInput
                  value={telegramUsername}
                  onChangeText={setTelegramUsername}
                  autoCapitalize="none"
                  placeholder="@your_username"
                  placeholderTextColor={colors.textTertiary}
                  style={{
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  }}
                  className="px-3.5 py-3 rounded-xl border text-sm"
                />
              </View>

              <View className="flex-1">
                <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                  Phone Number
                </Text>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="+251..."
                  placeholderTextColor={colors.textTertiary}
                  style={{
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  }}
                  className="px-3.5 py-3 rounded-xl border text-sm"
                />
              </View>
            </View>

            {/* Detailed Bio */}
            <View className="mb-4">
              <Text style={{ color: colors.textPrimary }} className="text-xs font-bold mb-1.5">
                About You & Teaching Approach *
              </Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                placeholder="Explain your academic background, tutoring experience, and how you help students succeed..."
                placeholderTextColor={colors.textTertiary}
                style={{
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  minHeight: 90,
                }}
                className="p-3.5 rounded-xl border text-sm"
              />
            </View>
          </ScrollView>

          {/* Sticky Bottom Submit */}
          <View
            style={{
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.borderSubtle,
              paddingBottom: insets.bottom > 0 ? insets.bottom + 6 : 16,
            }}
            className="p-4 border-t"
          >
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleSubmit}
              disabled={isLoading}
              style={{
                backgroundColor: colors.active,
              }}
              className="w-full py-3.5 rounded-xl items-center justify-center flex-row shadow-sm"
            >
              {isLoading ? (
                <ActivityIndicator size="small" color={colors.activeText} />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={17} color={colors.activeText} style={{ marginRight: 6 }} />
                  <Text
                    style={{ color: colors.activeText }}
                    className="text-sm font-bold"
                  >
                    Submit Application
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
