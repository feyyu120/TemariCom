import React, { memo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { LostFoundItem, LostFoundType } from '@/features/lostfound/types';
import { lostFoundService } from '@/features/lostfound/services/lostFoundService';
import { useCreateLostFoundItem } from '@/features/lostfound/hooks/useLostFoundQuery';
import { useTheme } from '@/theme';

interface PostItemModalProps {
  visible: boolean;
  onClose: () => void;
  onItemCreated: (item: LostFoundItem) => void;
}

export const PostItemModal = memo(function PostItemModal({
  visible,
  onClose,
  onItemCreated,
}: PostItemModalProps) {
  const { colors, isDark } = useTheme();
  const createMutation = useCreateLostFoundItem();

  const [type, setType] = useState<LostFoundType>('lost');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [eventDate, setEventDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [phoneNumber, setPhoneNumber] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setType('lost');
    setTitle('');
    setDescription('');
    setLocation('');
    setPhoneNumber('');
    setImageUri(null);
  };

  const handlePickImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Permission Needed',
          'Please allow access to your photo library to attach photos of the item.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setImageUri(result.assets[0].uri);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const handleSubmit = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle || trimmedTitle.length < 2) {
      Alert.alert('Validation Error', 'Please enter a descriptive title (at least 2 characters).');
      return;
    }

    setIsSubmitting(true);
    try {
      let uploadedKey: string | undefined;

      // 1. Upload photo directly to Cloudflare R2 if selected
      if (imageUri) {
        try {
          const uploadRes = await lostFoundService.uploadPhoto(imageUri);
          uploadedKey = uploadRes.key;
        } catch (uploadErr: any) {
          console.error('[PostItemModal] Photo upload failed:', uploadErr);
          Alert.alert(
            'Photo Upload Failed',
            uploadErr?.message || 'Failed to upload photo to storage. Please try again or remove photo.'
          );
          setIsSubmitting(false);
          return;
        }
      }

      // 2. Create post
      const newItem = await createMutation.mutateAsync({
        type,
        title: trimmedTitle,
        description: description.trim() || undefined,
        location: location.trim() || undefined,
        event_date: eventDate.trim() || undefined,
        phone_number: phoneNumber.trim() || undefined,
        image_key: uploadedKey,
      });

      onItemCreated(newItem);
      resetForm();
      onClose();
    } catch (err: any) {
      Alert.alert('Submission Failed', err.message || 'Could not create post. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={{ backgroundColor: colors.background }}
        className="flex-1"
        edges={['top', 'bottom']}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1"
        >
          {/* Header */}
          <View
            style={{ borderBottomColor: colors.border }}
            className="flex-row items-center justify-between px-4 py-3 border-b"
          >
            <Pressable hitSlop={8} onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.textPrimary} />
            </Pressable>

            <Text
              style={{ color: colors.textPrimary }}
              className="text-lg font-bold"
            >
              Post Lost & Found Item
            </Text>

            <Pressable
              disabled={isSubmitting}
              onPress={handleSubmit}
              style={{
                backgroundColor: colors.active,
                opacity: isSubmitting ? 0.6 : 1,
              }}
              className="px-4 py-1.5 rounded-full"
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={colors.activeText} />
              ) : (
                <Text style={{ color: colors.activeText }} className="font-bold text-sm">Publish</Text>
              )}
            </Pressable>
          </View>

          <ScrollView
            className="flex-1"
            contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. Type Switcher: Lost vs Found */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm uppercase font-bold tracking-wider mb-2"
              >
                Item Type
              </Text>
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
                className="flex-row p-1 rounded-xl border"
              >
                <Pressable
                  onPress={() => setType('lost')}
                  style={{
                    backgroundColor: type === 'lost' ? colors.active : 'transparent',
                  }}
                  className="flex-1 py-2.5 rounded-lg items-center"
                >
                  <Text
                    style={{
                      color: type === 'lost' ? colors.activeText : colors.textSecondary,
                    }}
                    className="text-sm font-bold"
                  >
                    I Lost Something
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setType('found')}
                  style={{
                    backgroundColor: type === 'found' ? colors.active : 'transparent',
                  }}
                  className="flex-1 py-2.5 rounded-lg items-center"
                >
                  <Text
                    style={{
                      color: type === 'found' ? colors.activeText : colors.textSecondary,
                    }}
                    className="text-sm font-bold"
                  >
                    I Found Something
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* 2. Photo Upload Box */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm uppercase font-bold tracking-wider mb-2"
              >
                Photo (Optional)
              </Text>

              {imageUri ? (
                <View
                  style={{ borderColor: colors.border }}
                  className="w-full h-48 rounded-2xl overflow-hidden border relative"
                >
                  <Image
                    source={{ uri: imageUri }}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="cover"
                  />
                  <Pressable
                    onPress={() => setImageUri(null)}
                    className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 items-center justify-center"
                  >
                    <Ionicons name="trash" size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={handlePickImage}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                  className="w-full h-32 rounded-2xl border-dashed border items-center justify-center active:opacity-90"
                >
                  <Ionicons name="camera-outline" size={32} color={colors.textSecondary} />
                  <Text style={{ color: colors.textSecondary }} className="text-sm mt-2 font-medium">
                    Tap to upload photo from gallery
                  </Text>
                </Pressable>
              )}
            </View>

            {/* 3. Title */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm uppercase font-bold tracking-wider mb-1.5"
              >
                Item Title *
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="ID"
                placeholderTextColor={colors.iconSecondary}
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-4 py-3.5 rounded-xl border text-base font-medium"
              />
            </View>

            {/* 4. Location */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm uppercase font-bold tracking-wider mb-1.5"
              >
                Location
              </Text>
              <TextInput
                value={location}
                onChangeText={setLocation}
                placeholder="Central Library"
                placeholderTextColor={colors.iconSecondary}
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-4 py-3.5 rounded-xl border text-base font-medium"
              />
            </View>

            {/* 5. Event Date */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm uppercase font-bold tracking-wider mb-1.5"
              >
                Date (YYYY-MM-DD)
              </Text>
              <TextInput
                value={eventDate}
                onChangeText={setEventDate}
                placeholder="2026-10-20"
                placeholderTextColor={colors.iconSecondary}
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-4 py-3.5 rounded-xl border text-base font-medium"
              />
            </View>

            {/* 6. Phone Number */}
            <View className="mb-4">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm uppercase font-bold tracking-wider mb-1.5"
              >
                Contact Phone Number
              </Text>
              <TextInput
                value={phoneNumber}
                onChangeText={setPhoneNumber}
                placeholder="+251 912 345 678"
                placeholderTextColor={colors.iconSecondary}
                keyboardType="phone-pad"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="px-4 py-3.5 rounded-xl border text-base font-medium"
              />
            </View>

            {/* 7. Description */}
            <View className="mb-6">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm uppercase font-bold tracking-wider mb-1.5"
              >
                Description (Optional)
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Add details..."
                placeholderTextColor={colors.iconSecondary}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  minHeight: 95,
                }}
                className="px-4 py-3.5 rounded-xl border text-base font-medium"
              />
            </View>

            {/* Publish Button */}
            <Pressable
              disabled={isSubmitting}
              onPress={handleSubmit}
              style={{
                backgroundColor: colors.active,
                opacity: isSubmitting ? 0.7 : 1,
              }}
              className="w-full py-4 rounded-xl items-center justify-center active:opacity-90"
            >
              {isSubmitting ? (
                <ActivityIndicator color={colors.activeText} />
              ) : (
                <Text style={{ color: colors.activeText }} className="font-bold text-lg">
                  Publish Post
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
});
