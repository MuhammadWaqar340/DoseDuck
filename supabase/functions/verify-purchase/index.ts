// DoseDuck: check a Google Play purchase and unlock the account.
//
// The app sends { productId, purchaseToken, receipt, signature } with the user's session.
// `receipt` is the purchase JSON Google Play gives the phone and `signature` is Google's
// signature over it. This function checks that signature with the app's Play licence key
// (a public key), then records the purchase with the service-role-only `record_purchase` RPC.
// No Google Cloud key or billing account is needed. The phone acknowledges the purchase
// (finishTransaction) once this returns "unlocked".
//
// Runs only when someone buys or restores, so it costs nothing day to day.
//
// Secrets (Supabase dashboard > Edge Functions > Secrets):
//   PLAY_LICENSE_KEY             the app's Base64 RSA public key from Play Console >
//                                Monetize with Play > Monetization setup > Licensing.
//   GOOGLE_PLAY_SERVICE_ACCOUNT  optional: a service account JSON key. When set, the
//                                purchase is checked with the Play Developer API instead,
//                                which also sees refunds and acknowledges server-side.
//   ANDROID_PACKAGE              optional, defaults to com.doseduck.app
// SUPABASE_URL and the service key are provided by Supabase.
//
// Deploy with JWT verification off (`--no-verify-jwt`): the function checks the
// user's session itself, which works with both old and new Supabase API keys.

const PRODUCTS = new Set(['doseduck_lifetime']);
const PACKAGE = Deno.env.get('ANDROID_PACKAGE') ?? 'com.doseduck.app';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

/** The project's secret key: the new sb_secret_ key if present, else the legacy service_role key. */
function serviceKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    try {
      const parsed = JSON.parse(keys) as Record<string, string>;
      const first = parsed.default ?? Object.values(parsed)[0];
      if (first) return first;
    } catch {
      // fall through
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

function serviceHeaders(): Record<string, string> {
  const key = serviceKey();
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  // Legacy keys are JWTs and also go in Authorization; new secret keys go in apikey only.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  return headers;
}

async function currentUserId(req: Request): Promise<string | null> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: serviceKey() },
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: string };
  return user.id ?? null;
}

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

type ServiceAccount = { client_email: string; private_key: string };
let cachedToken: { value: string; expires: number } | null = null;

/** An OAuth access token for the Play Developer API, signed with the service account key. */
async function googleAccessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expires > now + 60) return cachedToken.value;

  const enc = new TextEncoder();
  const header = base64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = base64url(
    enc.encode(
      JSON.stringify({
        iss: account.client_email,
        scope: 'https://www.googleapis.com/auth/androidpublisher',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      }),
    ),
  );
  const pem = account.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${header}.${claims}`)),
  );
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${base64url(signature)}`,
    }),
  });
  if (!res.ok) throw new Error(`Google sign-in failed (${res.status})`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: body.access_token, expires: now + body.expires_in };
  return body.access_token;
}

/** True when Google Play's signature over the receipt checks out with the licence key. */
async function receiptSigned(receipt: string, signature: string, licenseKey: string): Promise<boolean> {
  try {
    const der = Uint8Array.from(atob(licenseKey.replace(/\s+/g, '')), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey(
      'spki',
      der,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-1' },
      false,
      ['verify'],
    );
    const sig = Uint8Array.from(atob(signature.replace(/\s+/g, '')), (c) => c.charCodeAt(0));
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, new TextEncoder().encode(receipt));
  } catch (e) {
    console.error('Signature check failed', e);
    return false;
  }
}

type SignedReceipt = {
  orderId?: string;
  packageName?: string;
  productId?: string;
  productIds?: string[];
  purchaseTime?: number;
  purchaseState?: number; // 0 purchased, 4 pending
  purchaseToken?: string;
};

async function record(
  userId: string,
  purchaseToken: string,
  productId: string,
  orderId: string | null,
  purchasedAt: number,
  isTest: boolean,
): Promise<Response | null> {
  const recorded = await fetch(`${SUPABASE_URL}/rest/v1/rpc/record_purchase`, {
    method: 'POST',
    headers: serviceHeaders(),
    body: JSON.stringify({
      p_user: userId,
      p_token: purchaseToken,
      p_product: productId,
      p_order: orderId,
      p_purchased_at: new Date(purchasedAt).toISOString(),
      p_is_test: isTest,
    }),
  });
  if (!recorded.ok) {
    console.error('record_purchase failed', recorded.status, await recorded.text());
    return json({ error: 'save_failed' }, 500);
  }
  return null;
}

type ProductPurchase = {
  purchaseState?: number; // 0 purchased, 1 cancelled, 2 pending
  acknowledgementState?: number; // 0 not yet, 1 acknowledged
  orderId?: string;
  purchaseTimeMillis?: string;
  purchaseType?: number; // 0 = licence test
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const userId = await currentUserId(req);
  if (!userId) return json({ error: 'not_signed_in' }, 401);

  let productId = '';
  let purchaseToken = '';
  let receipt = '';
  let signature = '';
  try {
    const body = (await req.json()) as {
      productId?: unknown;
      purchaseToken?: unknown;
      receipt?: unknown;
      signature?: unknown;
    };
    productId = typeof body.productId === 'string' ? body.productId : '';
    purchaseToken = typeof body.purchaseToken === 'string' ? body.purchaseToken : '';
    receipt = typeof body.receipt === 'string' ? body.receipt : '';
    signature = typeof body.signature === 'string' ? body.signature : '';
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  if (
    !PRODUCTS.has(productId) ||
    !purchaseToken ||
    purchaseToken.length > 1000 ||
    receipt.length > 10000 ||
    signature.length > 2000
  ) {
    return json({ error: 'bad_request' }, 400);
  }

  const rawAccount = Deno.env.get('GOOGLE_PLAY_SERVICE_ACCOUNT');
  const licenseKey = Deno.env.get('PLAY_LICENSE_KEY');

  if (!rawAccount) {
    if (!licenseKey) return json({ error: 'not_configured' }, 503);
    if (!receipt || !signature) return json({ status: 'invalid' });
    if (!(await receiptSigned(receipt, signature, licenseKey))) return json({ status: 'invalid' });

    let signed: SignedReceipt;
    try {
      signed = JSON.parse(receipt) as SignedReceipt;
    } catch {
      return json({ status: 'invalid' });
    }
    const products = signed.productIds ?? (signed.productId ? [signed.productId] : []);
    if (
      signed.packageName !== PACKAGE ||
      signed.purchaseToken !== purchaseToken ||
      !products.includes(productId)
    ) {
      return json({ status: 'invalid' });
    }
    if (signed.purchaseState === 4) return json({ status: 'pending' });
    if (signed.purchaseState !== 0) return json({ status: 'cancelled' });

    const failed = await record(
      userId,
      purchaseToken,
      productId,
      signed.orderId ?? null,
      Number(signed.purchaseTime ?? Date.now()),
      !signed.orderId,
    );
    return failed ?? json({ status: 'unlocked' });
  }

  let purchase: ProductPurchase;
  let accessToken: string;
  try {
    accessToken = await googleAccessToken(JSON.parse(rawAccount) as ServiceAccount);
    const url =
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(PACKAGE)}` +
      `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (res.status === 400 || res.status === 404 || res.status === 410) {
      return json({ status: 'invalid' });
    }
    if (!res.ok) return json({ error: 'google_error', code: res.status }, 502);
    purchase = (await res.json()) as ProductPurchase;
  } catch (e) {
    console.error('Play check failed', e);
    return json({ error: 'google_error' }, 502);
  }

  if (purchase.purchaseState === 2) return json({ status: 'pending' });
  if (purchase.purchaseState !== 0) return json({ status: 'cancelled' });

  const failed = await record(
    userId,
    purchaseToken,
    productId,
    purchase.orderId ?? null,
    Number(purchase.purchaseTimeMillis ?? Date.now()),
    purchase.purchaseType === 0,
  );
  if (failed) return failed;

  // Google refunds purchases that are not acknowledged within 3 days. The app also
  // acknowledges when it finishes the transaction; doing it here covers a crash.
  if (purchase.acknowledgementState === 0) {
    const ack = await fetch(
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(PACKAGE)}` +
        `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`,
      { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: '{}' },
    );
    if (!ack.ok) console.warn('Acknowledge failed', ack.status);
  }

  return json({ status: 'unlocked' });
});
