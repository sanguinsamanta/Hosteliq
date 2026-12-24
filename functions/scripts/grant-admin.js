// Makes someone a hostel office admin, or removes them.
//   npm run grant-admin -- person@college.edu
//   npm run grant-admin -- person@college.edu --remove
// They must have signed in to HostelIQ once first, and must sign in again after.
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const [email, flag] = process.argv.slice(2);
if (!email || !process.env.GOOGLE_CLOUD_PROJECT) {
  console.error("Usage: GOOGLE_CLOUD_PROJECT=<project-id> npm run grant-admin -- <email> [--remove]");
  process.exit(1);
}
initializeApp({ credential: applicationDefault(), projectId: process.env.GOOGLE_CLOUD_PROJECT });
const user = await getAuth().getUserByEmail(email);
const { admin: _old, ...claims } = user.customClaims ?? {};
await getAuth().setCustomUserClaims(user.uid, flag === "--remove" ? claims : { ...claims, admin: true });
console.log(`${email} ${flag === "--remove" ? "is no longer" : "is now"} an admin. They need to sign out and in again.`);
