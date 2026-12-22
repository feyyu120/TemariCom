import React, { useEffect } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import { ChatMessage } from '../types';

interface MessageActionModalProps {
  isVisible: boolean;
  message: ChatMessage | null;
  isMine: boolean;
  onClose: () => void;
  onReply: (message: ChatMessage) => void;
  onCopy: (message: ChatMessage) => void;
  onForward: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
}

const MessageActionModalContent: React.FC<MessageActionModalProps> = ({
  isVisible,
  message,
  isMine,
  onClose,
  onReply,
  onCopy,
  onForward,
  onEdit,
  onDelete,
}) => {
  const { isDark, colors } = useTheme();

  useEffect(() => {
    if (isVisible) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
  }, [isVisible]);

  if (!message) return null;

  const isPending = message.id.startsWith('temp-');
  const canEdit = isMine && !isPending && message.message_type === 'text';
  const canDelete = !isPending;

  const handleAction = (callback: (msg: ChatMessage) => void) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onClose();
    // Allow modal closing transition to begin smoothly
    setTimeout(() => {
      callback(message);
    }, 150);
  };

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[
            styles.menuContainer,
            {
              backgroundColor: isDark ? '#1C2028' : '#FFFFFF',
              borderColor: colors.border,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Action: Reply */}
          <TouchableOpacity
            style={styles.actionItem}
            activeOpacity={0.7}
            onPress={() => handleAction(onReply)}
          >
            <Ionicons name="arrow-undo-outline" size={20} color={colors.textPrimary} />
            <Text style={[styles.actionText, { color: colors.textPrimary }]}>Reply</Text>
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: isDark ? '#272C38' : '#E8EBEF' }]} />

          {/* Action: Copy */}
          <TouchableOpacity
            style={styles.actionItem}
            activeOpacity={0.7}
            onPress={() => handleAction(onCopy)}
          >
            <Ionicons name="copy-outline" size={20} color={colors.textPrimary} />
            <Text style={[styles.actionText, { color: colors.textPrimary }]}>Copy</Text>
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: isDark ? '#272C38' : '#E8EBEF' }]} />

          {/* Action: Forward */}
          <TouchableOpacity
            style={styles.actionItem}
            activeOpacity={0.7}
            onPress={() => handleAction(onForward)}
          >
            <Ionicons name="arrow-redo-outline" size={20} color={colors.textPrimary} />
            <Text style={[styles.actionText, { color: colors.textPrimary }]}>Forward</Text>
          </TouchableOpacity>

          {/* Action: Edit (Only if user's own text message) */}
          {canEdit && (
            <>
              <View style={[styles.divider, { backgroundColor: isDark ? '#272C38' : '#E8EBEF' }]} />
              <TouchableOpacity
                style={styles.actionItem}
                activeOpacity={0.7}
                onPress={() => handleAction(onEdit)}
              >
                <Ionicons name="pencil-outline" size={20} color={colors.textPrimary} />
                <Text style={[styles.actionText, { color: colors.textPrimary }]}>Edit</Text>
              </TouchableOpacity>
            </>
          )}

          {/* Action: Delete (Only if user's own message) */}
          {canDelete && (
            <>
              <View style={[styles.divider, { backgroundColor: isDark ? '#272C38' : '#E8EBEF' }]} />
              <TouchableOpacity
                style={styles.actionItem}
                activeOpacity={0.7}
                onPress={() => handleAction(onDelete)}
              >
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
                <Text style={[styles.actionText, { color: colors.danger, fontWeight: '600' }]}>
                  Delete
                </Text>
              </TouchableOpacity>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export const MessageActionModal: React.FC<MessageActionModalProps> = (props) => {
  if (!props.isVisible || !props.message) return null;
  return <MessageActionModalContent {...props} />;
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  menuContainer: {
    width: 240,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 10,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
    gap: 14,
  },
  actionText: {
    fontSize: 15,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    width: '100%',
  },
});

