import React, { memo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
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

const PostItemModalContent = memo(function PostItemModalContent({
  visible,
  onClose,
  onItemCreated,
}: PostItemModalProps) {
  const { colors, shadows } = useTheme();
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
    } catch {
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
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={{ backgroundColor: colors.background }}
        className="flex-1"
        edges={['top', 'left', 'right']}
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

        <KeyboardAwareScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          bottomOffset={20}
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
                style={[
                  shadows.card,
                  {
                    backgroundColor: colors.surface,
                  },
                ]}
                className="flex-row p-1 rounded-full"
              >
                <Pressable
                  onPress={() => setType('lost')}
                  style={{
                    backgroundColor: type === 'lost' ? colors.active : 'transparent',
                  }}
                  className="flex-1 py-2.5 rounded-full items-center"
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
                  className="flex-1 py-2.5 rounded-full items-center"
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
                  style={[shadows.card, { backgroundColor: colors.surface }]}
                  className="w-full h-48 rounded-2xl relative"
                >
                  <View className="w-full h-full rounded-2xl overflow-hidden">
                    <Image
                      source={{ uri: imageUri }}
                      style={{ width: '100%', height: '100%' }}
                      contentFit="cover"
                    />
                  </View>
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
                  style={[
                    shadows.card,
                    {
                      backgroundColor: colors.surface,
                    },
                  ]}
                  className="w-full h-32 rounded-2xl items-center justify-center active:opacity-90"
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
                placeholder="e.g. Student ID, Black Wallet, Keys..."
                placeholderTextColor={colors.textTertiary}
                style={[
                  shadows.card,
                  {
                    backgroundColor: colors.surface,
                    color: colors.textPrimary,
                  },
                ]}
                className="px-5 py-3.5 rounded-full text-base font-medium"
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
                placeholder="e.g. Central Library, Block 5..."
                placeholderTextColor={colors.textTertiary}
                style={[
                  shadows.card,
                  {
                    backgroundColor: colors.surface,
                    color: colors.textPrimary,
                  },
                ]}
                className="px-5 py-3.5 rounded-full text-base font-medium"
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
                placeholder="e.g. YYYY-MM-DD"
                placeholderTextColor={colors.textTertiary}
                style={[
                  shadows.card,
                  {
                    backgroundColor: colors.surface,
                    color: colors.textPrimary,
                  },
                ]}
                className="px-5 py-3.5 rounded-full text-base font-medium"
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
                placeholder="e.g. +251 9XX XXX XXX"
                placeholderTextColor={colors.textTertiary}
                keyboardType="phone-pad"
                style={[
                  shadows.card,
                  {
                    backgroundColor: colors.surface,
                    color: colors.textPrimary,
                  },
                ]}
                className="px-5 py-3.5 rounded-full text-base font-medium"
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
                placeholderTextColor={colors.textTertiary}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={[
                  shadows.card,
                  {
                    backgroundColor: colors.surface,
                    color: colors.textPrimary,
                    minHeight: 95,
                  },
                ]}
                className="px-5 py-3.5 rounded-2xl text-base font-medium"
              />
            </View>

            {/* Publish Button */}
            <Pressable
              disabled={isSubmitting}
              onPress={handleSubmit}
              style={[
                shadows.card,
                {
                  backgroundColor: colors.active,
                  opacity: isSubmitting ? 0.7 : 1,
                },
              ]}
              className="w-full py-4 rounded-full items-center justify-center active:opacity-90"
            >
              {isSubmitting ? (
                <ActivityIndicator color={colors.activeText} />
              ) : (
                <Text style={{ color: colors.activeText }} className="font-bold text-lg">
                  Publish Post
                </Text>
              )}
            </Pressable>
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </Modal>
  );
});

export const PostItemModal = memo(function PostItemModal(props: PostItemModalProps) {
  if (!props.visible) return null;
  return <PostItemModalContent {...props} />;
});
