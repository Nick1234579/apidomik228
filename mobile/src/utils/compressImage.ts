import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';

const MAX_SIDE = 1600;
const QUALITY = 0.7;
const THRESHOLD_BYTES = 500 * 1024;

const AVATAR_SIZE = 400;
const AVATAR_QUALITY = 0.75;

export async function compressImage(uri: string): Promise<string> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return uri;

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

export async function compressAvatar(uri: string): Promise<string> {
  try {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: AVATAR_SIZE, height: AVATAR_SIZE } }],
      { compress: AVATAR_QUALITY, format: ImageManipulator.SaveFormat.JPEG }
    );
    return result.uri;
  } catch {
    return uri;
  }
}
