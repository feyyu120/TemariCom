import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/src/theme';

export default function AuthNavigator() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>This is the entery text</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  title: {
    fontSize: 24,
    color: colors.text,
  },
});
