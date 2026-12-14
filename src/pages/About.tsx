// What a reviewer can trust on these screens, and what is only acted out.
import { Head } from '../app/parts.tsx';

const REAL: [string, string][] = [
  ['Order of work', 'Who comes first on Today follows the agreed rules, on invented records.'], ['Places on a day', 'A booking is checked against the bookings that exist when you press save, on every day it takes. A full day is refused.'], ['Changing and cancelling a booking', 'A change is checked like a new booking. A cancelled one gives its days back.'],
  ['Do not contact', 'A blocked address or number cannot be written to, called, quoted or reminded about, on any event that uses it.'], ['One save for one press', 'A double click or a second try never records the same thing twice.'],
  ['Search, filters, sorting and reports', 'They count and sort the records you see, up to 500 of them.'],
];
const ACTED: [string, string][] = [
  ['Emails, texts and calls', 'Copy puts words on your clipboard. Nothing is sent and no number is dialled.'], ['New messages and replies', 'None arrive yet, because no inbox is connected.'], ['Lead Finder', 'It waits a moment and shows invented posts. Nothing is looked up and nothing is paid.'],
  ['Saving', 'Everything is kept in this page only. Reloading starts again.'], ['Failures', 'Failed saves, failed searches and a list that cannot be read are switched on by hand.'],
];
const MISSING: [string, string][] = [
  ['Sign-in and permissions', 'Anyone who opens this file sees everything. Giving work to a person does not limit what others can do.'], ['The studio’s own calendar', 'Days kept on paper or in another calendar are not checked.'], ['Payments, contracts and galleries', 'Amounts and deposits are typed in by a person. Nothing is verified.'],
  ['The real website, database and workflows', 'None of them is connected to this file.'],
];
const List = ({ rows }: { rows: [string, string][] }) => <dl>{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;
export const About = () => <div className="page about"><Head title="What is real here" sub="This is a design prototype with invented people. It runs inside this one page and cannot reach the internet." />
  <section><h2>Works, on invented records</h2><List rows={REAL} /></section><section><h2>Acted out</h2><List rows={ACTED} /></section><section><h2>Not built</h2><List rows={MISSING} /></section></div>;
