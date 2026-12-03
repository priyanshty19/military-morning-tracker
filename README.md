# Reveille

A hosted personal training log. Open the mobile account with its configured test OTP, then create a routine or paste a plan under Routines. The importer previews each day, warm-ups, and set and rep targets before saving. Use Share plan to send the workout as text. The same text can be pasted back into the importer. Record reps and optional weight in kilograms for each set. Records show the most reps and the heaviest actual set, with the paired weight or rep count.

The app runs on Vercel and uses a private Vercel Blob store. Mobile sign-in uses a fixed test code and a dedicated account configured through the sensitive production environment variable MOCK_MOBILE_LOGIN. SMS delivery is disabled. Existing accounts can sign in with their original keys. The server issues a secure HTTP-only session cookie and checks a version tag on every update. Account keys and workout data stay out of Git. Earlier Clerk workout summaries are separate from these set-level logs.

On iPhone, open the production address in Safari, use Share → Add to Home Screen, and enable Open as Web App if offered.
