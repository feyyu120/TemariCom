import { Image } from 'expo-image';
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
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { useCreateMarketplaceItem } from '../hooks/useMarketplaceQuery';
import { marketplaceService } from '../services/marketplaceService';
import { MarketplaceItem } from '../types';

interface CreateMarketplaceItemModalProps {
  visible: boolean;
  onClose: () => void;
  onItemCreated?: (item: MarketplaceItem) => void;
}

interface SelectedPhoto {
  uri: string;
  mimeType?: string;
  ext?: string;
}

const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/;

const CreateMarketplaceItemModalContent = memo(function CreateMarketplaceItemModalContent({
  onClose,
  onItemCreated,
}: Omit<CreateMarketplaceItemModalProps, 'visible'>) {
  const { colors, isDark } = useTheme();
  const createMutation = useCreateMarketplaceItem();

  const [photo, setPhoto] = useState<SelectedPhoto | null>(null);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [price, setPrice] = useState('');
  const [phone, setPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setPhoto(null);
    setTitle('');
    setLocation('');
    setPrice('');
    setPhone('');
  };

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const handlePickPhoto = async () => {
    if (isSubmitting) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Permission Needed',
          'Please allow access to your photo library to upload a product photo.'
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
        const asset = result.assets[0];
        const ext = asset.fileName?.split('.').pop()?.toLowerCase();
        setPhoto({
          uri: asset.uri,
          mimeType: asset.mimeType ?? undefined,
          ext,
        });
      }
    } catch {
      Alert.alert('Error', 'Could not select image. Please try again.');
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    if (!photo?.uri) {
      Alert.alert('Photo Required', 'Please upload a photo of the product.');
      return;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 150) {
      Alert.alert('Title Required', 'Please enter a product title (2 to 150 characters).');
      return;
    }

    const trimmedLocation = location.trim();
    if (trimmedLocation.length < 2 || trimmedLocation.length > 255) {
      Alert.alert('Location Required', 'Please enter a campus pickup location.');
      return;
    }

    const parsedPrice = Number(price.trim());
    if (
      !price.trim() ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      parsedPrice > 100_000_000
    ) {
      Alert.alert('Invalid Price', 'Please enter a valid price in ETB (e.g. 450).');
      return;
    }

    const trimmedPhone = phone.trim();
    if (!PHONE_REGEX.test(trimmedPhone)) {
      Alert.alert(
        'Phone Required',
        'Please enter a valid contact phone number (e.g. +251 911 234 567).'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const uploadRes = await marketplaceService.uploadPhoto(
        photo.uri,
        photo.mimeType,
        photo.ext
      );

      const created = await createMutation.mutateAsync({
        title: trimmedTitle,
        location: trimmedLocation,
        price: Math.round(parsedPrice * 100) / 100,
        phone: trimmedPhone,
        image_key: uploadRes.key,
        currency: 'ETB',
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      resetForm();
      onClose();
      onItemCreated?.(created);
    } catch (error: any) {
      const msg =
        error?.message ||
        'Could not post your listing right now. Please check your connection and try again.';
      Alert.alert('Failed to Post Listing', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <SafeAreaView
        edges={['top', 'bottom']}
        style={{ flex: 1, backgroundColor: colors.background }}
      >
        {/* Header */}
        <View
          style={{ borderBottomColor: colors.border }}
          className="px-4 py-3.5 border-b flex-row items-center justify-between"
        >
          <Pressable
            onPress={handleClose}
            disabled={isSubmitting}
            hitSlop={10}
            className="w-9 h-9 rounded-full items-center justify-center"
          >
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </Pressable>

          <Text style={{ color: colors.textPrimary }} className="text-lg font-bold">
            Sell Product
          </Text>

          <View className="w-9" />
        </View>

        <KeyboardAwareScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bottomOffset={24}
        >
          {/* 1. Required Photo */}
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-bold uppercase tracking-wider mb-2"
          >
            Product Photo *
          </Text>

          {photo ? (
            <View
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
              className="w-full h-56 rounded-2xl border overflow-hidden mb-5 relative"
            >
              <Image
                source={{ uri: photo.uri }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
              />

              <Pressable
                onPress={() => setPhoto(null)}
                disabled={isSubmitting}
                hitSlop={8}
                accessibilityLabel="Remove photo"
                style={{ backgroundColor: 'rgba(0,0,0,0.68)' }}
                className="absolute top-3 right-3 w-8 h-8 rounded-full items-center justify-center"
              >
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </Pressable>

              <Pressable
                onPress={handlePickPhoto}
                disabled={isSubmitting}
                style={{ backgroundColor: 'rgba(0,0,0,0.68)' }}
                className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full flex-row items-center gap-1.5"
              >
                <Ionicons name="camera-outline" size={15} color="#FFFFFF" />
                <Text className="text-white text-xs font-semibold">Change</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={handlePickPhoto}
              disabled={isSubmitting}
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
              className="w-full h-44 rounded-2xl border border-dashed items-center justify-center mb-5 px-4 active:opacity-80"
            >
              <View
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255,255,255,0.08)'
                    : 'rgba(29,43,83,0.08)',
                }}
                className="w-12 h-12 rounded-full items-center justify-center mb-2.5"
              >
                <Ionicons
                  name="camera-outline"
                  size={24}
                  color={colors.textPrimary}
                />
              </View>
              <Text
                style={{ color: colors.textPrimary }}
                className="text-sm font-bold"
              >
                Add Product Photo (Required)
              </Text>
              <Text
                style={{ color: colors.textTertiary }}
                className="text-xs mt-1 text-center"
              >
                Tap to choose an image from your gallery
              </Text>
            </Pressable>
          )}

          {/* 2. Title */}
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-bold uppercase tracking-wider mb-1.5"
          >
            Title *
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            editable={!isSubmitting}
            placeholder="e.g. Engineering Calculus Textbook"
            placeholderTextColor={colors.textTertiary}
            maxLength={150}
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.textPrimary,
            }}
            className="w-full px-4 py-3.5 rounded-xl border text-base mb-4"
          />

          {/* 3. Location */}
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-bold uppercase tracking-wider mb-1.5"
          >
            Location *
          </Text>
          <TextInput
            value={location}
            onChangeText={setLocation}
            editable={!isSubmitting}
            placeholder="e.g. Main Campus, Block 506"
            placeholderTextColor={colors.textTertiary}
            maxLength={255}
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.textPrimary,
            }}
            className="w-full px-4 py-3.5 rounded-xl border text-base mb-4"
          />

          {/* 4. Price */}
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-bold uppercase tracking-wider mb-1.5"
          >
            Price (ETB) *
          </Text>
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
            className="w-full px-4 rounded-xl border flex-row items-center mb-4"
          >
            <TextInput
              value={price}
              onChangeText={setPrice}
              editable={!isSubmitting}
              placeholder="e.g. 450"
              placeholderTextColor={colors.textTertiary}
              keyboardType="decimal-pad"
              maxLength={12}
              style={{ color: colors.textPrimary }}
              className="flex-1 py-3.5 text-base"
            />
            <Text
              style={{ color: colors.textSecondary }}
              className="text-sm font-bold ml-2"
            >
              ETB
            </Text>
          </View>

          {/* 5. Phone */}
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-bold uppercase tracking-wider mb-1.5"
          >
            Phone Number *
          </Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            editable={!isSubmitting}
            placeholder="e.g. +251 911 234 567"
            placeholderTextColor={colors.textTertiary}
            keyboardType="phone-pad"
            maxLength={30}
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.textPrimary,
            }}
            className="w-full px-4 py-3.5 rounded-xl border text-base mb-6"
          />

          {/* Submit Button */}
          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting}
            style={{
              backgroundColor: colors.active,
              opacity: isSubmitting ? 0.75 : 1,
            }}
            className="w-full py-4 rounded-2xl items-center justify-center flex-row gap-2 active:opacity-90"
          >
            {isSubmitting ? (
              <>
                <ActivityIndicator size="small" color={colors.activeText} />
                <Text
                  style={{ color: colors.activeText }}
                  className="text-base font-bold"
                >
                  Posting Listing...
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={20}
                  color={colors.activeText}
                />
                <Text
                  style={{ color: colors.activeText }}
                  className="text-base font-bold"
                >
                  Post Listing
                </Text>
              </>
            )}
          </Pressable>
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </Modal>
  );
});

export function CreateMarketplaceItemModal(props: CreateMarketplaceItemModalProps) {
  if (!props.visible) return null;
  return (
    <CreateMarketplaceItemModalContent
      onClose={props.onClose}
      onItemCreated={props.onItemCreated}
    />
  );
}
