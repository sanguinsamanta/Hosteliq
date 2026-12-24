// Fills the local emulators with made-up data. It is pinned to the emulators and
// a demo- project, so it cannot touch real data.
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8081";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";

const { initializeApp } = await import("firebase-admin/app");
const { getAuth } = await import("firebase-admin/auth");
const { getFirestore, Timestamp } = await import("firebase-admin/firestore");
const { DEFAULT_SETTINGS } = await import("../src/allocation.js");

initializeApp({ projectId: "demo-hosteliq" });
const auth = getAuth();
const db = getFirestore();

const BOYS = ["Aarav Nair", "Kabir Singh", "Rohan Das", "Imran Sheikh", "Vivek Rao", "Joel Mathew", "Arjun Patil", "Tenzin Dorje"];
const GIRLS = ["Ananya Iyer", "Meera Joshi", "Sara Khan", "Diya Sen", "Priya Reddy", "Nisha Gurung", "Kavya Menon", "Ritu Verma"];

const people = [
  { uid: "admin", name: "Hostel Office", email: "office@college.test", admin: true },
  ...[...BOYS, ...GIRLS].map((name, i) => ({
    uid: `student${i + 1}`,
    name,
    email: `${name.toLowerCase().replace(" ", ".")}@college.test`,
    hostelType: i < BOYS.length ? "boys" : "girls",
  })),
  { uid: "newstudent", name: "New Student", email: "new.student@college.test" },
];

await auth.importUsers(
  people.map((p) => ({
    uid: p.uid,
    email: p.email,
    emailVerified: true,
    displayName: p.name,
    customClaims: p.admin ? { admin: true } : undefined,
    providerData: [{ uid: p.uid, email: p.email, displayName: p.name, providerId: "google.com" }],
  })),
);

const batch = db.batch();
batch.set(db.doc("settings/allocation"), { ...DEFAULT_SETTINGS, applicationsOpen: true });
for (const [id, name, type] of [["nilgiri", "Nilgiri", "boys"], ["kaveri", "Kaveri", "girls"]]) {
  batch.set(db.doc(`hostels/${id}`), { name, type });
  for (const [number, roomType] of [["101", "single"], ["102", "double"], ["103", "triple"]]) {
    batch.set(db.doc(`rooms/${id}_${number}`), { hostelId: id, number, type: roomType });
  }
}
const orders = [["single", "double", "triple"], ["double", "triple", "single"], ["triple", "double", "single"]];
people.filter((p) => p.hostelType).forEach((p, i) => {
  const at = Timestamp.fromMillis(Date.now() - (30 - i) * 3_600_000);
  batch.set(db.doc(`applications/${p.uid}`), {
    uid: p.uid, name: p.name, email: p.email, rollNumber: `24CS${String(i + 1).padStart(3, "0")}`,
    hostelType: p.hostelType, year: (i % 4) + 1, distanceKm: 40 + ((i * 137) % 900),
    medical: i % 7 === 3, incomeBand: ["low", "mid", "high"][i % 3], pastUsage: i % 4 === 2,
    roomPreferences: orders[i % 3], status: "submitted", review: null, reviewNote: "",
    createdAt: at, updatedAt: at,
  });
});
await batch.commit();
console.log("Seeded. Sign in as office@college.test (admin) or new.student@college.test (student).");
