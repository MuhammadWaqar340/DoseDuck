import { requireOptionalNativeModule } from 'expo';
import {
  ErrorCode,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  type Purchase,
} from 'expo-iap';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { LIFETIME_SKU } from '@/lib/plan';
import { supabase } from '@/lib/supabase';

/**
 * The one-time unlock through Google Play billing (no third-party service).
 *
 * Google Play takes the payment; the verify-purchase Edge Function checks Google's
 * signature on the purchase receipt and records it on the user's profile. Only then is
 * the purchase finished (acknowledged) on the phone, so a failed check never loses
 * anyone's money: Google refunds purchases nobody acknowledges within 3 days.
 *
 * Billing needs a build with the expo-iap native module. Older APKs and Expo Go have
 * none, and the unlock screen explains that instead of crashing.
 */

export const storeAvailable =
  Platform.OS === 'android' && requireOptionalNativeModule('ExpoIap') != null;

export type PurchaseOutcome = 'unlocked' | 'pending' | 'cancelled';

export class PurchaseFailure extends Error {}

let connection: Promise<boolean> | null = null;

async function connect(): Promise<void> {
  if (!storeAvailable) throw new PurchaseFailure('Purchases need the newest DoseDuck app.');
  connection ??= initConnection().catch((e: unknown) => {
    connection = null;
    throw e;
  });
  if (!(await connection)) {
    connection = null;
    throw new PurchaseFailure('Google Play is not available on this phone right now.');
  }
}

/** The price Google Play shows this person, like "$4.99", or null if it can't be read. */
export async function loadPrice(): Promise<string | null> {
  try {
    await connect();
    const products = await fetchProducts({ skus: [LIFETIME_SKU], type: 'in-app' });
    const product = products?.find((p) => p.id === LIFETIME_SKU);
    return product?.displayPrice ?? null;
  } catch (e) {
    console.warn('Could not load the price', e);
    return null;
  }
}

async function friendlyFunctionError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body = (await error.context.json().catch(() => ({}))) as { error?: string };
    if (body.error === 'not_configured') {
      return 'Purchases are not switched on yet. Your payment is safe and Google will refund it if it can’t be confirmed.';
    }
    if (body.error === 'not_signed_in') return 'Please sign in again, then tap Restore purchase.';
  }
  return 'We couldn’t confirm the purchase just now. Tap Restore purchase in a minute.';
}

/** Ask the server to check the purchase with Google and unlock this account. */
async function verify(purchase: Purchase): Promise<PurchaseOutcome | 'invalid'> {
  if (!purchase.purchaseToken) return 'invalid';
  const { data, error } = await supabase.functions.invoke<{ status: string }>('verify-purchase', {
    body: {
      productId: purchase.productId,
      purchaseToken: purchase.purchaseToken,
      receipt: 'dataAndroid' in purchase ? purchase.dataAndroid : undefined,
      signature: 'signatureAndroid' in purchase ? purchase.signatureAndroid : undefined,
    },
  });
  if (error) throw new PurchaseFailure(await friendlyFunctionError(error));
  const status = data?.status;
  if (status === 'unlocked') {
    await finishTransaction({ purchase, isConsumable: false }).catch((e: unknown) =>
      console.warn('Could not finish the purchase; restoring later will try again', e),
    );
    return 'unlocked';
  }
  if (status === 'pending') return 'pending';
  if (status === 'cancelled') return 'cancelled';
  return 'invalid';
}

/** Open Google Play's payment sheet and wait for the result. */
export async function buyLifetime(): Promise<PurchaseOutcome> {
  await connect();
  const result = new Promise<Purchase | 'cancelled'>((resolve, reject) => {
    const updated = purchaseUpdatedListener((purchase) => {
      if (purchase.productId !== LIFETIME_SKU) return;
      done();
      resolve(purchase);
    });
    const failed = purchaseErrorListener((error) => {
      done();
      if (error.code === ErrorCode.UserCancelled) resolve('cancelled');
      else if (error.code === ErrorCode.AlreadyOwned) resolve('cancelled');
      else reject(new PurchaseFailure(error.message || 'Google Play could not take the payment.'));
    });
    function done() {
      updated.remove();
      failed.remove();
    }
    requestPurchase({ request: { google: { skus: [LIFETIME_SKU] } }, type: 'in-app' }).catch(
      (e: unknown) => {
        done();
        reject(e instanceof Error ? e : new PurchaseFailure(String(e)));
      },
    );
  });

  const purchase = await result;
  if (purchase === 'cancelled') {
    // "Already owned": the person bought it before, maybe on another account.
    const restored = await restorePurchase().catch(() => 'none' as const);
    return restored === 'unlocked' ? 'unlocked' : 'cancelled';
  }
  if (purchase.purchaseState === 'pending') return 'pending';
  const outcome = await verify(purchase);
  if (outcome === 'invalid') throw new PurchaseFailure('Google Play did not confirm this purchase.');
  return outcome;
}

/** Find an earlier purchase on this Google account and unlock the signed-in account with it. */
export async function restorePurchase(): Promise<PurchaseOutcome | 'none'> {
  await connect();
  const owned = (await getAvailablePurchases()).filter((p) => p.productId === LIFETIME_SKU);
  if (owned.length === 0) return 'none';
  let pending = false;
  for (const purchase of owned) {
    if (purchase.purchaseState === 'pending') {
      pending = true;
      continue;
    }
    if ((await verify(purchase)) === 'unlocked') return 'unlocked';
  }
  return pending ? 'pending' : 'none';
}

let recovered = false;

/**
 * Once per app session, quietly finish a purchase that was paid but never confirmed
 * (the app closed mid-purchase, or a pending payment went through later).
 * Returns true when it unlocked the account.
 */
export async function recoverPurchase(): Promise<boolean> {
  if (!storeAvailable || recovered) return false;
  recovered = true;
  try {
    return (await restorePurchase()) === 'unlocked';
  } catch (e) {
    console.warn('Could not check for an earlier purchase', e);
    return false;
  }
}
