import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { MaterialCategory, PostType, StudyLevel } from '../types';
import { learningApiService } from '../services/learningApiService';

interface CreateMaterialModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: any) => Promise<void>;
  isLoading?: boolean;
}

interface SelectedFile {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
}

const CATEGORIES: { label: string; value: MaterialCategory }[] = [
  { label: 'Lecture Note', value: 'lecture_note' },
  { label: 'Past Exam', value: 'past_exam' },
  { label: 'Textbook', value: 'textbook' },
  { label: 'Video Lecture', value: 'video_lecture' },
  { label: 'Summary', value: 'summary' },
  { label: 'Assignment', value: 'assignment' },
];

const POST_TYPES: { label: string; value: PostType }[] = [
  { label: 'PDF Document', value: 'pdf' },
  { label: 'Video', value: 'video' },
  { label: 'Notes', value: 'document' },
  { label: 'External Link', value: 'link' },
];

const STUDY_LEVELS: { label: string; value: StudyLevel }[] = [
  { label: 'Freshman', value: 'freshman' },
  { label: 'Sophomore', value: 'sophomore' },
  { label: 'Junior', value: 'junior' },
  { label: 'Senior', value: 'senior' },
];

export function CreateMaterialModal({
  visible,
  onClose,
  onSubmit,
  isLoading = false,
}: CreateMaterialModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [materialCategory, setMaterialCategory] = useState<MaterialCategory>('lecture_note');
  const [postType, setPostType] = useState<PostType>('pdf');
  const [studyLevel, setStudyLevel] = useState<StudyLevel>('sophomore');
  const [externalUrl, setExternalUrl] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  // Selected device file
  const [selectedFile, setSelectedFile] = useState<SelectedFile | null>(null);
  const [isUploadingToR2, setIsUploadingToR2] = useState(false);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setSubject('');
    setMaterialCategory('lecture_note');
    setPostType('pdf');
    setStudyLevel('sophomore');
    setExternalUrl('');
    setTagsInput('');
    setSelectedFile(null);
    setIsUploadingToR2(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  // Pick Document / PDF from device
  const handlePickDocument = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'],
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        setSelectedFile({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType || 'application/pdf',
          size: asset.size,
        });
        if (asset.name.toLowerCase().endsWith('.pdf')) {
          setPostType('pdf');
        } else {
          setPostType('document');
        }
      }
    } catch {
      Alert.alert('Error', 'Unable to pick document. Please try again.');
    }
  };

  // Pick Video or Photo from device gallery
  const handlePickMedia = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos', 'images'],
        allowsEditing: false,
        quality: 0.9,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const isVid = asset.type === 'video';
        setSelectedFile({
          uri: asset.uri,
          name: asset.fileName || (isVid ? `video_${Date.now()}.mp4` : `image_${Date.now()}.jpg`),
          mimeType: asset.mimeType || (isVid ? 'video/mp4' : 'image/jpeg'),
          size: asset.fileSize,
        });
        setPostType(isVid ? 'video' : 'photo');
      }
    } catch {
      Alert.alert('Error', 'Unable to pick media. Please try again.');
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      Alert.alert('Required', 'Please enter a title for the material.');
      return;
    }

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0);

    let mediaKey: string | undefined;
    let mediaUrl: string | undefined;
    let mediaName: string | undefined;
    let mediaType: string | undefined;
    let mediaSize: number | undefined;

    // If user selected a local device file, upload to R2 first
    if (selectedFile) {
      try {
        setIsUploadingToR2(true);
        const uploadResult = await learningApiService.uploadFile(
          selectedFile.uri,
          selectedFile.name,
          selectedFile.mimeType,
          selectedFile.size
        );
        mediaKey = uploadResult.mediaKey;
        mediaUrl = uploadResult.publicUrl;
        mediaName = selectedFile.name;
        mediaType = selectedFile.mimeType;
        mediaSize = selectedFile.size;
      } catch (uploadErr) {
        setIsUploadingToR2(false);
        Alert.alert('Upload Error', 'Failed to upload resource to Cloudflare storage. Please try again.');
        return;
      } finally {
        setIsUploadingToR2(false);
      }
    }

    const payload: any = {
      title: title.trim(),
      description: description.trim() || undefined,
      subject: subject.trim() || undefined,
      material_category: materialCategory,
      post_type: postType,
      study_level: studyLevel,
      tags: tags.length > 0 ? tags : undefined,
      is_public: true,
    };

    if (postType === 'link' && externalUrl.trim()) {
      payload.external_url = externalUrl.trim();
    } else if (mediaKey) {
      payload.media_key = mediaKey;
      payload.media_url = mediaUrl;
      payload.media_name = mediaName;
      payload.media_type = mediaType;
      payload.media_size = mediaSize;
    }

    try {
      await onSubmit(payload);
      resetForm();
      onClose();
    } catch {
      Alert.alert('Error', 'Failed to share material. Please try again.');
    }
  };

  const isSubmitting = isLoading || isUploadingToR2;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          paddingTop: insets.top,
        }}
      >
        {/* Top Header */}
        <View
          style={{
            borderColor: colors.border,
            backgroundColor: colors.surface,
          }}
          className="flex-row items-center justify-between px-4 h-14 border-b"
        >
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleClose}
            className="w-10 h-10 items-center justify-center rounded-full"
          >
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text
            style={{ color: colors.textPrimary }}
            className="text-base font-bold"
          >
            Share Study Material
          </Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Scrollable Form */}
        <KeyboardAwareScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 24) + 40 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          bottomOffset={20}
          className="flex-1"
        >
          {/* Title Input */}
          <View className="mb-4">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-sm font-semibold mb-1.5"
            >
              Title <Text className="text-red-500">*</Text>
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Operating System Past Exam 2025"
              placeholderTextColor={colors.textTertiary}
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.textPrimary,
              }}
              className="h-12 px-3.5 rounded-xl border text-sm"
            />
          </View>

          {/* Resource Picker (Device File Upload to R2) */}
          <View className="mb-4">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-sm font-semibold mb-1.5"
            >
              Attachment / Resource <Text style={{ color: colors.textTertiary }} className="text-xs font-normal">(Optional)</Text>
            </Text>

            {/* Display Selected File Preview if picked */}
            {selectedFile ? (
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
                className="flex-row items-center justify-between p-3 rounded-xl border"
              >
                <View className="flex-row items-center flex-1 mr-2">
                  <View
                    style={{ backgroundColor: colors.active }}
                    className="w-10 h-10 rounded-lg items-center justify-center mr-3"
                  >
                    <Ionicons
                      name={
                        selectedFile.mimeType.includes('pdf')
                          ? 'document-text'
                          : selectedFile.mimeType.includes('video')
                          ? 'videocam'
                          : 'document-attach'
                      }
                      size={20}
                      color={colors.activeText}
                    />
                  </View>
                  <View className="flex-1">
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.textPrimary }}
                      className="text-sm font-semibold"
                    >
                      {selectedFile.name}
                    </Text>
                    {selectedFile.size !== undefined && (
                      <Text
                        style={{ color: colors.textTertiary }}
                        className="text-xs"
                      >
                        {formatFileSize(selectedFile.size)}
                      </Text>
                    )}
                  </View>
                </View>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setSelectedFile(null)}
                  className="p-1.5 rounded-full"
                >
                  <Ionicons name="close-circle" size={22} color={colors.textTertiary} />
                </TouchableOpacity>
              </View>
            ) : (
              <View className="flex-row gap-2">
                {/* Pick PDF / Doc Button */}
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handlePickDocument}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                  className="flex-1 p-3.5 rounded-xl border border-dashed items-center justify-center flex-row"
                >
                  <Ionicons
                    name="document-attach-outline"
                    size={20}
                    color={colors.textPrimary}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-xs font-semibold"
                  >
                    Pick PDF / Doc
                  </Text>
                </TouchableOpacity>

                {/* Pick Video / Media Button */}
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handlePickMedia}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                  className="flex-1 p-3.5 rounded-xl border border-dashed items-center justify-center flex-row"
                >
                  <Ionicons
                    name="videocam-outline"
                    size={20}
                    color={colors.textPrimary}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={{ color: colors.textPrimary }}
                    className="text-xs font-semibold"
                  >
                    Pick Video / Photo
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* External link input if link post type is selected or as alternative */}
            {postType === 'link' && (
              <View className="mt-2">
                <TextInput
                  value={externalUrl}
                  onChangeText={setExternalUrl}
                  placeholder="https://drive.google.com/... or lecture link"
                  placeholderTextColor={colors.textTertiary}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  }}
                  className="h-11 px-3.5 rounded-xl border text-xs"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            )}
          </View>

          {/* Post Type Selector */}
          <View className="mb-4">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-sm font-semibold mb-2"
            >
              Resource Format
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {POST_TYPES.map((pt) => {
                const isSelected = postType === pt.value;
                return (
                  <TouchableOpacity
                    key={pt.value}
                    activeOpacity={0.8}
                    onPress={() => setPostType(pt.value)}
                    style={{
                      backgroundColor: isSelected ? colors.active : colors.surface,
                      borderColor: isSelected ? colors.active : colors.border,
                    }}
                    className="px-3.5 py-2 rounded-xl border"
                  >
                    <Text
                      style={{
                        color: isSelected ? colors.activeText : colors.textSecondary,
                      }}
                      className="text-xs font-semibold"
                    >
                      {pt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Category Selector */}
          <View className="mb-4">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-sm font-semibold mb-2"
            >
              Category
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {CATEGORIES.map((cat) => {
                const isSelected = materialCategory === cat.value;
                return (
                  <TouchableOpacity
                    key={cat.value}
                    activeOpacity={0.8}
                    onPress={() => setMaterialCategory(cat.value)}
                    style={{
                      backgroundColor: isSelected ? colors.active : colors.surface,
                      borderColor: isSelected ? colors.active : colors.border,
                    }}
                    className="px-3.5 py-2 rounded-xl border"
                  >
                    <Text
                      style={{
                        color: isSelected ? colors.activeText : colors.textSecondary,
                      }}
                      className="text-xs font-semibold"
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Study Level */}
          <View className="mb-4">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-sm font-semibold mb-2"
            >
              Study Year / Level
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {STUDY_LEVELS.map((lvl) => {
                const isSelected = studyLevel === lvl.value;
                return (
                  <TouchableOpacity
                    key={lvl.value}
                    activeOpacity={0.8}
                    onPress={() => setStudyLevel(lvl.value)}
                    style={{
                      backgroundColor: isSelected ? colors.active : colors.surface,
                      borderColor: isSelected ? colors.active : colors.border,
                    }}
                    className="px-3.5 py-2 rounded-xl border"
                  >
                    <Text
                      style={{
                        color: isSelected ? colors.activeText : colors.textSecondary,
                      }}
                      className="text-xs font-semibold"
                    >
                      {lvl.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Subject / Course Name */}
          <View className="mb-4">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-sm font-semibold mb-1.5"
            >
              Course / Subject <Text style={{ color: colors.textTertiary }} className="text-xs font-normal">(Optional)</Text>
            </Text>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder="e.g. Data Structures & Algorithms"
              placeholderTextColor={colors.textTertiary}
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.textPrimary,
              }}
              className="h-12 px-3.5 rounded-xl border text-sm"
            />
          </View>

          {/* Description */}
          <View className="mb-4">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-sm font-semibold mb-1.5"
            >
              Description <Text style={{ color: colors.textTertiary }} className="text-xs font-normal">(Optional)</Text>
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="What topics does this resource cover?"
              placeholderTextColor={colors.textTertiary}
              multiline
              numberOfLines={4}
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.textPrimary,
                height: 90,
                textAlignVertical: 'top',
              }}
              className="p-3.5 rounded-xl border text-sm"
            />
          </View>

          {/* Tags */}
          <View className="mb-6">
            <Text
              style={{ color: colors.textPrimary }}
              className="text-sm font-semibold mb-1.5"
            >
              Tags <Text style={{ color: colors.textTertiary }} className="text-xs font-normal">(Optional, comma separated)</Text>
            </Text>
            <TextInput
              value={tagsInput}
              onChangeText={setTagsInput}
              placeholder="e.g. exam, astu, algorithms, 2025"
              placeholderTextColor={colors.textTertiary}
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.textPrimary,
              }}
              className="h-12 px-3.5 rounded-xl border text-sm"
              autoCapitalize="none"
            />
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleSubmit}
            disabled={isSubmitting}
            style={{
              backgroundColor: colors.active,
            }}
            className="w-full h-12 rounded-xl items-center justify-center flex-row shadow-sm"
          >
            {isSubmitting ? (
              <View className="flex-row items-center">
                <ActivityIndicator color={colors.activeText} style={{ marginRight: 8 }} />
                <Text style={{ color: colors.activeText }} className="text-sm font-bold">
                  Publishing...
                </Text>
              </View>
            ) : (
              <>
                <Ionicons
                  name="cloud-upload-outline"
                  size={18}
                  color={colors.activeText}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={{ color: colors.activeText }}
                  className="text-sm font-bold"
                >
                  Publish Material
                </Text>
              </>
            )}
          </TouchableOpacity>
        </KeyboardAwareScrollView>
      </View>
    </Modal>
  );
}
