/**
 * DoseDuck's own confirm boxes and alerts, in place of the phone's default
 * `Alert.alert` box (which ignores the app's colours, font and dark mode).
 *
 * `showDialog` takes the same arguments as `Alert.alert`, so call sites stay one line.
 * Requests queue up: a follow-up dialog (say an error after "Delete") waits until the
 * one on screen closes. `<DialogHost />` in the root layout draws them.
 *
 * Pure TypeScript with no React Native imports, so the rules here are unit tested.
 */

export type DialogButtonStyle = 'default' | 'cancel' | 'destructive';

export type DialogButton = {
  text: string;
  style?: DialogButtonStyle;
  onPress?: () => void | Promise<void>;
};

export type DialogRequest = {
  id: number;
  title: string;
  message?: string;
  buttons: DialogButton[];
};

const OK: DialogButton = { text: 'OK' };

let queue: DialogRequest[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function subscribeDialogs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The dialog on screen now, or null. */
export function currentDialog(): DialogRequest | null {
  return queue[0] ?? null;
}

/** How many dialogs are waiting, the one on screen included. */
export function pendingDialogCount(): number {
  return queue.length;
}

/**
 * Shows a DoseDuck dialog. Same shape as `Alert.alert(title, message, buttons)`:
 * with no buttons it gets a single OK.
 */
export function showDialog(title: string, message?: string, buttons?: DialogButton[]): void {
  const list = buttons && buttons.length > 0 ? buttons : [OK];
  queue = [...queue, { id: nextId++, title, message: message || undefined, buttons: list }];
  emit();
}

/**
 * Closes the dialog on screen and then runs the chosen button's action, as the
 * phone's own alert does. An action that fails is logged, not left unhandled.
 */
export function chooseDialogButton(id: number, button: DialogButton | null): void {
  if (queue[0]?.id !== id) return; // Already closed (a double tap, or back and a tap together).
  queue = queue.slice(1);
  emit();
  if (!button?.onPress) return;
  try {
    const result = button.onPress();
    if (result && typeof (result as Promise<void>).catch === 'function') {
      (result as Promise<void>).catch((e) => console.warn(`"${button.text}" failed`, e));
    }
  } catch (e) {
    console.warn(`"${button.text}" failed`, e);
  }
}

/**
 * What the back button (or a tap outside) does: the Cancel button if there is one,
 * the only button of a plain notice, and nothing when the choice has to be made.
 */
export function dismissButton(buttons: DialogButton[]): DialogButton | null {
  const cancel = buttons.find((b) => b.style === 'cancel');
  if (cancel) return cancel;
  return buttons.length === 1 ? buttons[0] : null;
}

export type DialogLayout = 'row' | 'stack';

/** Side by side only fits short labels at normal text sizes. */
const ROW_MAX_LABEL = 10;
const ROW_MAX_FONT_SCALE = 1.3;

/**
 * Two short buttons sit side by side (Cancel on the left); otherwise they stack
 * full width, the main action on top and Cancel at the bottom. Stacking keeps
 * long labels and large text on one tidy line each.
 */
export function layoutButtons(
  buttons: DialogButton[],
  fontScale: number,
): { layout: DialogLayout; buttons: DialogButton[] } {
  const cancels = buttons.filter((b) => b.style === 'cancel');
  const others = buttons.filter((b) => b.style !== 'cancel');
  const fitsRow =
    buttons.length === 2 &&
    fontScale < ROW_MAX_FONT_SCALE &&
    buttons.every((b) => b.text.length <= ROW_MAX_LABEL);
  return fitsRow
    ? { layout: 'row', buttons: [...cancels, ...others] }
    : { layout: 'stack', buttons: [...others, ...cancels] };
}

/** Test helper: empties the queue. */
export function resetDialogsForTests(): void {
  queue = [];
  emit();
}
