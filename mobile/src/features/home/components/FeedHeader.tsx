import React, { memo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';

export type MaterialFilterType = 'All' | 'Photos' | 'PDFs' | 'Videos';

export interface FeedHeaderProps {
  title?: string;
  activeFilter?: MaterialFilterType;
  onFilterChange?: (filter: MaterialFilterType) => void;
  // Backward compatibility props
  activeCategory?: string;
  onCategoryChange?: (category: any) => void;
  sortBy?: string;
  onSortPress?: () => void;
}

interface FilterOption {
  label: MaterialFilterType;
  icon: keyof typeof Ionicons.glyphMap;
}

const FILTER_OPTIONS: FilterOption[] = [
  { label: 'All', icon: 'grid-outline' },
  { label: 'Photos', icon: 'image-outline' },
  { label: 'PDFs', icon: 'document-text-outline' },
  { label: 'Videos', icon: 'videocam-outline' },
];

export const FeedHeader: React.FC<FeedHeaderProps> = ({
  title = 'Materials',
  activeFilter = 'All',
  onFilterChange,
  activeCategory,
  onCategoryChange,
  onSortPress,
}) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [buttonY, setButtonY] = useState(0);
  const buttonRef = useRef<any>(null);

  const currentFilter: MaterialFilterType = (activeFilter as MaterialFilterType) || 'All';

  const handleSelect = (option: MaterialFilterType) => {
    setIsDropdownOpen(false);
    onFilterChange?.(option);
    onCategoryChange?.(option);
    onSortPress?.();
  };

  const handleOpenDropdown = () => {
    if (buttonRef.current?.measureInWindow) {
      buttonRef.current.measureInWindow((_x: number, y: number, _w: number, height: number) => {
        setButtonY(y + height + 6);
        setIsDropdownOpen(true);
      });
    } else {
      setIsDropdownOpen(true);
    }
  };

  return (
    <View className="flex-row items-center justify-between px-4 py-2.5">
      {/* Title */}
      <Text
        style={{ color: colors.textPrimary }}
        className="text-[17px] font-bold tracking-tight text-textPrimary-light dark:text-textPrimary"
      >
        {title}
      </Text>

      {/* Dropdown Category Selector: shows 'All' / 'Photos' / 'PDFs' / 'Videos' with chevron-down */}
      <View ref={buttonRef} collapsable={false}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={handleOpenDropdown}
          style={{
            borderColor: colors.border,
            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
          }}
          className="flex-row items-center py-1.5 px-3 rounded-full border"
          accessibilityRole="button"
          accessibilityLabel={`Filter: ${currentFilter}. Tap to switch`}
        >
          <Text
            style={{ color: colors.textPrimary }}
            className="mr-1.5 text-xs font-semibold"
          >
            {currentFilter}
          </Text>
          <Ionicons
            name="chevron-down"
            size={13}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      {/* Floating Dropdown Modal Menu */}
      <Modal
        visible={isDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsDropdownOpen(false)}
      >
        <Pressable
          onPress={() => setIsDropdownOpen(false)}
          className="flex-1 bg-black/25"
        >
          <View
            style={{
              position: 'absolute',
              top: Math.max(buttonY, insets.top + 60),
              right: 16,
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              minWidth: 160,
              borderRadius: 14,
              borderWidth: 1,
              shadowColor: '#000000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.22,
              shadowRadius: 8,
              elevation: 8,
              paddingVertical: 5,
            }}
          >
            {FILTER_OPTIONS.map((item) => {
              const isSelected = currentFilter === item.label;
              return (
                <Pressable
                  key={item.label}
                  onPress={() => handleSelect(item.label)}
                  style={({ pressed }) => [
                    {
                      backgroundColor: pressed
                        ? isDark
                          ? 'rgba(255,255,255,0.08)'
                          : 'rgba(0,0,0,0.05)'
                        : 'transparent',
                    },
                  ]}
                  className="flex-row items-center justify-between px-3.5 py-2.5"
                >
                  <View className="flex-row items-center">
                    <Ionicons
                      name={item.icon}
                      size={16}
                      color={isSelected ? colors.activeText : colors.textSecondary}
                      style={{ marginRight: 10 }}
                    />
                    <Text
                      style={{
                        color: isSelected ? colors.textPrimary : colors.textSecondary,
                        fontWeight: isSelected ? '700' : '500',
                      }}
                      className="text-sm"
                    >
                      {item.label}
                    </Text>
                  </View>
                  {isSelected && (
                    <Ionicons
                      name="checkmark"
                      size={16}
                      color={colors.activeText}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
};

export default memo(FeedHeader);
