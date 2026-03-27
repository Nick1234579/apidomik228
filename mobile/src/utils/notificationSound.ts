import { Platform } from 'react-native';

export async function playNotificationSound() {
  try {
    // Haptic feedback as notification on both platforms
    const Haptics = require('expo-haptics');
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // expo-haptics not available — silently ignore
  }

  // Additionally try to play a system sound on iOS
  if (Platform.OS === 'ios') {
    try {
      const { Audio } = require('expo-av');
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: false });
    } catch {
      // expo-av not available
    }
  }
}
