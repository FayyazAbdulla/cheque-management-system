// Approve someone who has already signed in once.
// Usage: npx tsx scripts/add-member.ts his.address@gmail.com "Name"
// Needs GOOGLE_APPLICATION_CREDENTIALS pointing to a key kept outside this repository.
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const [email, name] = process.argv.slice(2);
if (!email || !name) {
  console.error('Usage: npx tsx scripts/add-member.ts <email> "<name>"');
  process.exit(1);
}
initializeApp({ credential: applicationDefault() });
const user = await getAuth().getUserByEmail(email);
await getFirestore().doc(`members/${user.uid}`).set({ name });
console.log(`${name} can now open the diary.`);
