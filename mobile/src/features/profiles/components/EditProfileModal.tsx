import React, { memo, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import { User } from '@/features/auth/types';
import { StudyLevel, UpdateProfileInput, FullProfileResponse } from '../types';
import { profileService } from '../services/profileService';
import { promptAvatarSelection } from '../utils/avatarPicker';

interface EditProfileModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (data: UpdateProfileInput) => Promise<void>;
  initialProfile?: FullProfileResponse | null;
  initialUser?: User | null;
  isSetupMode?: boolean; // When true, shows prominent "Skip Now" for registration onboarding
}

const STUDY_LEVEL_OPTIONS: { key: StudyLevel; label: string }[] = [
  { key: 'undergraduate', label: 'Undergraduate' },
  { key: 'masters', label: 'Masters' },
  { key: 'phd', label: 'PhD' },
  { key: 'high_school', label: 'High School' },
  { key: 'elementary', label: 'Elementary' },
  { key: 'diploma', label: 'Diploma' },
  { key: 'postgraduate', label: 'Postgraduate' },
  { key: 'other', label: 'Other' },
];

export const EditProfileModal = memo(function EditProfileModal({
  visible,
  onClose,
  onSave,
  initialProfile,
  initialUser,
  isSetupMode = false,
}: EditProfileModalProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const scrollViewRef = useRef<ScrollView>(null);

  // Form State
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [previewAvatarUrl, setPreviewAvatarUrl] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [bio, setBio] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [departmentName, setDepartmentName] = useState('');
  const [studyLevel, setStudyLevel] = useState<StudyLevel | undefined>(undefined);
  const [academicYear, setAcademicYear] = useState<number | undefined>(undefined);
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Dynamic keyboard height offset
  const [keyboardBottomPadding, setKeyboardBottomPadding] = useState(0);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => {
        setKeyboardBottomPadding(e.endCoordinates.height);
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setKeyboardBottomPadding(0);
      }
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (initialProfile) {
      setUsername(initialProfile.user?.username || initialUser?.username || '');
      setPhone(initialProfile.user?.phone || initialUser?.phone || '');
      setFullName(initialProfile.user?.full_name || initialUser?.full_name || '');
      const av = initialProfile.user?.avatar_url || initialUser?.avatar_url || '';
      setAvatarUrl(av);
      setPreviewAvatarUrl(av);
      setBio(initialProfile.user?.bio || initialUser?.bio || '');

      if (initialProfile.student_profile) {
        setInstitutionName(initialProfile.student_profile.institution_name || '');
        setDepartmentName(initialProfile.student_profile.department_name || '');
        setStudyLevel(initialProfile.student_profile.study_level || undefined);
        setAcademicYear(initialProfile.student_profile.academic_year ?? undefined);
        setPortfolioUrl(initialProfile.student_profile.portfolio_url || '');
      } else {
        setInstitutionName('');
        setDepartmentName('');
        setStudyLevel(undefined);
        setAcademicYear(undefined);
        setPortfolioUrl('');
      }
    } else if (initialUser) {
      setUsername(initialUser.username || '');
      setPhone(initialUser.phone || '');
      setFullName(initialUser.full_name || '');
      const av = initialUser.avatar_url || '';
      setAvatarUrl(av);
      setPreviewAvatarUrl(av);
      setBio(initialUser.bio || '');
      setInstitutionName('');
      setDepartmentName('');
      setStudyLevel(undefined);
      setAcademicYear(undefined);
      setPortfolioUrl('');
    } else {
      setUsername('');
      setPhone('');
      setFullName('');
      setAvatarUrl('');
      setPreviewAvatarUrl('');
      setBio('');
      setInstitutionName('');
      setDepartmentName('');
      setStudyLevel(undefined);
      setAcademicYear(undefined);
      setPortfolioUrl('');
    }
    setErrorMessage(null);
  }, [initialProfile, initialUser, visible]);

  const handlePickAvatar = async () => {
    const picked = await promptAvatarSelection();
    if (!picked) return;

    try {
      setIsUploadingAvatar(true);
      setPreviewAvatarUrl(picked.uri); // Instant optimistic preview

      const presign = await profileService.getAvatarPresignedUrl(
        picked.extension,
        picked.mimeType
      );
      await profileService.uploadAvatarToR2(
        presign.upload_url,
        picked.uri,
        picked.mimeType
      );

      setAvatarUrl(presign.key);
      setPreviewAvatarUrl(presign.public_url);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch (err: any) {
      console.error('[EditProfileModal] Avatar upload failed:', err);
      setErrorMessage(err?.message || 'Failed to upload photo. Please try again.');
      // Revert preview on failure
      setPreviewAvatarUrl(
        initialProfile?.user?.avatar_url || initialUser?.avatar_url || ''
      );
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await onSave({
        username: username.trim() || undefined,
        phone: phone.trim() || undefined,
        full_name: fullName.trim() || undefined,
        avatar_url: avatarUrl.trim() || undefined,
        bio: bio.trim() || undefined,
        study_level: studyLevel,
        academic_year: academicYear,
        portfolio_url: portfolioUrl.trim() || undefined,
      });
      onClose();
    } catch (err: any) {
      const msg = err?.message || 'Failed to save profile. Please check your inputs.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 150);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 16),
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
          keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
        >
          {/* Header */}
          <View
            style={{
              borderBottomColor: colors.border,
              borderBottomWidth: 1,
              backgroundColor: colors.surface,
            }}
            className="flex-row items-center justify-between px-4 pb-3 pt-1"
          >
            <Pressable
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              className="p-1 active:opacity-60"
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Ionicons
                name="close"
                size={24}
                color={colors.iconPrimary}
              />
            </Pressable>

            <Text
              style={{ color: colors.textPrimary }}
              className="text-base font-bold"
            >
              {isSetupMode ? 'Profile Setup' : 'Edit Profile'}
            </Text>

            {isSetupMode ? (
              <Pressable
                onPress={onClose}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                className="py-1.5 px-3 rounded-full active:opacity-70"
                style={{
                  backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.07)',
                  borderColor: colors.border,
                  borderWidth: 1,
                }}
                accessibilityRole="button"
                accessibilityLabel="Skip profile setup"
              >
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-xs font-bold"
                >
                  Skip Now
                </Text>
              </Pressable>
            ) : (
              <View style={{ width: 28 }} />
            )}
          </View>

          {/* Form ScrollView */}
          <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            <ScrollView
              ref={scrollViewRef}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              automaticallyAdjustKeyboardInsets={true}
              contentContainerStyle={{
                padding: 20,
                paddingBottom: Math.max(keyboardBottomPadding, insets.bottom) + 80,
              }}
            >
              {/* Error banner */}
              {errorMessage && (
                <View
                  style={{
                    backgroundColor: isDark ? 'rgba(229,57,53,0.12)' : 'rgba(229,57,53,0.08)',
                    borderColor: colors.danger,
                    borderWidth: 1,
                  }}
                  className="p-3 mb-4 rounded-xl"
                >
                  <Text
                    style={{ color: colors.danger }}
                    className="text-xs font-medium text-center"
                  >
                    {errorMessage}
                  </Text>
                </View>
              )}

              {/* Avatar Photo Picker */}
              <View className="items-center mb-6">
                <View className="relative">
                  <Pressable
                    onPress={handlePickAvatar}
                    disabled={isUploadingAvatar}
                    style={{
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      borderWidth: 2,
                    }}
                    className="w-24 h-24 rounded-full overflow-hidden items-center justify-center active:opacity-85 shadow-sm"
                    accessibilityRole="button"
                    accessibilityLabel="Select profile avatar"
                  >
                    {previewAvatarUrl ? (
                      <Image
                        source={{ uri: previewAvatarUrl }}
                        className="w-full h-full"
                        resizeMode="cover"
                      />
                    ) : (
                      <Ionicons
                        name="person"
                        size={44}
                        color={colors.iconSecondary}
                      />
                    )}

                    {isUploadingAvatar && (
                      <View
                        style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)' }}
                        className="absolute inset-0 items-center justify-center z-10"
                      >
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      </View>
                    )}
                  </Pressable>

                  {/* Camera Icon Badge */}
                  <Pressable
                    onPress={handlePickAvatar}
                    disabled={isUploadingAvatar}
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      right: 0,
                      backgroundColor: colors.active,
                      borderColor: colors.surface,
                      borderWidth: 2,
                    }}
                    className="w-8 h-8 rounded-full items-center justify-center shadow-md active:opacity-75"
                    accessibilityRole="button"
                    accessibilityLabel="Pick photo"
                  >
                    {isUploadingAvatar ? (
                      <ActivityIndicator size="small" color={colors.activeText} />
                    ) : (
                      <Ionicons
                        name="camera"
                        size={15}
                        color={colors.activeText}
                      />
                    )}
                  </Pressable>
                </View>

                <Pressable
                  onPress={handlePickAvatar}
                  disabled={isUploadingAvatar}
                  className="mt-2.5 py-1 px-3 active:opacity-60"
                  accessibilityRole="button"
                >
                  <Text
                    style={{ color: colors.active }}
                    className="text-xs font-bold"
                  >
                    {isUploadingAvatar
                      ? 'Uploading photo...'
                      : previewAvatarUrl
                      ? 'Change Photo'
                      : 'Add Profile Photo'}
                  </Text>
                </Pressable>
              </View>

              {/* Username */}
              <View className="mb-4">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs font-semibold mb-1.5 uppercase tracking-wider"
                >
                  Username
                </Text>
                <TextInput
                  value={username}
                  onChangeText={setUsername}
                  placeholder="e.g. feysel_yassin"
                  placeholderTextColor={colors.iconSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    color: colors.textPrimary,
                  }}
                  className="w-full px-4 py-3 rounded-xl text-sm font-medium"
                />
              </View>

              {/* Full Name */}
              <View className="mb-4">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs font-semibold mb-1.5 uppercase tracking-wider"
                >
                  Full Name
                </Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="e.g. Feysel Yassin"
                  placeholderTextColor={colors.iconSecondary}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    color: colors.textPrimary,
                  }}
                  className="w-full px-4 py-3 rounded-xl text-sm font-medium"
                />
              </View>

              {/* Phone Number */}
              <View className="mb-4">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs font-semibold mb-1.5 uppercase tracking-wider"
                >
                  Phone Number
                </Text>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="e.g. +251912345678"
                  placeholderTextColor={colors.iconSecondary}
                  keyboardType="phone-pad"
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    color: colors.textPrimary,
                  }}
                  className="w-full px-4 py-3 rounded-xl text-sm font-medium"
                />
              </View>

              {/* Avatar Image URL */}
              <View className="mb-4">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs font-semibold mb-1.5 uppercase tracking-wider"
                >
                  Avatar Image URL (Optional)
                </Text>
                <TextInput
                  value={avatarUrl}
                  onChangeText={setAvatarUrl}
                  placeholder="https://example.com/avatar.jpg"
                  placeholderTextColor={colors.iconSecondary}
                  autoCapitalize="none"
                  keyboardType="url"
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    color: colors.textPrimary,
                  }}
                  className="w-full px-4 py-3 rounded-xl text-sm font-medium"
                />
              </View>

              {/* Bio */}
              <View className="mb-4">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs font-semibold mb-1.5 uppercase tracking-wider"
                >
                  Bio
                </Text>
                <TextInput
                  value={bio}
                  onChangeText={setBio}
                  placeholder="Write a brief intro about yourself..."
                  placeholderTextColor={colors.iconSecondary}
                  multiline
                  numberOfLines={3}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    color: colors.textPrimary,
                    minHeight: 75,
                  }}
                  className="w-full px-4 py-3 rounded-xl text-sm font-medium"
                />
              </View>

              {/* School and Department commented out pending institution module */}
              {/*
              <View className="mb-4">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs font-semibold mb-1.5 uppercase tracking-wider"
                >
                  School / University
                </Text>
                <TextInput
                  value={institutionName}
                  onChangeText={setInstitutionName}
                  placeholder="e.g. ASTU, AAU, etc."
                  placeholderTextColor={colors.iconSecondary}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    color: colors.textPrimary,
                  }}
                  className="w-full px-4 py-3 rounded-xl text-sm font-medium"
                />
              </View>

              <View className="mb-4">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs font-semibold mb-1.5 uppercase tracking-wider"
                >
                  Department
                </Text>
                <TextInput
                  value={departmentName}
                  onChangeText={setDepartmentName}
                  placeholder="e.g. Computer Science & Engineering"
                  placeholderTextColor={colors.iconSecondary}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    color: colors.textPrimary,
                  }}
                  className="w-full px-4 py-3 rounded-xl text-sm font-medium"
                />
              </View>
              */}

              {/* Study Level (Degrees) */}
              <View className="mb-4">
                <View className="flex-row items-center justify-between mb-1.5">
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs font-semibold uppercase tracking-wider"
                  >
                    Study Level / Degree
                  </Text>
                  {studyLevel && (
                    <Pressable
                      onPress={() => setStudyLevel(undefined)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      className="active:opacity-60"
                    >
                      <Text
                        style={{ color: colors.textTertiary }}
                        className="text-[11px]"
                      >
                        Clear
                      </Text>
                    </Pressable>
                  )}
                </View>
                <View className="flex-row flex-wrap gap-2 pt-1">
                  {STUDY_LEVEL_OPTIONS.map((opt) => {
                    const isSelected = studyLevel === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => {
                          setStudyLevel((prev) => (prev === opt.key ? undefined : opt.key));
                        }}
                        style={{
                          borderColor: isSelected ? colors.active : colors.border,
                          backgroundColor: isSelected ? colors.active : colors.surface,
                        }}
                        className="px-3.5 py-2 rounded-full border active:opacity-75"
                      >
                        <Text
                          style={{
                            color: isSelected ? colors.activeText : colors.textSecondary,
                            fontWeight: isSelected ? '700' : '500',
                          }}
                          className="text-xs"
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Academic Year Chips (1st to 6th Year) */}
              <View className="mb-4">
                <View className="flex-row items-center justify-between mb-1.5">
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs font-semibold uppercase tracking-wider"
                  >
                    Academic Year
                  </Text>
                  {academicYear && (
                    <Pressable
                      onPress={() => setAcademicYear(undefined)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      className="active:opacity-60"
                    >
                      <Text
                        style={{ color: colors.textTertiary }}
                        className="text-[11px]"
                      >
                        Clear
                      </Text>
                    </Pressable>
                  )}
                </View>
                <View className="flex-row gap-2 pt-1">
                  {[1, 2, 3, 4, 5, 6].map((yr) => {
                    const isSelected = academicYear === yr;
                    const suffix = yr === 1 ? 'st' : yr === 2 ? 'nd' : yr === 3 ? 'rd' : 'th';
                    return (
                      <Pressable
                        key={yr}
                        onPress={() => {
                          setAcademicYear((prev) => (prev === yr ? undefined : yr));
                        }}
                        style={{
                          borderColor: isSelected ? colors.active : colors.border,
                          backgroundColor: isSelected ? colors.active : colors.surface,
                        }}
                        className="flex-1 py-2 rounded-xl border items-center justify-center active:opacity-75"
                      >
                        <Text
                          style={{
                            color: isSelected ? colors.activeText : colors.textSecondary,
                            fontWeight: isSelected ? '700' : '500',
                          }}
                          className="text-xs"
                        >
                          {yr}{suffix}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Portfolio URL with automatic scroll into view on focus */}
              <View className="mb-6">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs font-semibold mb-1.5 uppercase tracking-wider"
                >
                  Portfolio URL
                </Text>
                <TextInput
                  value={portfolioUrl}
                  onChangeText={setPortfolioUrl}
                  placeholder="https://github.com/username"
                  placeholderTextColor={colors.iconSecondary}
                  autoCapitalize="none"
                  keyboardType="url"
                  onFocus={scrollToBottom}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                    color: colors.textPrimary,
                  }}
                  className="w-full px-4 py-3 rounded-xl text-sm font-medium"
                />
              </View>

              {/* Submit Button */}
              <Pressable
                onPress={handleSave}
                disabled={isSubmitting}
                style={{
                  backgroundColor: colors.active,
                }}
                className="w-full py-3.5 rounded-2xl items-center justify-center active:opacity-85 shadow-md mb-3"
              >
                <Text
                  style={{ color: colors.activeText }}
                  className="text-sm font-bold"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : isSetupMode
                    ? 'Complete Setup'
                    : 'Save Profile'}
                </Text>
              </Pressable>

              {/* Explicit bottom Skip option in Setup Mode */}
              {isSetupMode && (
                <Pressable
                  onPress={onClose}
                  disabled={isSubmitting}
                  className="w-full py-2.5 items-center justify-center active:opacity-60 mb-6"
                  accessibilityRole="button"
                  accessibilityLabel="Skip profile setup for now"
                >
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-sm font-semibold"
                  >
                    Skip for now
                  </Text>
                </Pressable>
              )}
            </ScrollView>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
});

export default EditProfileModal;
