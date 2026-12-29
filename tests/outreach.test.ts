// The first message to somebody who was found, and what is read from their post.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { FoundLead } from '../src/app/found.ts';
import { chatOf, draftTo, foundIn, gapIn, siteOf, stageOf, subjectTo } from '../src/app/reallead.ts';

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
test('a profile with a name gives the address of the chat, and nothing else does', () => {
  const chat = (social_url: string | null) => chatOf(lead({ social_url }));
  assert.equal(chat('https://www.instagram.com/nia.shoots/'), 'https://ig.me/m/nia.shoots'); assert.equal(chat('https://www.instagram.com/p/Cabc/'), null);
  assert.equal(chat('https://www.facebook.com/nia.cole?ref=x'), 'https://m.me/nia.cole'); assert.equal(chat('https://m.facebook.com/nia.cole/'), 'https://m.me/nia.cole');
  for (const no of ['https://www.facebook.com/groups/1/posts/2', 'https://www.facebook.com/profile.php?id=7', 'https://www.facebook.com/groups', 'https://notfacebook.com/nia', 'http://www.facebook.com/nia', null]) assert.equal(chat(no), null);
});
test('a gap the assistant left is found, so the message waits for it', () => {
  assert.equal(gapIn('Our rate is [your rate] a day.'), '[your rate]'); assert.equal(gapIn('Hello Nia, are you still looking?'), ''); assert.equal(gapIn('[]'), '');
});
