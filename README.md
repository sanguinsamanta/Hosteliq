HOSTELIQ – AI POWERED FAIR HOSTEL ALLOCATION

1. PROBLEM ADDRESSED

Hostel allocation in colleges is manual, biased and non‑transparent.
Students never know why a room was given or denied. Administrators
struggle with: - Large number of applications
- Multiple priority criteria
- No explainability
- Spreadsheet based work

HostelIQ automates this using a weighted algorithm + Google Gemini AI
explanations.

2. SOLUTION SUMMARY

-   Students submit application through web portal
-   Admin runs allocation from dashboard
-   System calculates Hostel Priority Score (HPS)
-   Rooms assigned automatically
-   Gemini AI generates reason for each decision

3. FEATURES

Student Side - Application form
- Distance / year / medical / SES inputs
- Real time submission to Firebase

Admin Side - View all applications
- Run allocation
- See score, status, room
- AI explanation

4. ALLOCATION ALGORITHM

HPS = (distance weight × distance score) + (year weight × year score) +
(medical weight × medical score) + (socio‑economic weight × score) +
(past usage weight × score)

-   Students ranked by HPS
-   Top N = Allocated
-   Others = Waitlisted

5. GOOGLE TECHNOLOGIES USED

-   Firebase Firestore
-   Firebase Auth
-   Firebase Emulator Suite
-   Google Gemini AI

6. PROJECT ARCHITECTURE

React Frontend → Firebase Emulator → Allocation Module → Gemini
Explanation → Admin UI

7. PREREQUISITES

You must have:

-   Node.js (v18+)
-   Git
-   Firebase CLI
-   Java JDK 21+ (for emulators)
-   Google Gemini API key (optional for explanation)

8. HOW TO RUN THE PROJECT

STEP 1 – Clone Repository git clone <your‑repo‑link> cd hosteliq

STEP 2 – Install Frontend cd frontend npm install

STEP 3 – Start Firebase Emulator firebase emulators:start

STEP 4 – Start React App npm start

Open: http://localhost:3000

9. WHAT THE REVIEWER SHOULD DO

1.  Open student page

2.  Submit sample form

3.  Open admin dashboard

4.  Click “Run Allocation”

5.  View scores and rooms

6.  Read Gemini explanation

7.  FUTURE DEVELOPMENT

-   GCP production deployment
-   Multi hostel support
-   Email notification
-   ML based weights
-   Grievance system

Prototype Limitation Notice

Current MVP Behaviour
The allocation engine and Gemini integration are fully implemented in the codebase.
In this submission the project is running on the Firebase Emulator Suite for offline demonstration.
The configuration document required for dynamic weight loading is not being fetched in this build due to emulator data isolation.
As a result, the demo uses a fallback allocation mode while the same logic works correctly when connected to production Firestore or when the config is injected directly.
This does not affect the core architecture, algorithm design, or Gemini AI integration, all of which are implemented and verifiable in the repository.

TEAM: FyleHandlers
Submitted by: Rick Samanta samantarick70@gmail.com
Samya Tiwari samyatiwari54321@gmail.com
Devang Bhawan devangbhawan007@gmail.com
