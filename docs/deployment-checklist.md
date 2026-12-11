# OPM Tracking deployment checklist

## Firestore Security Rules

The app uses the named Firestore database `ai-studio-906c5f4c-dd6a-43a1-863f-c42886f9c5df` in Firebase project `gen-lang-client-0617147937`. The repository now maps that database to `firestore.rules` through `firebase.json`.

After reviewing the rules diff, deploy the rules separately from Vercel:

```bash
npx firebase-tools@latest login
npx firebase-tools@latest use gen-lang-client-0617147937
npx firebase-tools@latest deploy --only firestore:ai-studio-906c5f4c-dd6a-43a1-863f-c42886f9c5df:rules
```

Use Firebase CLI 15.38.0 or newer for the database-scoped rules target syntax. This operation changes Firestore Security Rules; it does not delete or migrate project documents.

## Vercel AI environment

The authenticated AI routes read `GEMINI_API_KEY` only on the server. Configure this variable in the Vercel project for both Preview and Production environments before testing AI risk prediction or AI reports. Never add the key to client-side `VITE_*` variables or commit it to this repository.

## Release checks

1. Confirm Preview build and GitHub Actions CI are green.
2. Verify unauthenticated requests cannot read project data or invoke AI routes.
3. Verify two different Google accounts cannot read or update each other's project documents.
4. Verify P0–P3 create/update works after Firestore Rules deployment.
5. Verify task counts above 150 load completely and saves above 100 are not truncated.
6. Verify CSV, Excel, and Google Sheets exports include Priority.
7. Confirm AI requests work only after the Vercel server-side key is configured.
