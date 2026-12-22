import React, { useState, useMemo } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Institution } from '../types';

interface InstitutionPickerModalProps {
  visible: boolean;
  onClose: () => void;
  institutions: Institution[];
  selectedInstitution: Institution;
  onSelectInstitution: (institution: Institution) => void;
}

const InstitutionPickerModalContent: React.FC<InstitutionPickerModalProps> = ({
  visible,
  onClose,
  institutions,
  selectedInstitution,
  onSelectInstitution,
}) => {
  const { colors, isDark } = useTheme();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    if (!query.trim()) return institutions;
    const q = query.toLowerCase().trim();
    return institutions.filter(
      (inst) =>
        inst.name.toLowerCase().includes(q) ||
        inst.shortName.toLowerCase().includes(q) ||
        inst.city.toLowerCase().includes(q)
    );
  }, [institutions, query]);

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
          className="flex-row items-center justify-between px-5 py-3.5 border-b"
        >
          <Text
            style={{ color: colors.textPrimary }}
            className="text-lg font-extrabold"
          >
            Select University
          </Text>
          <Pressable
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-8 h-8 rounded-full items-center justify-center bg-gray-200/50 dark:bg-gray-800"
          >
            <Ionicons name="close" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        {/* Search Input */}
        <View className="px-4 py-3">
          <View
            style={{
              backgroundColor: isDark ? '#161922' : '#F1F5F9',
              borderColor: colors.border,
            }}
            className="flex-row items-center px-3.5 py-2.5 rounded-2xl border"
          >
            <Ionicons
              name="search-outline"
              size={18}
              color={colors.textSecondary}
              style={{ marginRight: 8 }}
            />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search universities across Ethiopia..."
              placeholderTextColor={colors.textTertiary}
              style={{ color: colors.textPrimary }}
              className="flex-1 text-sm font-medium p-0"
              autoFocus={false}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>
        </View>

        {/* University List */}
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const isSelected = String(item.id) === String(selectedInstitution.id);
            return (
              <Pressable
                onPress={() => onSelectInstitution(item)}
                style={{
                  backgroundColor: isSelected
                    ? isDark
                      ? '#1D2432'
                      : '#EEF2FF'
                    : isDark
                    ? '#12151C'
                    : '#FFFFFF',
                  borderColor: isSelected ? colors.active : colors.border,
                }}
                className="p-4 mb-2.5 rounded-2xl border flex-row items-center justify-between active:opacity-80"
              >
                <View className="flex-1 pr-3">
                  <View className="flex-row items-center gap-2 mb-1">
                    <Text
                      style={{ color: isSelected ? colors.active : colors.textPrimary }}
                      className="text-base font-bold"
                    >
                      {item.shortName}
                    </Text>
                    {item.isFeatured && (
                      <View className="px-2 py-0.5 rounded-full bg-amber-500/15">
                        <Text className="text-[10px] font-bold text-amber-500">
                          Featured
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs leading-relaxed"
                  >
                    {item.name} · {item.city}
                  </Text>
                  {item.departmentCount ? (
                    <Text
                      style={{ color: colors.textSecondary }}
                      className="text-[11px] font-medium mt-1"
                    >
                      {item.departmentCount} Academic Departments
                    </Text>
                  ) : null}
                </View>

                {isSelected ? (
                  <View
                    style={{ backgroundColor: colors.active }}
                    className="w-7 h-7 rounded-full items-center justify-center"
                  >
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  </View>
                ) : (
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.textSecondary}
                  />
                )}
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View className="py-16 items-center justify-center">
              <Ionicons
                name="school-outline"
                size={40}
                color={colors.textSecondary}
              />
              <Text
                style={{ color: colors.textPrimary }}
                className="text-base font-bold mt-3"
              >
                No Universities Found
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs text-center mt-1 max-w-[240px]"
              >
                Try searching for another institution or check back as more are added by administrators.
              </Text>
            </View>
          }
        />
      </SafeAreaView>
    </Modal>
  );
};

export const InstitutionPickerModal: React.FC<InstitutionPickerModalProps> = (props) => {
  if (!props.visible) return null;
  return <InstitutionPickerModalContent {...props} />;
};

