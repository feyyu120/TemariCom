import React, { memo } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { StudentProfile } from '../types';

interface AcademicInfoCardsProps {
  profile?: StudentProfile | null;
  onCardPress?: (cardType: 'institution' | 'department' | 'study_level' | 'portfolio') => void;
}

export const AcademicInfoCards = memo(function AcademicInfoCards({
  profile,
  onCardPress,
}: AcademicInfoCardsProps) {
  const { colors, isDark } = useTheme();

  // Institution & Department (pending institution module)
  const hasInstitution = Boolean(profile?.institution_name || profile?.institution_id);
  const institutionLabel = profile?.institution_name || (hasInstitution ? 'Campus' : '+ Add Campus');

  const hasDepartment = Boolean(profile?.department_name || profile?.department_id);
  const departmentLabel = profile?.department_name || (hasDepartment ? 'Dept' : '+ Add Dept');

  // Study Level text
  const hasStudyLevel = Boolean(profile?.study_level || profile?.academic_year);
  const formatStudyLevel = () => {
    if (!profile) return '+ Add Level';
    if (profile.academic_year) {
      const y = profile.academic_year;
      const suffix = y === 1 ? 'st' : y === 2 ? 'nd' : y === 3 ? 'rd' : 'th';
      return `${y}${suffix} Year`;
    }
    if (profile.study_level) {
      return profile.study_level
        .replace('_', ' ')
        .replace(/\b\w/g, (l) => l.toUpperCase());
    }
    return '+ Add Level';
  };

  // Portfolio
  const hasPortfolio = Boolean(profile?.portfolio_url && profile.portfolio_url.trim().length > 0);

  const handlePortfolioPress = () => {
    if (hasPortfolio && profile?.portfolio_url) {
      Linking.openURL(profile.portfolio_url).catch((err) => {
        console.warn('Could not open URL:', err);
        onCardPress?.('portfolio');
      });
    } else {
      onCardPress?.('portfolio');
    }
  };

  return (
    <View className="flex-row items-center justify-between px-4 my-2">
      {/* 1. University Card */}
      <Pressable
        onPress={() => onCardPress?.('institution')}
        style={{
          borderColor: colors.border,
          borderStyle: hasInstitution ? 'solid' : 'dashed',
          borderWidth: 1,
          backgroundColor: colors.surface,
        }}
        className="flex-1 items-center justify-center py-3.5 px-1 mx-1 rounded-2xl active:opacity-75"
        accessibilityRole="button"
        accessibilityLabel="University card"
      >
        <Ionicons
          name="business-outline"
          size={20}
          color={hasInstitution ? colors.iconPrimary : colors.iconSecondary}
        />
        <Text
          numberOfLines={1}
          style={{
            color: hasInstitution ? colors.textPrimary : colors.textSecondary,
          }}
          className="text-[11px] font-bold mt-2 text-center"
        >
          {institutionLabel}
        </Text>
        <Text
          style={{ color: colors.textTertiary }}
          className="text-[10px] font-medium mt-0.5"
        >
          University
        </Text>
      </Pressable>

      {/* 2. Department Card */}
      <Pressable
        onPress={() => onCardPress?.('department')}
        style={{
          borderColor: colors.border,
          borderStyle: hasDepartment ? 'solid' : 'dashed',
          borderWidth: 1,
          backgroundColor: colors.surface,
        }}
        className="flex-1 items-center justify-center py-3.5 px-1 mx-1 rounded-2xl active:opacity-75"
        accessibilityRole="button"
        accessibilityLabel="Department card"
      >
        <Ionicons
          name="school-outline"
          size={20}
          color={hasDepartment ? colors.iconPrimary : colors.iconSecondary}
        />
        <Text
          numberOfLines={1}
          style={{
            color: hasDepartment ? colors.textPrimary : colors.textSecondary,
          }}
          className="text-[11px] font-bold mt-2 text-center"
        >
          {departmentLabel}
        </Text>
        <Text
          style={{ color: colors.textTertiary }}
          className="text-[10px] font-medium mt-0.5"
        >
          Department
        </Text>
      </Pressable>

      {/* 3. Study Level Card */}
      <Pressable
        onPress={() => onCardPress?.('study_level')}
        style={{
          borderColor: colors.border,
          borderStyle: hasStudyLevel ? 'solid' : 'dashed',
          borderWidth: 1,
          backgroundColor: colors.surface,
        }}
        className="flex-1 items-center justify-center py-3.5 px-1 mx-1 rounded-2xl active:opacity-75"
        accessibilityRole="button"
        accessibilityLabel="Study level card"
      >
        <Ionicons
          name="calendar-outline"
          size={20}
          color={hasStudyLevel ? colors.iconPrimary : colors.iconSecondary}
        />
        <Text
          numberOfLines={1}
          style={{
            color: hasStudyLevel ? colors.textPrimary : colors.textSecondary,
          }}
          className="text-[11px] font-bold mt-2 text-center"
        >
          {formatStudyLevel()}
        </Text>
        <Text
          style={{ color: colors.textTertiary }}
          className="text-[10px] font-medium mt-0.5"
        >
          Study Level
        </Text>
      </Pressable>

      {/* 4. Portfolio Card */}
      <Pressable
        onPress={handlePortfolioPress}
        style={{
          borderColor: colors.border,
          borderStyle: hasPortfolio ? 'solid' : 'dashed',
          borderWidth: 1,
          backgroundColor: colors.surface,
        }}
        className="flex-1 items-center justify-center py-3.5 px-1 mx-1 rounded-2xl active:opacity-75"
        accessibilityRole="button"
        accessibilityLabel="Portfolio card"
      >
        <Ionicons
          name="briefcase-outline"
          size={20}
          color={hasPortfolio ? colors.iconPrimary : colors.iconSecondary}
        />
        <Text
          numberOfLines={1}
          style={{
            color: hasPortfolio ? colors.textPrimary : colors.textSecondary,
          }}
          className="text-[11px] font-bold mt-2 text-center"
        >
          {hasPortfolio ? 'View Portfolio' : '+ Add Link'}
        </Text>
        <Text
          style={{ color: colors.textTertiary }}
          className="text-[10px] font-medium mt-0.5"
        >
          Portfolio
        </Text>
      </Pressable>
    </View>
  );
});

export default AcademicInfoCards;
