# Reveille

A hosted personal training log. Create a log, store its generated sign-in key in your password manager, and enter the exercises in each routine, one per line. Record reps and optional weight in kilograms for each set. Records show the most reps and the heaviest actual set, with the paired weight or rep count.

The app runs on Vercel and uses a private Vercel Blob store. The server issues a secure HTTP-only session cookie and checks a version tag on every update. Account keys and workout data stay out of Git. Earlier Clerk workout summaries are separate from these set-level logs.

On iPhone, open the production address in Safari, use Share → Add to Home Screen, and enable Open as Web App if offered.
