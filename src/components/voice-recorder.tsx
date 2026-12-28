import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText, Button, IconButton } from '@/components/ui';
import { stopVoice } from '@/lib/voice';
import { radius, spacing, useTheme } from '@/theme';
import { showDialog } from '@/lib/dialog';

type Props = {
  /** True when this medicine already has a saved (or pending) recording. */
  hasRecording: boolean;
  onRecorded: (uri: string) => void;
  onPlay: () => void;
  onDelete: () => void;
};

/** Record a personal message ("Ammi, time for your sugar tablet") for one medicine. */
export function VoiceRecorder({ hasRecording, onRecorded, onPlay, onDelete }: Props) {
  const { colors } = useTheme();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder);
  const [starting, setStarting] = useState(false);

  async function start() {
    setStarting(true);
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        showDialog('Microphone needed', 'Allow microphone access to record your own reminder.');
        return;
      }
      stopVoice();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (e) {
      showDialog('Couldn’t start recording', e instanceof Error ? e.message : String(e));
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
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.danger }} />
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
            Recording… {Math.round(state.durationMillis / 1000)}s
          </AppText>
        </View>
        <Button title="Stop recording" icon="stop" variant="danger" onPress={stop} />
      </View>
    );
  }

  if (!hasRecording) {
    return <Button title="Record my voice" icon="mic" variant="secondary" onPress={start} loading={starting} />;
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        backgroundColor: colors.primarySoft,
        borderRadius: radius.md,
        padding: spacing.sm,
      }}>
      <IconButton icon="play" label="Play my recording" variant="primary" onPress={onPlay} />
      <AppText variant="bodyStrong" color="onPrimarySoft" style={{ flex: 1 }}>
        Your voice is saved
      </AppText>
      <IconButton icon="replay" label="Record again" onPress={start} disabled={starting} />
      <IconButton icon="delete" label="Delete my recording" variant="danger" onPress={onDelete} />
    </View>
  );
}
