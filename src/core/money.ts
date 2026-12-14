// The only place that reads, shows or adds up money. Amounts are whole cents, so nothing is ever rounded.
export const EXAMPLE = '1850.50 or 1,850.50';
export const LARGEST = 999_999_999; // cents, 9,999,999.99. A guard against typing mistakes, and small enough that totals stay exact. Not a price policy.
const CURRENCIES = ['CAD', 'USD'];
export const isCurrency = (c: unknown): c is 'CAD' | 'USD' => CURRENCIES.includes(c as string);

/** Digits, or digits in groups of three with commas, then at most two digits for cents after a point. Anything else is refused, never repaired. */
const WRITTEN = /^(0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.(\d{1,2}))?$/;
export function readAmount(written: unknown): { cents: number; error?: undefined } | { cents?: undefined; error: string } {
  const t = typeof written === 'string' ? written.trim() : '?', m = WRITTEN.exec(t), no = (error: string) => ({ error });
  if (!t) return no('Enter the amount, for example 1850.50.');
  if (!m) return no(/^-/.test(t) ? 'The amount must be more than 0.' : /,\d{1,2}$/.test(t) ? 'Use a point for cents, not a comma. For example 1850.50.' : /\.(\d{3,})?$/.test(t) ? 'Write cents with two digits after the point. For example 1850.50.' : `This amount is not clear. Write it like ${EXAMPLE}.`);
  const whole = m[1].replaceAll(',', ''), cents = whole.length > 7 ? Infinity : Number(whole) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return cents > LARGEST ? no('This amount is too large. Check it.') : cents === 0 ? no('The amount must be more than 0.') : { cents };
}
/** 185050 becomes 1,850.50 and 185000 becomes 1,850. */
export const formatCents = (cents: number) => `${Math.floor(cents / 100).toLocaleString('en-CA')}${cents % 100 ? `.${String(cents % 100).padStart(2, '0')}` : ''}`;
/** An amount already on a record, such as "CAD 1,850.50". */
export function stored(text = ''): { currency: string; cents: number } | null {
  const [currency, n] = text.split(' '), { cents } = readAmount(n ?? '');
  return cents === undefined || !isCurrency(currency) ? null : { currency, cents };
}
