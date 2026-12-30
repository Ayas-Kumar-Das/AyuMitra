# AyuMitra

**A free health companion for people in India that listens in your own language.**

Ask about a fever, understand a lab report, look up a medicine, or just talk about a bad day. AyuMitra understands **11 languages**: English, Hindi, Odia, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam and Punjabi.

### [Try it now: ayumitra-care.vercel.app](https://ayumitra-care.vercel.app)

No account needed for your first 10 messages with each assistant.

![AyuMitra's front page, with the greeting Namaste Mitra](docs/images/ayutann-home.webp)

> [!IMPORTANT]
> AyuMitra is a student project. It explains and guides, but it is not a doctor. It does not diagnose, prescribe or give doses.
> **In an emergency in India, call 112. For an ambulance, call 108. For mental health support, call Tele-MANAS on 14416, day or night.**

## Two companions

### AyuTann, for your body

Tell it what is wrong in everyday words. It asks a few short questions, says how soon to get care, and shows where its information comes from.

![A chat where someone writes "Mujhe kal se bukhar hai" and AyuTann replies in Hinglish with questions to tap](docs/images/ayutann-chat.webp)

### AyuMann, for your mind

Someone to talk to about exams, work, family or a heavy day. It listens without judging, and can guide a simple calming exercise if you want one.

![A chat where someone worried about an exam gets a warm reply from AyuMann in Hinglish](docs/images/ayumann-chat.webp)

*Both chats are real replies from the live site to made-up messages.*

## Speaks your language

Type the way you normally do. All of these say "I have a fever", and AyuMitra answers in the same language and the same letters.

| Language | In its own script | In English letters |
| --- | --- | --- |
| English | I have a fever | – |
| Hindi | मुझे बुखार है | mujhe bukhar hai |
| Odia | ମୋତେ ଜ୍ୱର ହୋଇଛି | mote jwara heichi |
| Bengali | আমার জ্বর হয়েছে | amar jor hoyeche |
| Tamil | எனக்கு காய்ச்சல் இருக்கிறது | enakku kaichal irukku |
| Telugu | నాకు జ్వరం వచ్చింది | naaku jwaram vachindi |
| Marathi | मला ताप आला आहे | mala taap aala aahe |
| Gujarati | મને તાવ આવ્યો છે | mane taav aavyo chhe |
| Kannada | ನನಗೆ ಜ್ವರ ಬಂದಿದೆ | nanage jwara bandide |
| Malayalam | എനിക്ക് പനിയുണ്ട് | enikku pani undu |
| Punjabi | ਮੈਨੂੰ ਬੁਖਾਰ ਹੈ | mainu bukhar hai |

Mixing languages is fine too, as in Hinglish.

## What you can do

| | |
| --- | --- |
| **Talk your way** | Write in any of 11 languages, in its own script or in English letters, and switch in the middle. The reply follows you. |
| **Use your voice** | With a free account, speak and hear the answer in your language. |
| **Understand a report** | Upload a lab report as a PDF or photo and see each value explained in plain words. |
| **Look up a medicine** | Search a brand such as Dolo and see what it is for, how it is usually taken and what to watch for. |
| **Keep your chats** | With a free account, your chats and health profile are there when you come back. |
| **Be remembered** | AyuTann and AyuMann keep small notes, like "had a fever", so they can ask how you are. You can switch this off. |

## Your privacy

- **Temporary Chat** is not saved to your history and leaves no notes.
- You can delete a chat, a note or your whole account yourself.
- AyuTann never sees what you told AyuMann. At most it gets a small hint, such as "sleeping badly".
- Messages are answered by outside AI services, mainly Google's. Please don't share ID numbers.

Read the [privacy policy](https://ayumitra-care.vercel.app/privacy) and [terms](https://ayumitra-care.vercel.app/terms).

## How it works

Follow one question from start to finish:

<p align="center"><img src="docs/images/how-it-works.webp" width="640" alt="The path of one question, spoken or typed in any of 11 languages. Fixed rules first check for an emergency and show 112 if there is one. Otherwise trusted health passages are searched, Gemini writes a reply using them and what the person has shared, and the reply is shown only if it has real citations and no dosing."></p>

This is a made-up example. The question means "It burns when I pass urine", and the answer comes back in Hinglish because that is how it was asked: this can be a urinary infection, which gets better with treatment, but pregnancy needs extra care, so get a urine test through a doctor.

1. **Safety comes first.** Signs of an emergency are caught by fixed rules, before any AI is asked.
2. **Health answers lean on trusted sources.** AyuTann searches material from WHO, ICMR, NHM, CDC and NHS, and links what it used.
3. **Replies are checked** before you rely on them, for example for medicine doses, which AyuMitra should not give.

It can still be wrong. [Safety and limits](docs/backend/SAFETY_AND_LIMITATIONS.md) explains what the checks can and cannot do.

**Built with** React, Node.js, PostgreSQL on Neon, Google Gemini, Sarvam voice and Vercel.

## Run it on your computer

You need [Node.js 24](https://nodejs.org). Download the project, open a terminal in its folder, then:

```sh
npm ci
npm run dev:ayu
```

Open the address it prints. The pages work without any keys. Real AI replies need your own free [Gemini key](https://aistudio.google.com/apikey) and a few switches listed in [settings](docs/SETTINGS.md).

| To do this | Run |
| --- | --- |
| Try sign-up with a private test database | `npm run dev:accounts` |
| Open it with Docker instead | `docker compose up --build`, then visit <http://localhost:3000> |
| Test the server | `npm test --prefix backend` |
| Test the website in a browser | `npm test --prefix frontend` |

**Setting it up:** [all settings and keys](docs/SETTINGS.md) · [voice](docs/VOICE_SETUP.md) · [emails](docs/EMAIL_SETUP.md) · [Google sign-in](docs/GOOGLE_SIGN_IN_SETUP.md) · [putting it online](docs/PUBLIC_PREVIEW_DEPLOYMENT.md)

## Look inside

| Folder | What is there |
| --- | --- |
| [frontend](frontend) | The website you see |
| [backend](backend) | Chats, safety rules, accounts, medicines and voice |
| [docs](docs) | Guides, in plain words where possible |

**Good places to start:** [walkthrough for teachers and judges](docs/JUDGE_WALKTHROUGH.md) · [how AyuMitra works, step by step](docs/HOW_AYUMITRA_WORKS.md) · [folder map](docs/PROJECT_FOLDER_MAP.md) · [glossary](docs/TECHNICAL_TERMS_EXPLAINED.md) · [where the health and medicine data comes from](backend/DATASETS_README.md)
