# Voice setup and behaviour

People can talk to AyuMitra in two ways.

- **Dictate** turns speech into text in the message box. Nothing is sent until the person sends it.
- **Tap to Speak** is a spoken conversation: it listens, sends the words through the normal chat with the same safety checks, and reads the reply aloud.

On the live site both need a free account, because each use counts against a paid speech quota.

## Choose the speech provider

Set `VOICE_PROVIDER` on the server.

| Value | What happens |
| --- | --- |
| `sarvam` | Sarvam listens and speaks. Without its key, the Groq or Gemini transcription that is set up is used. |
| `groq` | Groq listens. |
| `gemini` | Gemini listens, and Gemini Live calls are allowed when they are switched on. |
| `auto` or empty | Sarvam when its key is set, otherwise Groq or Gemini by language. |

For Sarvam, set `SARVAM_API_KEY`. `SARVAM_STT_MODEL` defaults to `saaras:v4` and `SARVAM_TTS_MODEL` to `bulbul:v4-flash`. The key stays on the server. With no key at all, the browser's own speech is used where it is supported.

Docker Compose does not pass the voice settings on by default. With both already set on your computer, run:

```sh
docker compose run --service-ports -e SARVAM_API_KEY -e VOICE_PROVIDER backend
```

## Voices with feeling

Google voices can pause, sigh and giggle. They are off until `GOOGLE_VOICE_ENABLED=true` and `GEMINI_VOICE_API_KEY` are set. Keep that key in its own Google project with billing on, so the chat keys stay free. The first paid tier allows 10 replies a minute and 100 a day for each of the two models. They are switched on for the live site since 31 December 2026; set the switch to `false` in Vercel and redeploy to go back to Sarvam.

| | Model | Female | Male |
| --- | --- | --- | --- |
| AyuMann | `gemini-3.8-flash-tts` | `en-in-commercial-2` | `en-in-commercial-1` |
| AyuTann | `gemini-3.8-flash-lite-tts` | `en-in-tutor-2` | `en-in-training-2` |

1. The Google voice speaks first and starts while the rest is still being made.
2. If it is out of quota, fails, or the person has used `GOOGLE_VOICE_DAILY_REPLIES` (20) that day, Gemini 4 Live reads the reply with the free chat key. It can repeat or add words, so each line is checked by `gemini-transcribe-1` before it is played. This backup is slower to start. The free key refuses it when several people speak at the same moment; Sarvam then speaks instead. Sad AyuMann replies are asked for quietly, at normal speed. Laughs are kept, but a take that says the word is thrown away and read again without the laugh.
3. If that fails too, Sarvam speaks as before. Sarvam also says the rest when the backup gets a later line wrong.

The model writes hidden marks such as `[giggle]` and `[voice: teasing]`. They go only to the voice and never appear in the chat. Emergency and urgent replies are always spoken steadily, without laughter. AyuTann may only pause.

## Languages and voices

Sarvam transcription accepts English, Hindi, Odia, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam and Punjabi.

| Language | Voice |
| --- | --- |
| Odia | Voices made for Odia, chosen by ear: Subhashree for AyuTann, Rashmita for AyuMann, and Manas for a male voice. If Sarvam rejects one, `bulbul:v3` with Priya or Shubh is used. |
| Hindi | Ritu (female) or Aditya (male), on `bulbul:v4-flash` |
| Malayalam | Priya or Shubh, on `bulbul:v3` |
| Other languages | A voice for that language from the `bulbul:v4-flash` list. Some languages have one gender only. |

AyuTann speaks at pace 0.98 and AyuMann at 1.03, both at natural pitch.

## How it behaves

- **Language:** a spoken turn carries the language that was heard, so the reply uses that language and its own script.
- **Length:** the full reply stays on screen, and at most 600 characters are read aloud, ending at a complete sentence where possible.
- **Hindi or Odia in English letters** is changed to its own script before it is read. If that takes over 2.5 seconds, the original text is read.
- **Silence:** 2.5 seconds of silence ends a turn, and one recording lasts at most 60 seconds. Very short or silent clips are not sent.
- **If cloud playback fails,** the browser's own voice is used. If the browser blocks sound, a Play Reply button appears.
- Audio is not stored by AyuMitra.

## Routes

- `POST /api/preview/ayu/speech/transcribe?module=tann|mann&language=auto|en|hi|od|bn|ta|te` takes a short WAV, WebM, MP4 or Ogg recording. Compressed recordings need Sarvam.
- `POST /api/preview/ayu/speech/synthesize` takes JSON with `module`, `text`, `locale` and `voice`, and returns MP3.
- `POST /api/preview/ayu/speech/perform` takes JSON with `module`, `text`, `feeling`, `voice` and `languageCode`, and streams 24 kHz sound. A 503 means the browser should use `synthesize`.

Both need the session and speech-permission headers, and both have request limits.

## What has not been proven

The automatic tests use pretend recordings and pretend provider replies. They do not measure accent accuracy, voice quality or speed. Unusual phrases and strong accents still need testing with real speakers.

[Speech testing](testing/SPEECH_TESTING.md) · [Browser speech](BROWSER_SPEECH.md) · [Sarvam speech to text](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) · [Sarvam text to speech](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
