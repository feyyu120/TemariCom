import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '@/components/common';
import { useInAppToast } from '@/context';
import { useTheme } from '@/theme';

interface LibraryCourse {
  id: string;
  title: string;
  code: string;
  university: string;
  icon: keyof typeof Ionicons.glyphMap;
  filesCount: number;
}

const UNIVERSITIES = [
  'All Universities',
  'ASTU (Adama)',
  'AAU (Addis Ababa)',
  'Jimma University',
  'Mekelle University',
] as const;

const DEFAULT_COURSES: LibraryCourse[] = [
  {
    id: 'course-python',
    title: 'Python',
    code: 'CS101',
    university: 'ASTU (Adama)',
    icon: 'code-slash-outline',
    filesCount: 24,
  },
  {
    id: 'course-math',
    title: 'Mathematics',
    code: 'MATH101',
    university: 'AAU (Addis Ababa)',
    icon: 'calculator-outline',
    filesCount: 31,
  },
  {
    id: 'course-physics',
    title: 'Physics',
    code: 'PHYS101',
    university: 'ASTU (Adama)',
    icon: 'planet-outline',
    filesCount: 18,
  },
  {
    id: 'course-biology',
    title: 'Biology',
    code: 'BIOL101',
    university: 'AAU (Addis Ababa)',
    icon: 'leaf-outline',
    filesCount: 22,
  },
  {
    id: 'course-chemistry',
    title: 'Chemistry',
    code: 'CHEM101',
    university: 'ASTU (Adama)',
    icon: 'flask-outline',
    filesCount: 19,
  },
  {
    id: 'course-geography',
    title: 'Geography',
    code: 'GEOG101',
    university: 'Jimma University',
    icon: 'globe-outline',
    filesCount: 15,
  },
  {
    id: 'course-history',
    title: 'History',
    code: 'HIST101',
    university: 'AAU (Addis Ababa)',
    icon: 'time-outline',
    filesCount: 14,
  },
  {
    id: 'course-english',
    title: 'English',
    code: 'ENGL101',
    university: 'Mekelle University',
    icon: 'book-outline',
    filesCount: 27,
  },
  {
    id: 'course-economics',
    title: 'Economics',
    code: 'ECON101',
    university: 'Jimma University',
    icon: 'trending-up-outline',
    filesCount: 16,
  },
  {
    id: 'course-data-structures',
    title: 'Data Structures',
    code: 'CS201',
    university: 'ASTU (Adama)',
    icon: 'git-network-outline',
    filesCount: 29,
  },
];

export function LibraryScreen() {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const { showSystemToast } = useInAppToast();
  const [selectedUniversity, setSelectedUniversity] = useState<string>('All Universities');
  const [isUniversityModalOpen, setIsUniversityModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const courses = useMemo(() => {
    if (selectedUniversity === 'All Universities') {
      return DEFAULT_COURSES;
    }
    const matched = DEFAULT_COURSES.filter(
      (c) => c.university === selectedUniversity
    );
    return matched.length > 0 ? matched : DEFAULT_COURSES;
  }, [selectedUniversity]);

  return (
    <ScreenContainer activeItem="Library">
      <SafeAreaView
        edges={['top']}
        style={{ backgroundColor: colors.background }}
        className="flex-1"
      >
        {/* Header */}
        <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
          <Text
            style={{ color: colors.textPrimary }}
            className="text-xl font-bold tracking-tight"
          >
            Library
          </Text>

          <TouchableOpacity
            onPress={() => setIsMenuOpen(true)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
            className="w-10 h-10 rounded-full items-center justify-center active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel="Library options menu"
          >
            <Ionicons
              name="ellipsis-vertical"
              size={22}
              color={colors.iconPrimary}
            />
          </TouchableOpacity>
        </View>

        {/* University Selector */}
        <View className="px-4 pt-2 pb-3">
          <Pressable
            onPress={() => setIsUniversityModalOpen(true)}
            style={[
              shadows.card,
              {
                backgroundColor: colors.surface,
              },
            ]}
            className="flex-row items-center justify-between px-4 h-12 rounded-full active:opacity-80"
            accessibilityRole="button"
            accessibilityLabel="Select university"
          >
            <View className="flex-row items-center flex-1 mr-2">
              <Ionicons
                name="school-outline"
                size={18}
                color={colors.iconSecondary}
                style={{ marginRight: 10 }}
              />
              <Text
                numberOfLines={1}
                style={{ color: colors.textPrimary }}
                className="text-sm font-semibold"
              >
                {selectedUniversity === 'All Universities'
                  ? 'Select University'
                  : selectedUniversity}
              </Text>
            </View>
            <Ionicons
              name="chevron-down"
              size={18}
              color={colors.iconSecondary}
            />
          </Pressable>
        </View>

        {/* Courses List */}
        <FlatList
          data={courses}
          extraData={colors}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={5}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() =>
                showSystemToast({
                  title: item.title,
                  message: `${item.filesCount} study files available.`,
                })
              }
              style={[
                shadows.card,
                {
                  backgroundColor: colors.surface,
                },
              ]}
              className="p-4 mb-3 rounded-2xl flex-row items-center justify-between"
            >
              <View className="flex-row items-center flex-1 mr-3">
                <View
                  style={{ backgroundColor: colors.active }}
                  className="w-11 h-11 rounded-xl items-center justify-center mr-3.5"
                >
                  <Ionicons
                    name={item.icon}
                    size={22}
                    color={colors.activeText}
                  />
                </View>

                <View className="flex-1">
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-base font-bold"
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-xs font-medium mt-0.5"
                  >
                    {item.code} • {item.filesCount} files
                  </Text>
                </View>
              </View>

              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.iconSecondary}
              />
            </TouchableOpacity>
          )}
        />

        {/* University Picker Modal */}
        <Modal
          visible={isUniversityModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIsUniversityModalOpen(false)}
        >
          <Pressable
            onPress={() => setIsUniversityModalOpen(false)}
            className="flex-1 bg-black/40 justify-center px-6"
          >
            <View
              style={[
                shadows.modal,
                {
                  backgroundColor: colors.surfaceElevated,
                },
              ]}
              className="rounded-2xl py-2 overflow-hidden"
            >
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs font-bold uppercase tracking-wider px-4 py-2.5"
              >
                Select University
              </Text>

              {UNIVERSITIES.map((uni) => {
                const isSelected = selectedUniversity === uni;
                return (
                  <Pressable
                    key={uni}
                    onPress={() => {
                      setSelectedUniversity(uni);
                      setIsUniversityModalOpen(false);
                    }}
                    style={({ pressed }) => ({
                      backgroundColor: pressed || isSelected ? colors.active : 'transparent',
                    })}
                    className="flex-row items-center justify-between px-4 py-3"
                  >
                    <Text
                      style={{
                        color: isSelected ? colors.activeText : colors.textPrimary,
                      }}
                      className={`text-sm ${isSelected ? 'font-bold' : 'font-medium'}`}
                    >
                      {uni}
                    </Text>
                    {isSelected && (
                      <Ionicons
                        name="checkmark"
                        size={18}
                        color={colors.activeText}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Modal>

        {/* Top-Right 3-Dot Popup Menu */}
        <Modal
          visible={isMenuOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIsMenuOpen(false)}
        >
          <Pressable
            onPress={() => setIsMenuOpen(false)}
            className="flex-1 bg-black/35"
          >
            <View
              style={[
                shadows.modal,
                {
                  position: 'absolute',
                  top: insets.top + 48,
                  right: 16,
                  width: 205,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: 16,
                  paddingVertical: 6,
                },
              ]}
            >
              {[
                {
                  label: 'Upload Materials',
                  icon: 'cloud-upload-outline' as const,
                  message: 'Material upload is coming soon.',
                },
                {
                  label: 'Saved',
                  icon: 'bookmark-outline' as const,
                  message: 'Saved materials will appear here.',
                },
                {
                  label: 'Selection',
                  icon: 'checkbox-outline' as const,
                  message: 'Multi-select mode is coming soon.',
                },
                {
                  label: 'My Posts',
                  icon: 'folder-open-outline' as const,
                  message: 'Your uploaded materials will appear here.',
                },
              ].map((option) => (
                <Pressable
                  key={option.label}
                  onPress={() => {
                    setIsMenuOpen(false);
                    showSystemToast({
                      title: option.label,
                      message: option.message,
                    });
                  }}
                  style={({ pressed }) => ({
                    backgroundColor: pressed ? colors.active : 'transparent',
                  })}
                  className="flex-row items-center px-4 py-3"
                >
                  <Ionicons
                    name={option.icon}
                    size={19}
                    color={colors.iconPrimary}
                  />
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-base font-medium ml-3"
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Modal>
      </SafeAreaView>
    </ScreenContainer>
  );
}

export default LibraryScreen;
