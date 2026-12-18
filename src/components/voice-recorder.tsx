import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { stopVoice } from '@/lib/voice';

type Props = {
  /** True when this medicine already has a saved (or pending) recording. */
  hasRecording: boolean;
  onRecorded: (uri: string) => void;
  onPlay: () => void;
  onDelete: () => void;
};

/** Record a personal message ("Ammi, time for your sugar tablet") for one medicine. */
export function VoiceRecorder({ hasRecording, onRecorded, onPlay, onDelete }: Props) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder);
  const [starting, setStarting] = useState(false);

  async function start() {
    setStarting(true);
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        Alert.alert('Microphone needed', 'Allow microphone access to record your own reminder.');
        return;
      }
      stopVoice();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } finally {
      setStarting(false);
    }
  }

  async function stop() {
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    if (recorder.uri) onRecorded(recorder.uri);
  }

  if (state.isRecording) {
    return (
      <View style={{ gap: 8 }}>
        <AppText>🔴 Recording… {Math.round(state.durationMillis / 1000)}s</AppText>
        <Button title="Stop recording" variant="danger" onPress={stop} />
      </View>
    );
  }

  return (
    <View style={{ gap: 8 }}>
      {hasRecording ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button title="Play" icon="▶️" variant="secondary" onPress={onPlay} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Re-record" icon="🎙️" variant="secondary" onPress={start} loading={starting} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Delete" variant="ghost" onPress={onDelete} />
          </View>
        </View>
      ) : (
        <Button title="Record my voice" icon="🎙️" variant="secondary" onPress={start} loading={starting} />
      )}
    </View>
  );
}
