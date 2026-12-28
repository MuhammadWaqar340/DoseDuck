import { useEffect, useRef, useSyncExternalStore, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type Text,
} from 'react-native';

import {
  chooseDialogButton,
  currentDialog,
  dismissButton,
  layoutButtons,
  subscribeDialogs,
  type DialogButton,
} from '@/lib/dialog';
import { radius, spacing, useTheme } from '@/theme';

import { Button, type ButtonVariant } from './button';
import { AppText } from './text';

/** Cancel is the quiet choice, a destructive one is red, anything else is the main blue button. */
function variantFor(button: DialogButton, onlyButton: boolean): ButtonVariant {
  if (onlyButton) return 'primary';
  if (button.style === 'cancel') return 'secondary';
  if (button.style === 'destructive') return 'danger';
  return 'primary';
}

/**
 * Draws the dialogs that `showDialog` (src/lib/dialog.ts) asks for, in DoseDuck's
 * colours, font and light or dark mode. Mounted once in the root layout so a dialog
 * can outlive the screen that asked for it (for example after the reminder closes).
 *
 * Accessibility: the card is the only thing a screen reader can reach, the title is
 * a header and gets focus first, buttons are at least 52dp tall, text follows the
 * phone's size up to 200%, and Back works whenever there is a safe way out
 * (Cancel, or OK on a plain notice).
 */
export function DialogHost() {
  const dialog = useSyncExternalStore(subscribeDialogs, currentDialog, currentDialog);
  const { colors, shadows } = useTheme();
  const { height, fontScale } = useWindowDimensions();
  const titleRef = useRef<ComponentRef<typeof Text>>(null);

  // Move the screen reader to the new dialog's title (iOS does this for modals by itself).
  useEffect(() => {
    if (!dialog || Platform.OS !== 'android') return;
    const t = setTimeout(() => {
      if (titleRef.current) AccessibilityInfo.sendAccessibilityEvent(titleRef.current, 'focus');
    }, 300);
    return () => clearTimeout(t);
  }, [dialog]);

  const dismiss = dialog ? dismissButton(dialog.buttons) : null;
  const close = () => {
    if (dialog && dismiss) chooseDialogButton(dialog.id, dismiss);
  };
  const { layout, buttons } = dialog ? layoutButtons(dialog.buttons, fontScale) : { layout: 'stack', buttons: [] };
  const onlyButton = buttons.length === 1;

  return (
    <Modal
      visible={!!dialog}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl }}>
        {/* The dim layer: tapping it is the same as Back. Hidden from screen readers. */}
        <Pressable
          onPress={close}
          accessible={false}
          importantForAccessibility="no"
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.scrim }}
        />
        {dialog ? (
          <View
            accessibilityViewIsModal
            style={{
              width: '100%',
              maxWidth: 420,
              maxHeight: height * 0.85,
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              borderCurve: 'continuous',
              borderWidth: 1,
              borderColor: shadows.edge,
              boxShadow: shadows.raised,
              paddingTop: spacing.xl,
              paddingBottom: spacing.lg,
              gap: spacing.lg,
            }}>
            {/* Long messages at large text sizes scroll; the buttons always stay in view. */}
            <ScrollView
              style={{ flexGrow: 0, flexShrink: 1 }}
              contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.sm }}
              bounces={false}>
              <AppText ref={titleRef} variant="headline" accessibilityRole="header">
                {dialog.title}
              </AppText>
              {dialog.message ? (
                <AppText variant="body" muted>
                  {dialog.message}
                </AppText>
              ) : null}
            </ScrollView>
            <View
              style={{
                flexDirection: layout === 'row' ? 'row' : 'column',
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
              }}>
              {buttons.map((b, i) => (
                <Button
                  key={`${dialog.id}-${i}`}
                  title={b.text}
                  variant={variantFor(b, onlyButton)}
                  onPress={() => chooseDialogButton(dialog.id, b)}
                  style={layout === 'row' ? { flex: 1 } : undefined}
                />
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
