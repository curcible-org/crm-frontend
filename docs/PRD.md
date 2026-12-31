# Pages: product requirements

Version 1.0, 22 December 2026. Part of the Studio CRM. The main PRD is `docs/PRD.md` in `crm-backend`, and what the server
takes and answers is in `docs/CONTRACT.md` there.

*Built*: in the code, with tests. *Gap*: agreed, but missing.

## 1. What it is for

The pages let a studio see what needs doing next and do it, on a computer or a phone. They show what the server says and
save every change there. The server decides every rule; the copy of the rules in `src/core` only gives an answer at once.

## 2. Pages

| Page | A person can | Status |
|---|---|---|
| Today | See who to answer first and why, late work and new good leads | Built |
| Leads | Look through enquiries and found posts | Built. Gap: the filters are cut off on phones |
| Lead Finder | Search, watch the steps, save a search, decide about each lead | Built. Hidden live while the server has searches off |
| Found lead | Read the person's words, open the original, add contact details, approve one email or copy a message for Facebook, with a link to the enquiry form, take, put off or dismiss | Built. Gap: place, guests and budget from the post aren't filled into the new enquiry |
| Record | Do everything for one enquiry: reply, remind, quote, book, record a payment | Built |
| Customers | Find a person, see everything about them, join two records | Built |
| Pipeline, Inbox, Follow-ups | Work through open enquiries by stage, conversation or date | Built |
| Calendar, Bookings | See shoots, close days, see what is owed | Built |
| Reports | See counts and amounts, each linked to its records | Built |
| Price list, Import, Settings | Set up and look after the studio | Built |
| Behind the scenes (in Settings) | All businesses and costs, connections, activity log, staff alerts, lead finder key. Only for who runs the service | Built |
| Sign-in, sign-up, reset, invitation | Get in | Built |
| Assistant | Ask, and get a draft or a proposed search | Built. Hidden live while the server has it off |

## 3. Rules for every page

1. **Nothing static.** Everything about a studio comes from the server. No sample data in the built pages, and no control that
   does nothing. A test checks the built pages for invented names.
2. **Never say something was sent when it may not be.** Copying is not sending: a person says that they sent it. Only an
   approved email that the mail server took is shown as sent, and an unclear outcome is shown as unclear.
3. **Never lose typed words** when saving fails or somebody else changed the record.
4. **Say where an amount comes from.** CAD and USD are never added.
5. **Do not contact** hides every way to write to that person.
6. **One clear main action**, with real loading, empty, error and saved states.
7. **Plain words**: short sentences, no jargon.
8. **Keyboard, screen reader and phone** work as well as mouse and desktop. Target: WCAG 2.2 AA.
9. **No key and no address of another service** in the pages. They only call `/api`.

The look is oxblood and ink blue, chosen by the owner on 30 December 2026: see [DESIGN.md](DESIGN.md). The live CRM still has the dark-menu look of 17 December.

## 4. What is left

| ID | Work | Needs |
|---|---|---|
| FE-1 | Show leads while a search runs, without moving what somebody is reading | Nothing, the agent sends them |
| FE-2 | Say clearly when lead finding has stopped, and since when. Today must not look as if there were simply no leads | Backend, LF-10 |
| FE-3 | Old posts don't stand under "Best first", and "Pays" isn't the heading of an estimate | Nothing, the agent sends it |
| FE-4 | Fill the new enquiry with the place, date and budget from the post, marked as from the post | Nothing, the agent sends it |
| FE-5 | Fix the lead filters on phones | Nothing |
| FE-6 | A guided start for a new studio | Main PRD, AC-4 |
| FE-7 | Partners from Google Maps, apart from leads | Main PRD, D2 |

**Not checked yet:** real phones and tablets, Safari, Firefox, a real screen reader, and measured contrast.

## 5. Done

`npm run check` passes, the change was tried against the real backend and not only the practice server, and it was looked at
at 390 and 1440 pixels wide.
