import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ItemCondition, MarketplaceCategory, MarketplaceItem } from '../types';
import { useTheme } from '@/theme';

interface CreateMarketplaceItemModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (item: MarketplaceItem) => void;
}

const CATEGORIES: { key: MarketplaceCategory; label: string }[] = [
  { key: 'textbooks', label: 'Textbooks' },
  { key: 'electronics', label: 'Electronics' },
  { key: 'dorm', label: 'Dorm Essentials' },
  { key: 'stationery', label: 'Stationery' },
  { key: 'fashion', label: 'Fashion' },
  { key: 'other', label: 'Other' },
];

const CONDITIONS: ItemCondition[] = ['Brand New', 'Like New', 'Good', 'Fair'];

export function CreateMarketplaceItemModal({
  visible,
  onClose,
  onSubmit,
}: CreateMarketplaceItemModalProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<MarketplaceCategory>('textbooks');
  const [condition, setCondition] = useState<ItemCondition>('Like New');
  const [location, setLocation] = useState('Main Campus');
  const [description, setDescription] = useState('');

  const handleSubmit = () => {
    const trimmedTitle = title.trim();
    const numPrice = parseFloat(price.trim());

    if (!trimmedTitle) {
      Alert.alert('Missing Title', 'Please enter a title for your item.');
      return;
    }

    if (isNaN(numPrice) || numPrice <= 0) {
      Alert.alert('Invalid Price', 'Please enter a valid price in ETB.');
      return;
    }

    const newItem: MarketplaceItem = {
      id: `market_local_${Date.now()}`,
      title: trimmedTitle,
      price: numPrice,
      currency: 'ETB',
      category,
      condition,
      description: description.trim() || 'No additional description provided.',
      imageUrl: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',
      location: location.trim() || 'Campus',
      seller: {
        id: 'current_user',
        fullName: 'You (Student)',
        username: 'me',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        department: 'Student',
        institution: 'University',
        rating: 5.0,
        isVerified: true,
      },
      isNegotiable: true,
      createdAt: new Date().toISOString(),
      likesCount: 1,
      isLiked: false,
    };

    onSubmit(newItem);
    // Reset form
    setTitle('');
    setPrice('');
    setDescription('');
    onClose();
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
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {/* Header */}
        <View
          style={{
            paddingTop: Math.max(insets.top, 14),
            borderBottomColor: colors.borderSubtle,
            backgroundColor: colors.surface,
          }}
          className="flex-row items-center justify-between px-4 pb-3 border-b"
        >
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-9 h-9 rounded-full items-center justify-center bg-gray-100 dark:bg-gray-800"
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </TouchableOpacity>

          <Text style={{ color: colors.textPrimary }} className="text-base font-bold">
            Sell an Item
          </Text>

          <TouchableOpacity
            onPress={handleSubmit}
            className="px-4 py-1.5 rounded-full bg-blue-600 active:opacity-90"
          >
            <Text className="text-xs font-bold text-white">Post</Text>
          </TouchableOpacity>
        </View>

        {/* Scrollable Form */}
        <KeyboardAwareScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 24) + 40 }}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          bottomOffset={20}
        >
          {/* Title */}
          <Text style={{ color: colors.textPrimary }} className="text-xs font-bold uppercase mb-1.5">
            Item Title *
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Organic Chemistry 4th Ed, Desk Fan..."
            placeholderTextColor={colors.textSecondary}
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.textPrimary,
            }}
            className="p-3.5 rounded-xl border text-sm mb-4"
          />

          {/* Price */}
          <Text style={{ color: colors.textPrimary }} className="text-xs font-bold uppercase mb-1.5">
            Price (ETB) *
          </Text>
          <TextInput
            value={price}
            onChangeText={setPrice}
            keyboardType="numeric"
            placeholder="e.g. 450"
            placeholderTextColor={colors.textSecondary}
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.textPrimary,
            }}
            className="p-3.5 rounded-xl border text-sm mb-4"
          />

          {/* Category */}
          <Text style={{ color: colors.textPrimary }} className="text-xs font-bold uppercase mb-1.5">
            Category
          </Text>
          <View className="flex-row flex-wrap mb-4">
            {CATEGORIES.map((c) => {
              const isSelected = category === c.key;
              return (
                <TouchableOpacity
                  key={c.key}
                  onPress={() => setCategory(c.key)}
                  style={{
                    backgroundColor: isSelected ? colors.textPrimary : colors.surface,
                    borderColor: isSelected ? colors.textPrimary : colors.border,
                  }}
                  className="px-3.5 py-2 rounded-xl border mr-2 mb-2"
                >
                  <Text
                    style={{
                      color: isSelected ? colors.background : colors.textPrimary,
                    }}
                    className="text-xs font-semibold"
                  >
                    {c.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Condition */}
          <Text style={{ color: colors.textPrimary }} className="text-xs font-bold uppercase mb-1.5">
            Condition
          </Text>
          <View className="flex-row flex-wrap mb-4">
            {CONDITIONS.map((cond) => {
              const isSelected = condition === cond;
              return (
                <TouchableOpacity
                  key={cond}
                  onPress={() => setCondition(cond)}
                  style={{
                    backgroundColor: isSelected ? colors.textPrimary : colors.surface,
                    borderColor: isSelected ? colors.textPrimary : colors.border,
                  }}
                  className="px-3.5 py-2 rounded-xl border mr-2 mb-2"
                >
                  <Text
                    style={{
                      color: isSelected ? colors.background : colors.textPrimary,
                    }}
                    className="text-xs font-semibold"
                  >
                    {cond}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Campus Location */}
          <Text style={{ color: colors.textPrimary }} className="text-xs font-bold uppercase mb-1.5">
            Pickup Location
          </Text>
          <TextInput
            value={location}
            onChangeText={setLocation}
            placeholder="e.g. Main Campus, Library, Dorm 4..."
            placeholderTextColor={colors.textSecondary}
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.textPrimary,
            }}
            className="p-3.5 rounded-xl border text-sm mb-4"
          />

          {/* Description */}
          <Text style={{ color: colors.textPrimary }} className="text-xs font-bold uppercase mb-1.5">
            Description
          </Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Describe the condition, usage history, or reason for selling..."
            placeholderTextColor={colors.textSecondary}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.textPrimary,
              minHeight: 90,
            }}
            className="p-3.5 rounded-xl border text-sm mb-6"
          />
        </KeyboardAwareScrollView>
      </View>
    </Modal>
  );
}
