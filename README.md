# Reveille Health Test

This isolated hosted demo pairs Reveille's workout UI with Health Chat, Nutrition and Body. It uses a mock phone sign-in and synthetic test data. Keep personal health records in the future signed-in release.

Vercel Production here means the test project's own stable URL. Set HEALTH_TEST_ENABLED=true, MOCK_MOBILE_LOGIN (a JSON object with phone, otp and an independent 32-byte base64url key), and connect a dedicated private Blob store. To enable test photo and voice analysis, set a capped test GROQ_API_KEY on this project only. Keep all three project settings out of Git. Manual logging and the text fallback remain available without Groq.

Drafts show proposed entries for review. Save is the only action that writes confirmed meals and body records. Use shared draft controls or the manual entry forms; use sample photos and voice descriptions. ## Branch and deployment

The `health-test` branch deploys to the dedicated `reveille-health-test` Vercel project. The live workout project tracks `main` and uses a different Blob store. The Health branch skips builds in environments without `HEALTH_TEST_ENABLED=true`.

Bring shared workout fixes into this branch from `main` as needed. The two projects keep their own environment variables, sessions, and data.
