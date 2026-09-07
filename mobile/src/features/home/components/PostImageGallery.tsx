import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { PostImage } from '../types';

interface PostImageGalleryProps {
  images: PostImage[];
}

export const PostImageGallery: React.FC<PostImageGalleryProps> = ({ images }) => {
  if (!images || images.length === 0) return null;

  return (
    <View className="flex-row gap-2 my-3 overflow-hidden rounded-xl">
      {images.map((img, index) => (
        <View
          key={img.id || index}
          className="flex-1 h-[110px] rounded-lg overflow-hidden border border-border-light dark:border-[#21262D] bg-[#161B22]"
        >
          <Image
            source={{ uri: img.url }}
            style={styles.image}
            contentFit="cover"
            transition={200}
          />
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  image: {
    width: '100%',
    height: '100%',
  },
});

export default React.memo(PostImageGallery);

