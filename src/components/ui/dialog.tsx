import { useEffect, useRef, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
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

/**
 * The DoseDuck dialog shell: a dim layer and a rounded card in the app's colours,
 * shared by alerts (`DialogHost`) and the time and date pickers. Back and a tap on
 * the dim layer call `onDismiss`; leave it out when a choice has to be made.
 */
export function DialogFrame({
  visible,
  onDismiss,
  maxWidth = 420,
  children,
}: {
  visible: boolean;
  onDismiss?: () => void;
  maxWidth?: number;
  children: ReactNode;
}) {
  const { colors, shadows } = useTheme();
  const { height } = useWindowDimensions();
  const close = () => onDismiss?.();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg }}>
        {/* The dim layer: tapping it is the same as Back. Hidden from screen readers. */}
        <Pressable
          onPress={close}
          accessible={false}
          importantForAccessibility="no"
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.scrim }}
        />
        {visible ? (
          <View
            accessibilityViewIsModal
            style={{
              width: '100%',
              maxWidth,
              maxHeight: height * 0.9,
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
            {children}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

/** A dialog's title, focused for the screen reader when the dialog opens (iOS does this itself). */
export function DialogTitle({ children, focusKey }: { children: ReactNode; focusKey: unknown }) {
  const ref = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const t = setTimeout(() => {
      if (ref.current) AccessibilityInfo.sendAccessibilityEvent(ref.current, 'focus');
    }, 300);
    return () => clearTimeout(t);
  }, [focusKey]);
  return (
    <AppText ref={ref} variant="headline" accessibilityRole="header">
      {children}
    </AppText>
  );
}

/** Cancel is the quiet choice, a destructive one is red, anything else is the main blue button. */
function variantFor(button: DialogButton, onlyButton: boolean): ButtonVariant {
  if (onlyButton) return 'primary';
  if (button.style === 'cancel') return 'secondary';
  if (button.style === 'destructive') return 'danger';
  return 'primary';
}

/** A dialog's buttons: side by side when short, stacked when long or the text is large. */
export function DialogButtons({
  buttons: given,
  onChoose,
  keyPrefix,
}: {
  buttons: DialogButton[];
  onChoose: (button: DialogButton) => void;
  keyPrefix: string | number;
}) {
  const { fontScale } = useWindowDimensions();
  const { layout, buttons } = layoutButtons(given, fontScale);
  const onlyButton = buttons.length === 1;
  return (
    <View
      style={{
        flexDirection: layout === 'row' ? 'row' : 'column',
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
      }}>
      {buttons.map((b, i) => (
        <Button
          key={`${keyPrefix}-${i}`}
          title={b.text}
          variant={variantFor(b, onlyButton)}
          onPress={() => onChoose(b)}
          style={layout === 'row' ? { flex: 1 } : undefined}
        />
      ))}
    </View>
  );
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
  const dismiss = dialog ? dismissButton(dialog.buttons) : null;

  return (
    <DialogFrame
      visible={!!dialog}
      onDismiss={dialog && dismiss ? () => chooseDialogButton(dialog.id, dismiss) : undefined}>
      {dialog ? (
        <>
          {/* Long messages at large text sizes scroll; the buttons always stay in view. */}
          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.sm }}
            bounces={false}>
            <DialogTitle focusKey={dialog.id}>{dialog.title}</DialogTitle>
            {dialog.message ? (
              <AppText variant="body" muted>
                {dialog.message}
              </AppText>
            ) : null}
          </ScrollView>
          <DialogButtons
            buttons={dialog.buttons}
            keyPrefix={dialog.id}
            onChoose={(b) => chooseDialogButton(dialog.id, b)}
          />
        </>
      ) : null}
    </DialogFrame>
  );
}
