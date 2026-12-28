/**
 * The one-time code in DoseDuck's account emails. Supabase sends 6 digits by
 * default and allows up to 10, so any length in that range is accepted.
 */
export function normalizeCode(input: string): string {
  return input.replace(/\D/g, '');
}

export function codeError(code: string): string | null {
  if (!code) return 'Type the code from the email.';
  if (code.length < 6 || code.length > 10) return 'The code is the number in the email, usually 6 digits.';
  return null;
}
