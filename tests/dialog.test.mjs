// The rules behind DoseDuck's own confirm boxes and alerts (src/lib/dialog.ts).
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import {
  chooseDialogButton,
  currentDialog,
  dismissButton,
  layoutButtons,
  pendingDialogCount,
  resetDialogsForTests,
  showDialog,
  subscribeDialogs,
} from '../src/lib/dialog.ts';

const cancel = { text: 'Cancel', style: 'cancel' };
const remove = { text: 'Delete', style: 'destructive' };

describe('showDialog', () => {
  beforeEach(() => resetDialogsForTests());

  it('gives a plain notice a single OK, like Alert.alert', () => {
    showDialog('Could not save', 'No connection');
    const d = currentDialog();
    assert.equal(d.title, 'Could not save');
    assert.equal(d.message, 'No connection');
    assert.deepEqual(d.buttons.map((b) => b.text), ['OK']);
  });

  it('drops an empty message', () => {
    showDialog('Done', '');
    assert.equal(currentDialog().message, undefined);
  });

  it('queues a follow-up until the first one closes', () => {
    showDialog('Delete medicine?', 'Gone for good', [cancel, remove]);
    showDialog('Could not delete', 'Offline');
    assert.equal(pendingDialogCount(), 2);
    assert.equal(currentDialog().title, 'Delete medicine?');
    chooseDialogButton(currentDialog().id, cancel);
    assert.equal(currentDialog().title, 'Could not delete');
  });

  it('closes first, then runs the action, and ignores a second tap', () => {
    const seen = [];
    showDialog('Sign out?', undefined, [
      cancel,
      { text: 'Sign out', style: 'destructive', onPress: () => seen.push(currentDialog()) },
    ]);
    const { id, buttons } = currentDialog();
    chooseDialogButton(id, buttons[1]);
    chooseDialogButton(id, buttons[1]);
    assert.deepEqual(seen, [null]);
  });

  it('shows an error raised by the action as a new dialog when the action asks for it', async () => {
    showDialog('Delete?', undefined, [
      cancel,
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          showDialog('Could not delete', 'Offline');
        },
      },
    ]);
    chooseDialogButton(currentDialog().id, currentDialog().buttons[1]);
    await Promise.resolve();
    assert.equal(currentDialog().title, 'Could not delete');
  });

  it('does not let a failing action throw', async () => {
    const warn = console.warn;
    const warnings = [];
    console.warn = (...a) => warnings.push(a);
    try {
      showDialog('A', undefined, [{ text: 'Sync', onPress: () => { throw new Error('boom'); } }]);
      chooseDialogButton(currentDialog().id, currentDialog().buttons[0]);
      showDialog('B', undefined, [{ text: 'Async', onPress: () => Promise.reject(new Error('boom')) }]);
      chooseDialogButton(currentDialog().id, currentDialog().buttons[0]);
      await new Promise((r) => setTimeout(r, 0));
      assert.equal(warnings.length, 2);
      assert.equal(currentDialog(), null);
    } finally {
      console.warn = warn;
    }
  });

  it('tells subscribers about every change', () => {
    let calls = 0;
    const stop = subscribeDialogs(() => calls++);
    showDialog('One');
    chooseDialogButton(currentDialog().id, null);
    stop();
    showDialog('Two');
    assert.equal(calls, 2);
  });
});

describe('dismissButton (Back or a tap outside)', () => {
  it('picks Cancel when there is one', () => {
    assert.equal(dismissButton([remove, cancel]), cancel);
  });
  it('closes a plain notice', () => {
    const ok = { text: 'OK' };
    assert.equal(dismissButton([ok]), ok);
  });
  it('does nothing when a choice has to be made', () => {
    assert.equal(dismissButton([{ text: 'Keep' }, remove]), null);
  });
});

describe('layoutButtons', () => {
  it('puts two short buttons side by side with Cancel on the left', () => {
    const r = layoutButtons([remove, cancel], 1);
    assert.equal(r.layout, 'row');
    assert.deepEqual(r.buttons.map((b) => b.text), ['Cancel', 'Delete']);
  });
  it('stacks long labels with the main action on top', () => {
    const r = layoutButtons([cancel, { text: 'Delete account', style: 'destructive' }], 1);
    assert.equal(r.layout, 'stack');
    assert.deepEqual(r.buttons.map((b) => b.text), ['Delete account', 'Cancel']);
  });
  it('stacks at large text sizes', () => {
    assert.equal(layoutButtons([cancel, remove], 1.3).layout, 'stack');
  });
  it('stacks a single button', () => {
    assert.equal(layoutButtons([{ text: 'OK' }], 1).layout, 'stack');
  });
});
