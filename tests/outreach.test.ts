// The first message to somebody who was found, and what is read from their post.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { FoundLead } from '../src/app/found.ts';
import { chatOf, draftTo, foundIn, gapIn, postOf, profileOf, stageOf, subjectTo } from '../src/app/reallead.ts';

const lead = (x: Partial<FoundLead> = {}) => ({ id: 'l', name: 'Looking for a wedding photographer', asked_in: 'post', has_post: true, matched_service: 'wedding', intent: 'asked', location: null, score: 8, reason: null, phone: null, email: null, website: null, social_url: null, ...x }) as FoundLead;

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
test('a post, a profile and a chat open through the server, so the page never holds their address', () => {
  assert.equal(postOf(lead()), '/api/leads/l/open/post'); assert.equal(profileOf(lead()), null); assert.equal(chatOf(lead()), null);
  assert.equal(profileOf(lead({ has_profile: true })), '/api/leads/l/open/profile'); assert.equal(chatOf(lead({ has_chat: true })), '/api/leads/l/open/chat');
});
test('a gap the assistant left is found, so the message waits for it', () => {
  assert.equal(gapIn('Our rate is [your rate] a day.'), '[your rate]'); assert.equal(gapIn('Hello Nia, are you still looking?'), ''); assert.equal(gapIn('[]'), '');
});
