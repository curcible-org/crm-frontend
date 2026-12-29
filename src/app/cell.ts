// Text from strangers that goes into a spreadsheet. The same rule as `safe_cell` on the server.
const UNSEEN = /[\p{Cc}\p{Cf}\p{Zs}\p{Zl}\p{Zp}'"]/u;
/** Whether it could be read as a formula, also behind spaces, letters that nobody sees, and with the wide signs of Asian keyboards. */
const runs = (text: string) => { for (const letter of text) { if (UNSEEN.test(letter)) continue; return '=+-@\u2212'.includes(letter.normalize('NFKC')[0]); } return false; };
/** One cell of a copied table: on one line, and a formula stays text, and so does a quote, which would swallow the cells after it. Plain numbers and phone numbers are fine. */
export const cell = (v: string | null | undefined) => (v ?? '').replace(/[\t\r\n]+/g, ' ').split(/(;)/).map((x) => ((runs(x) && !/^ *\+?[0-9 ().-]+$/.test(x)) || /^\s*"/.test(x) ? `'${x}` : x)).join('');
