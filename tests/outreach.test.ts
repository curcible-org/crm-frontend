// The first message to somebody who was found, and what is read from their post.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { FoundLead } from '../src/app/found.ts';
import type { Item } from '../src/app/leadchat.ts';
import { aiDraft, draftTo, foundIn, gapIn, siteOf, stageOf, subjectTo } from '../src/app/reallead.ts';

const lead = (x: Partial<FoundLead> = {}) => ({ id: 'l', name: 'Looking for a wedding photographer', source: 'facebook', source_ref: 'https://www.facebook.com/groups/1/posts/2', matched_service: 'wedding', intent: 'asked', location: null, score: 8, reason: null, phone: null, email: null, website: null, social_url: null, ...x }) as FoundLead;

test('a draft says only what the lead says', () => {
  assert.match(draftTo(lead({ contact: { name: 'Nia Fictional' }, wanted_on: '2027-05-08' }), 'Studio North', 'Asha'), /^Hello Nia, this is Studio North\. I saw your post looking for a photographer for your wedding on .*8\. .*\n\nAsha$/);
  assert.match(draftTo(lead({ matched_service: 'photography', wanted_on: 'next summer' }), 'S'), /^Hello, this is S\. I saw your post looking for a photographer\. Are you/);
  assert.doesNotMatch(draftTo(lead({ intent: 'cold' }), 'S'), /saw your|still looking/);
  assert.equal(subjectTo(lead()), 'Photographer for your wedding');
});
test('a draft invites them to the enquiry form while it is open', () => {
  const link = 'https://crm.example.com/f/abc';
  for (const intent of ['asked', 'cold'] as const) assert.match(draftTo(lead({ intent, form_link: link }), 'S', 'Asha'), /\n\nYou can reply here, .* form: https:\/\/crm\.example\.com\/f\/abc\n\nAsha$/);
  assert.doesNotMatch(draftTo(lead({ form_link: null }), 'S'), /form|http/);
});
test('an email and a phone number are read from a post, and nothing else is taken for one', () => {
  assert.deepEqual(foundIn('Write to nia.f@example.co.uk. Or call (416) 555-0123, thanks'), { email: 'nia.f@example.co.uk', phone: '(416) 555-0123' });
  assert.deepEqual(foundIn('+1 416.555.0123'), { email: '', phone: '+1 416.555.0123' });
  assert.deepEqual(foundIn('June 26, 2027, 8-10 hours, under $3,000, ref 12345678901234'), { email: '', phone: '' });
});
test('a lead that was written to says so in the list', () => {
  assert.equal(stageOf(lead({ status: 'new' })), 'Found'); assert.equal(stageOf(lead({ status: 'new', outreach_state: 'sent' })), 'Contacted'); assert.equal(stageOf(lead({ status: 'taken', outreach_state: 'sent' })), 'Taken');
});
test('Instagram and Facebook are named, and an Instagram account by its handle', () => {
  assert.deepEqual(siteOf(lead({ source: 'instagram', social_url: 'https://www.instagram.com/nia.fictional/' })), { name: 'Instagram', handle: '@nia.fictional' });
  assert.deepEqual(siteOf(lead({ source: 'apify_maps', social_url: 'https://instagram.com/p/abc123/' })), { name: 'Instagram', handle: '' });
  assert.deepEqual(siteOf(lead({ social_url: 'https://www.facebook.com/nia.fictional' })), { name: 'Facebook', handle: '' });
  assert.deepEqual(siteOf(lead()), { name: 'Facebook', handle: '' }); // found in a Facebook post, no profile known
  assert.deepEqual(siteOf(lead({ source: 'reddit', social_url: 'https://notinstagram.com/x' })), { name: null, handle: '' });
});
test('the assistant\'s newest draft for this lead starts the message, and no other draft does', () => {
  const bot = (draft: string | null, draftFor: string | null, id: number): Item => ({ id, kind: 'bot', text: 'Here you go.', draft, draftFor });
  const items = [bot('Old words', 'l', 1), bot('For someone else', 'm', 2), bot('New words', 'l', 3), bot('For nobody', null, 4), { id: 5, kind: 'me', text: 'Thanks' } as Item];
  assert.equal(aiDraft(items, 'l'), 'New words'); assert.equal(aiDraft(items, 'x'), null); assert.equal(aiDraft([], 'l'), null);
});
test('a gap the assistant left is found, so the message waits for it', () => {
  assert.equal(gapIn('Our rate is [your rate] a day.'), '[your rate]'); assert.equal(gapIn('Hello Nia, are you still looking?'), ''); assert.equal(gapIn('[]'), '');
});
