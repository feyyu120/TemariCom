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
import { CreateBookingInput, Tutor, TutoringType } from '../types';

interface BookTutorModalProps {
  visible: boolean;
  tutor: Tutor | null;
  onClose: () => void;
  onSubmit: (tutorId: string, input: CreateBookingInput) => Promise<void>;
  isLoading?: boolean;
}

export function BookTutorModal({
  visible,
  tutor,
  onClose,
  onSubmit,
  isLoading,
}: BookTutorModalProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [subject, setSubject] = useState('');
  const [tutoringType, setTutoringType] = useState<TutoringType>('hybrid');
  const [preferredSchedule, setPreferredSchedule] = useState('');
  const [message, setMessage] = useState('');

  if (!tutor) return null;

  const handleSubmit = async () => {
    if (!subject.trim()) {
      Alert.alert('Required', 'Please enter the subject or topic you need help with.');
      return;
    }
    if (!message.trim()) {
      Alert.alert('Required', 'Please write a brief message or describe your goals.');
      return;
    }

    try {
      await onSubmit(tutor.id, {
        subject: subject.trim(),
        tutoringType,
        preferredSchedule: preferredSchedule.trim() || undefined,
        message: message.trim(),
      });
      // Reset form
      setSubject('');
      setMessage('');
      setPreferredSchedule('');
      onClose();
    } catch (err: any) {
      Alert.alert('Booking Error', err?.message || 'Could not send booking request. Please try again.');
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
                Book Session
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs"
              >
                with {tutor.author?.fullName}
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
            {/* Tutor Rate Card */}
            <View
              style={{
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.03)',
                borderColor: colors.borderSubtle,
              }}
              className="p-3 rounded-2xl border flex-row items-center justify-between mb-4"
            >
              <View>
                <Text style={{ color: colors.textPrimary }} className="text-xs font-semibold">
                  {tutor.headline}
                </Text>
                <Text style={{ color: colors.textSecondary }} className="text-[11px] mt-0.5">
                  {tutor.locations.join(' • ')}
                </Text>
              </View>
              <Text style={{ color: colors.textPrimary }} className="text-sm font-bold">
                {tutor.currency} {tutor.hourlyRate ?? 0}
                <Text style={{ color: colors.textSecondary }} className="text-[11px] font-normal">
                  {' '}/ {tutor.pricingType === 'per_session' ? 'session' : 'hr'}
                </Text>
              </Text>
            </View>

            {/* Subject / Topic Field */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-xs font-bold mb-1.5"
              >
                Subject / Topic *
              </Text>
              <TextInput
                value={subject}
                onChangeText={setSubject}
                placeholder="e.g. Calculus II, Data Structures, Physics"
                placeholderTextColor={colors.textTertiary}
                style={{
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-3.5 py-3 rounded-xl border text-sm"
              />
            </View>

            {/* Delivery Mode Field */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-xs font-bold mb-1.5"
              >
                Preferred Delivery Mode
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

            {/* Preferred Schedule Field */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-xs font-bold mb-1.5"
              >
                Preferred Day / Time
              </Text>
              <TextInput
                value={preferredSchedule}
                onChangeText={setPreferredSchedule}
                placeholder="e.g. Tomorrow 4 PM, Weekday evenings"
                placeholderTextColor={colors.textTertiary}
                style={{
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-3.5 py-3 rounded-xl border text-sm"
              />
            </View>

            {/* Message / Learning Goals Field */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textPrimary }}
                className="text-xs font-bold mb-1.5"
              >
                Message & Learning Goals *
              </Text>
              <TextInput
                value={message}
                onChangeText={setMessage}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                placeholder="Describe what chapters or problem sets you want to cover..."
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

          {/* Sticky Bottom Submit Button */}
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
                  <Ionicons name="send" size={16} color={colors.activeText} style={{ marginRight: 6 }} />
                  <Text
                    style={{ color: colors.activeText }}
                    className="text-sm font-bold"
                  >
                    Send Booking Request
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
