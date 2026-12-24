# HostelIQ

Hostel room allocation for one college. Students apply with their Google account, the hostel office
checks each claim, and rooms go out by a published score. Every student can see the points behind
their result.

## How a room is decided

Each application is scored out of 100. The office can change the points in **Rules**. These are the
starting values:

| Criterion | Points | How they are earned |
|---|---|---|
| Distance from home | 30 | In proportion, up to the full amount at 500 km |
| Year of study | 20 | 1st year 100%, 2nd 80%, 3rd 60%, 4th 40% |
| Medical need | 20 | All or nothing |
| Family income | 20 | Low 100%, middle 50%, high 0% |
| No hostel room before | 10 | All or nothing |

1. The office confirms each claim. **An unconfirmed claim earns no points.**
2. Boys and girls are ranked separately and placed only in their own hostels.
3. Highest score chooses first. Each student gets the first room type on their own list (single,
   double or triple sharing) that still has a bed.
4. Ties go to more medical points, then more distance points, then whoever applied first.
5. Everyone else joins a waiting list in rank order.

Running allocation again keeps students where they are and fills free beds from the waiting list,
unless the office chooses to redraw every room.

AI never affects a score or a room. Gemini only rewords the result when a student asks, and it is
sent points and rank, not names, emails, roll numbers or rooms.

## Run it on your computer

You need Node.js 24 and Java 21 or newer. No Firebase account is needed.

```sh
npm run setup
npm run emulators      # leave this running
npm run seed           # in a second terminal, adds made-up students and rooms
npm run dev            # then open http://localhost:3000
```

Choose **Sign in with Google** and pick `office@college.test` for the hostel office, or
`new.student@college.test` for a student. The emulators start empty each time, so seed again after a
restart. To try the AI explanation, put `GEMINI_API_KEY=your-key` in `functions/.secret.local`.

## Tests

```sh
npm test                 # scoring, allocation and screens
npm run test:emulator    # database rules, and a whole season from applying to moving in
```

Both run on every pull request.

## Put it online

1. In the [Firebase console](https://console.firebase.google.com), open your project and switch it to
   the Blaze plan, which Cloud Functions need. Set a budget alert.
2. Create a Firestore database. `asia-south1` (Mumbai) matches the functions. To use another region,
   change it in `functions/index.js` and `VITE_FUNCTIONS_REGION`.
3. Under Authentication, turn on **Google only**.
4. Add a web app, copy `frontend/.env.example` to `frontend/.env.production`, and fill it in.
5. Check that `.firebaserc` names your project.
6. Sign in to the Firebase CLI, store a **new** Gemini key, and deploy:

   ```sh
   npx firebase login
   npx firebase functions:secrets:set GEMINI_API_KEY
   npm run deploy
   ```

7. Sign in to the site once, then make yourself an admin. This needs
   `gcloud auth application-default login` first.

   ```sh
   GOOGLE_CLOUD_PROJECT=your-project-id npm --prefix functions run grant-admin -- you@college.edu
   ```

8. Sign out and in again. In **Rules**, set the college email domain and open applications.

## Where things are

| Path | What it is |
|---|---|
| `functions/src/allocation.js` | Scoring and room allocation |
| `functions/index.js` | Preview, publish, withdraw and explain |
| `firestore.rules` | Who can read and write what |
| `frontend/src/student`, `frontend/src/admin` | The two sides of the app |
| `frontend/src/lib/api.js` | The only frontend file that talks to Firebase |

## Not built yet

Document uploads, email notifications, appeals, starting a new academic year, and App Check.

## Team

FyleHandlers: Rick Samanta, Samya Tiwari and Devang Bhawan.
