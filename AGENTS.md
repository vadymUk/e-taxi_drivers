## Звіт після кожного завдання

Після кожного завдання — коротко, ясно, українською: що зроблено (головне), і, якщо потрібно, що власник проєкту має зробити зі свого боку. Після кожного виконання етапу провести перевірку, тести зробленого чи воно працює те що було зроблено в етапі.

## Project plan

This is **e-taxi_drivers**, the driver app of the e-taxi pair. The plan, the agreed decisions and the stage status live in `docs/plan.md`. Read it at the start of every session and before starting a stage. After finishing a stage, update its status there (and record any newly agreed decision in its "Зміни" section). Don't add new ideas to the plan without the user's confirmation: propose them as yes/no questions first.

The passenger app (e-taxi_persons) is `../e-taxi_persons`. Both apps share one Supabase database. Migrations, Edge Functions and dev SQL scripts live only in `../e-taxi_persons/supabase/`. Never break what the passenger app relies on. After a migration, update `src/types/database.ts` in both projects. Copy shared UI and helpers from `../e-taxi_persons` so both apps look the same.

Use the available skills (the `expo:*` skills first for Expo work) and MCP servers (Context7 for library docs, Supabase when connected) whenever they help.

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
