// Which way a page change goes, for the page slide on a phone: into one person or message ('deeper'), out of it ('back'), or neither.
const deep = (hash: string) => hash.replace(/^#\/?/, '').split('/').filter(Boolean).length > 1;
export const turnOf = (from: string, to: string): 'deeper' | 'back' | '' => (deep(to) && !deep(from) ? 'deeper' : !deep(to) && deep(from) ? 'back' : '');
