import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

export interface PickedImage {
  uri: string;
  mimeType: string;
  extension: string;
}

/**
 * Prompts the user to select an avatar from either Camera or Image Library.
 * Handles platform permissions, square cropping [1, 1], and quality optimization.
 */
export async function promptAvatarSelection(): Promise<PickedImage | null> {
  return new Promise((resolve) => {
    const launch = async (useCamera: boolean) => {
      try {
        if (useCamera) {
          const { status } = await ImagePicker.requestCameraPermissionsAsync();
          if (status !== 'granted') {
            Alert.alert(
              'Camera Permission',
              'Camera access is required to take a new profile photo.'
            );
            resolve(null);
            return;
          }

          const result = await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
          });

          if (!result.canceled && result.assets && result.assets.length > 0) {
            const asset = result.assets[0];
            resolve(formatAsset(asset));
            return;
          }
        } else {
          const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (status !== 'granted') {
            Alert.alert(
              'Photo Library Permission',
              'Photo library access is required to choose a profile photo.'
            );
            resolve(null);
            return;
          }

          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
          });

          if (!result.canceled && result.assets && result.assets.length > 0) {
            const asset = result.assets[0];
            resolve(formatAsset(asset));
            return;
          }
        }
      } catch (err) {
        console.warn('[avatarPicker] Error picking image:', err);
      }
      resolve(null);
    };

    Alert.alert(
      'Profile Photo',
      'Choose an option to update your profile photo',
      [
        {
          text: 'Take Photo',
          onPress: () => launch(true),
        },
        {
          text: 'Choose from Gallery',
          onPress: () => launch(false),
        },
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => resolve(null),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(null) }
    );
  });
}

function formatAsset(asset: ImagePicker.ImagePickerAsset): PickedImage {
  let mimeType = asset.mimeType || 'image/jpeg';
  const uri = asset.uri;
  const lower = uri.toLowerCase();

  if (lower.endsWith('.png')) mimeType = 'image/png';
  else if (lower.endsWith('.webp')) mimeType = 'image/webp';
  else if (lower.endsWith('.heic') || lower.endsWith('.heif')) mimeType = 'image/heic';
  else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) mimeType = 'image/jpeg';

  let extension = 'jpg';
  if (mimeType.includes('png')) extension = 'png';
  else if (mimeType.includes('webp')) extension = 'webp';
  else if (mimeType.includes('heic') || mimeType.includes('heif')) extension = 'heic';

  return {
    uri,
    mimeType,
    extension,
  };
}

