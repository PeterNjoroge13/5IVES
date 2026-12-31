/**
 * The six demo people. Plain JS so the seed script and the app's local sign-in picker can share it.
 * Local emulators only: these accounts never exist anywhere else.
 *
 * @typedef {{ uid: string, name: string, email: string, password: string, timeZone: string }} DemoPerson
 */

/** The first one is the main user: accepted friends with four people, and has one pending request. */
/** @type {DemoPerson[]} */
export const demoPeople = [
  {
    uid: 'demo-maya',
    name: 'Maya Okafor',
    email: 'maya@demo.test',
    password: 'demo-password',
    timeZone: 'America/New_York',
  },
  {
    uid: 'demo-marcus',
    name: 'Marcus Reyes',
    email: 'marcus@demo.test',
    password: 'demo-password',
    timeZone: 'America/Chicago',
  },
  {
    uid: 'demo-wanjiru',
    name: 'Wanjiru Kamau',
    email: 'wanjiru@demo.test',
    password: 'demo-password',
    timeZone: 'Africa/Nairobi',
  },
  {
    uid: 'demo-priya',
    name: 'Priya Nair',
    email: 'priya@demo.test',
    password: 'demo-password',
    timeZone: 'Asia/Kolkata',
  },
  {
    uid: 'demo-tom',
    name: 'Tom Lindqvist',
    email: 'tom@demo.test',
    password: 'demo-password',
    timeZone: 'Europe/London',
  },
  {
    uid: 'demo-lena',
    name: 'Lena Park',
    email: 'lena@demo.test',
    password: 'demo-password',
    timeZone: 'America/Los_Angeles',
  },
];
