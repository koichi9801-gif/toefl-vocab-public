# TOEFL Vocabulary PWA

[日本語](README.md) | English

A **personal** vocabulary PWA I built for TOEFL iBT prep. It runs spaced-repetition quizzes, generates meanings and example sentences with Claude when I add a word, and can read words aloud.

> It is a single-user app and sign-ups are closed (there is no demo account). This repository is public so the code and design can be reviewed.

## Screenshots

All screens use sample data.

| Today | Quiz | After answering |
|---|---|---|
| <img src="docs/screenshots/today-mobile.png" width="240" alt="Today screen"> | <img src="docs/screenshots/quiz-mobile.png" width="240" alt="Multiple-choice quiz"> | <img src="docs/screenshots/answer-mobile.png" width="240" alt="Result sheet"> |

| Word list | Add words |
|---|---|
| <img src="docs/screenshots/list.png" width="240" alt="Word list"> | <img src="docs/screenshots/register.png" width="240" alt="Add words"> |

On desktop, the quiz, word entry and word list share one screen (the spelling suggestion "もしかして" and the sentence saved by quick add are visible too).

<img src="docs/screenshots/desktop.png" alt="Desktop screen">

## Demo video

Recorded with sample data (no audio). Blue circles show where I tapped.

| Phone (about 28 s) | Desktop, keyboard only (about 20 s) |
|---|---|
| <img src="docs/demo/demo-mobile.gif" width="300" alt="Phone demo"> | <img src="docs/demo/demo-desktop.gif" width="560" alt="Desktop demo"> |
| Answer quiz questions (right and wrong) → add three words → Claude fills in meanings and examples and flags the misspelling recieve with "Did you mean: receive?" → word list | Pick with number keys, Enter for next → adding words shows generation in progress, then the spelling suggestion |

Full-quality MP4: [phone](docs/demo/demo-mobile.mp4) · [desktop](docs/demo/demo-desktop.mp4)

## Features

- **Spaced-repetition quiz**: reviews at 1, 3, 7, 14 and 30 days. Multiple choice or self-grading; missed words come back at the end of the session
- **Auto-generation**: adding a word makes Claude (`claude-haiku-5-5`) produce part of speech, meaning, an example and its translation in one call, and suggests a correction for misspellings ("Did you mean…?")
- **Pronunciation**: dictionary recording (Merriam-Webster → Free Dictionary) → Google synthesized voice → on-device speech, falling back in that order
- **Quick add**: add a selected word from an Apple Shortcut in one tap (the sentence it appeared in is saved too)
- **Practice again**: re-test today's words or weak words as often as you like
- **CSV import / export**
- **Separate phone and desktop UIs**: bottom tabs and a full-screen quiz on phones; two columns and keyboard control on desktop
- **PWA**: add to Home Screen, works offline, updates only when the user taps
- **Sign-in**: email magic link and passkeys

See [SPEC.md](SPEC.md) (in Japanese) for the full specification.

## Tech stack

| Role | Choice |
|---|---|
| Frontend | Vite + React + TypeScript, vite-plugin-pwa |
| DB, auth, files | Supabase (Postgres, Auth, Storage) |
| API | Vercel serverless functions (`/api/enrich`, `/api/audio`, `/api/quick-add`) |
| Meaning / example generation | Anthropic API (`claude-haiku-5-5`, structured output) |
| Pronunciation | Merriam-Webster API, Free Dictionary API, Google Cloud Text-to-Speech |
| Tests | Vitest |

```mermaid
flowchart LR
  subgraph Client["Device"]
    PWA["PWA (React)"]
    SC["Apple Shortcut"]
  end
  subgraph Vercel["Vercel serverless functions"]
    E["/api/enrich"]
    A["/api/audio"]
    Q["/api/quick-add"]
  end
  subgraph Supabase
    AUTH["Auth"]
    DB[("words (RLS)")]
    ST[("Storage: audio")]
    RPC["quick_add_* functions"]
  end
  PWA -- "sign-in / read & write (RLS)" --> AUTH
  PWA --> DB
  PWA -- "with session" --> E
  PWA -- "with session" --> A
  SC -- "personal token" --> Q
  E -- "verify session" --> AUTH
  A -- "verify session" --> AUTH
  E --> Claude["Anthropic API"]
  A --> Dict["Dictionary APIs"]
  A --> TTS["Google TTS"]
  A -- "store synthesized audio" --> ST
  Q --> RPC
  Q --> Claude
  RPC --> DB
```

## Design notes

### API keys live only on the server
The Anthropic, Google and Merriam-Webster keys are set only as Vercel environment variables, never with a `VITE_` prefix (that would put them in the browser bundle). The browser only calls my own serverless functions, and each function verifies the Supabase session before calling a paid external API, so someone who is not signed in cannot run up the bill.

### Row Level Security
The `words` table has RLS enabled and every read, insert, update and delete is limited to `user_id = auth.uid()`. Even though the anon key ships to the browser, it cannot reach anyone else's data. Storage writes are likewise limited to the user's own `<user_id>/` folder.

### Audio caching
Synthesized audio is saved to Supabase Storage under a SHA-256 of the voice, speed and text, so the same sentence is never synthesized twice (less cost and latency). Resolved audio URLs are also remembered in the device's localStorage. If a dictionary recording can't be played on a device, the app falls back to synthesized audio and then to on-device speech.

### A registration-only token
The token used in the Shortcut can do exactly one thing: add a word.

- Only its SHA-256 hash is stored, and the token is shown once when issued. Reissuing invalidates the old one, and it can be revoked from Settings
- The tables have RLS enabled with no policies, so the API cannot read or write them directly. The only entry points are `SECURITY DEFINER` `quick_add_*` functions, and there is no way to read or delete
- Rate limit of 30 requests per minute, and the owner is checked before the paid generation call

## Built with Claude Code

I built this app in conversation with [Claude Code](https://claude.com/claude-code). I wrote the spec first ([SPEC.md](SPEC.md)) and then worked through implementation, tests, refactoring and design reviews with Claude Code.

## Running it

```sh
npm install
cp .env.example .env.local   # fill in the values
# run supabase/schema.sql in the Supabase SQL Editor
npm run dev                  # the dev server also handles /api/*
npm test
```

## License

All rights reserved.
