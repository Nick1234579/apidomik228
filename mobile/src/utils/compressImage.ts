import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';

const MAX_SIDE = 2560;
const QUALITY = 0.85;
const THRESHOLD_BYTES = 2 * 1024 * 1024;

export async function compressImage(uri: string): Promise<string> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return uri;

    // Skip small files
    if ('size' in info && info.size && info.size < THRESHOLD_BYTES) {
      return uri;
    }

    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: MAX_SIDE } }],
      { compress: QUALITY, format: ImageManipulator.SaveFormat.JPEG }
    );

    return result.uri;
  } catch {
    return uri;
  }
}
