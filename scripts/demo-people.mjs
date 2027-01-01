/**
 * The eight demo people. Plain JS so the seed script and the app's local sign-in picker can share it.
 * Local emulators only: these accounts never exist anywhere else.
 *
 * @typedef {{ uid: string, name: string, email: string, password: string, timeZone: string, username: string, phone?: string }} DemoPerson
 */

/** The first one is the main user: accepted friends with four people, and has one pending request. */
/** @type {DemoPerson[]} */
export const demoPeople = [
  {
    uid: 'demo-maya',
    username: 'maya',
    name: 'Maya Okafor',
    email: 'maya@demo.test',
    password: 'demo-password',
    timeZone: 'America/New_York',
  },
  {
    uid: 'demo-marcus',
    username: 'marcus',
    phone: '+12025550111',
    name: 'Marcus Reyes',
    email: 'marcus@demo.test',
    password: 'demo-password',
    timeZone: 'America/Chicago',
  },
  {
    uid: 'demo-wanjiru',
    username: 'wanjiru',
    phone: '+254712345678',
    name: 'Wanjiru Kamau',
    email: 'wanjiru@demo.test',
    password: 'demo-password',
    timeZone: 'Africa/Nairobi',
  },
  {
    uid: 'demo-priya',
    username: 'priya',
    phone: '+919876543210',
    name: 'Priya Nair',
    email: 'priya@demo.test',
    password: 'demo-password',
    timeZone: 'Asia/Kolkata',
  },
  {
    uid: 'demo-tom',
    username: 'tom',
    phone: '+447400123456',
    name: 'Tom Lindqvist',
    email: 'tom@demo.test',
    password: 'demo-password',
    timeZone: 'Europe/London',
  },
  {
    uid: 'demo-lena',
    username: 'lena',
    phone: '+12025550114',
    name: 'Lena Park',
    email: 'lena@demo.test',
    password: 'demo-password',
    timeZone: 'America/Los_Angeles',
  },
  // Nobody's friend yet, so there is someone to find by username and in contacts.
  {
    uid: 'demo-sam',
    username: 'sam.rivera',
    phone: '+12025550116',
    name: 'Sam Rivera',
    email: 'sam@demo.test',
    password: 'demo-password',
    timeZone: 'America/New_York',
  },
  {
    uid: 'demo-nia',
    username: 'nia',
    phone: '+12025550117',
    name: 'Nia Boateng',
    email: 'nia@demo.test',
    password: 'demo-password',
    timeZone: 'Europe/London',
  },
];
