# Local speech testing

AyuMitra’s standalone development panel tests microphone transcription and playback separately on either landing page. It keeps audio separate from chat and Neon. The separate [local conversation voice flow](LOCAL_CONVERSATION_TESTING.md) can place a transcript into the editable chat draft. Full conversational voice remains **Coming Soon**.

## Start

1. Install the existing dependencies with `npm ci` in both the backend and frontend directories.
2. In a PowerShell terminal in `E:\AyuMitra\backend`, generate a development token for this run and copy it for the browser panel.

   ```powershell
   $env:SPEECH_TEST_TOKEN = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"
   Set-Clipboard -Value $env:SPEECH_TEST_TOKEN
   $env:SPEECH_TEST_MODE = 'true'
   npm run start:speech
   ```

   This launch mode binds to loopback and uses in-memory PostgreSQL for Ayu application data. The speech endpoints work independently of the database. Use a new token on future runs. Keep it out of URLs, source and saved browser settings.

3. In a second terminal in `E:\AyuMitra\frontend`, run `npm run dev`. Use the printed **localhost** URL and append `?speech-test=1`, for example [AyuTann speech test](http://localhost:5173/?speech-test=1) or [AyuMann speech test](http://localhost:5173/ayumann?speech-test=1). The panel is available in the Vite development server. The default frontend proxy points to the backend on port 3001.
4. Paste the local test token into the panel and check the synthetic-material box for external calls. Click **Record**, allow microphone access, speak a fictional phrase, and click **Stop recording**. A recording also stops after 60 seconds. You can choose a compatible WAV instead. Click **Transcribe** explicitly, then edit the returned text if needed.
5. In **Playback**, type a fictional phrase, choose an installed local browser voice or an experimental Edge voice, and use **Play**, **Pause**, **Resume** and **Stop**. Playback reports time to the first playback event. If the browser blocks autoplay after Edge synthesis, click **Play** again when the status says **Ready to play**. Closing the panel stops capture and playback, cancels pending requests on a best-effort basis, and drops the panel state.

The installed browser voice is the default and can be tested without a token or backend. It lists voices exposed by the browser as local. Voice availability and pause support depend on the browser and OS. The Edge playback path uses a single media element and resumes at its current time.

## Provider configuration

### Groq Whisper

`STT_PROVIDER=groq` and `STT_MODEL=whisper-large-v3` are the defaults. After checking the specific Groq organization is on **Free with billing disabled**, set `GROQ_FREE_TIER_CONFIRMED=true` in the backend environment and restart. To compare accuracy, choose `STT_MODEL=whisper-large-v3-turbo` explicitly and upload the same synthetic clip. The server checks model availability against the account catalog. A failed transcription does not trigger a second provider request. [Groq speech recognition](https://console.groq.com/docs/speech-to-text) · [Groq rate limits](https://console.groq.com/docs/rate-limits) · [Groq data handling](https://console.groq.com/docs/your-data)

English and Hindi can use language hints. For Hindi-English code switching, select **Auto detect** and check whether both languages are preserved. Whisper’s published tokenizer lists English and Hindi, with no Odia language token. Odia is omitted from the explicit hints. Automatic detection of Odia is unverified and should not be relied on. Example synthetic phrases for comparison are “The blue kite is above the garden,” “नीली पतंग बगीचे के ऊपर है,” and “आज मैंने a blue kite उड़ाई।” [Whisper tokenizer](https://github.com/openai/whisper/blob/main/whisper/tokenizer.py)

### Experimental Edge TTS

The open-source client invokes Microsoft Edge’s online service. Enable it only after verifying that the intended use of the service is permitted. In an isolated Python environment, install the client with `python -m pip install edge-tts`. Configure `TTS_PROVIDER=edge`, `EDGE_TTS_PERMISSION_CONFIRMED=true`, and optionally `EDGE_TTS_PYTHON` as the absolute path of that environment’s Python executable. Restart the backend. If the client or service is unavailable, use the installed browser voice. [edge-tts project](https://github.com/rany2/edge-tts)

Configured voices are English (India) Prabhat and Neerja, and Hindi Madhur and Swara. These identifiers are configuration candidates. Their live synthesis was not verified.

## HTTP contract

The following routes require the speech launch flag, `SPEECH_TEST_MODE=true`, a loopback connection, and the local speech bearer token. Mutating requests must send `X-Ayu-Synthetic: true`. Cross-origin browser requests are rejected.

| Route | Input | Output |
| --- | --- | --- |
| `GET /api/dev/speech/status` | Local bearer token | Configured engine flags and current STT model, with no inference or service probe |
| `POST /api/dev/speech/transcribe?language=auto` | Raw `audio/wav`. Use `auto`, `en`, or `hi` | JSON with `text`, `language`, `provider`, `model`, `durationSeconds`, and adapter `latencyMs` |
| `POST /api/dev/speech/synthesize` | JSON `{text,locale,voice}`. Locale is `en-IN` or `hi-IN`, voice is `masculine` or `feminine` | MP3 bytes, with `X-Speech-Latency-Ms` and `X-Speech-Voice` headers |

The server validates the PCM header, actual sample length, mono channel, 16-bit samples, and sample rate between 8 and 96 kHz. WAV uploads are limited to 3 MB and 0.25–60 seconds. Sarvam accepts 30 seconds per request, so longer recordings are split at a quiet moment, transcribed together and joined (`splitWav()`). Extra container metadata is removed before upload. Edge synthesized phrases are capped at 1,000 characters. The separate local eSpeak adapter retains its 600-character cap. Requests are limited to one at a time, six per minute and 30 per UTC day per process. Responses use `no-store`. Errors use `{error:{code,message}}`; local limits and provider quota failures return 429. Speech bodies and responses stay in memory during the request. The app stores no recording, playback file or transcription and sends no speech content to logs. External retention depends on the provider.

## Files

- Added backend speech modules `src/speech/speech-test-api.js`, `wav.js`, `groq-stt.js`, `edge-tts.js`, and `edge-speech-worker.py`.
- Added backend `test/speech.test.js` and this guide.
- Modified backend `src/server.js`, `package.json`, `.env.example`, and `README.md`.
- Added frontend `src/features/speech/SpeechTest.tsx`, `api.ts`, `recording.ts`, `pcm-worklet.js`, `playback.ts`, and `speech.css`, plus `tests/speech.spec.ts`.
- Modified frontend `src/app/App.tsx` to open the development-only dialog, `vite.config.ts` to preserve the local origin for the speech proxy, and `tests/fixture.mjs` to exercise that proxy with a test credential. The production frontend build excludes the panel.

## Verification on 18 November 2026

The backend suite passed 32 tests. The frontend suite passed 11 tests, including permission denial, Chromium capture with a synthetic microphone, WAV upload with a mocked transcription response, quota handling, track cleanup on stop and close, and pause/resume at the same media position. Build inspection confirmed the speech panel was excluded from the production bundle.

| Installed Chrome/Windows voice that completed playback | Click to first playback event |
| --- | ---: |
| Microsoft David, English (US) | 176 ms |
| Microsoft Hazel, English (UK) | 42 ms |
| Microsoft Susan, English (UK) | 40 ms |
| Microsoft Heera, English (India) | 86 ms |
| Microsoft Ravi, English (India) | 42 ms |

The installed Ravi voice also passed a pause, resume, and stop smoke test. A browser test returned a prerecorded WAV fixture in place of Edge TTS and started media playback in 27–28 ms across two runs. The voice timings are single-run local measurements. Both Groq models were visible in authenticated model discovery, but the account’s billing status could not be verified from the catalog. An unconfirmed transcription request returned the expected local 503 in 8 ms. This is rejection latency. Live STT accuracy and latency, including English, Hindi, and code switching, remain unmeasured. Edge permission was unconfirmed, so no live Edge voice or synthesis latency was verified.

## Before live conversational voice

Verify end-to-end STT with consented synthetic recordings across English, Hindi, and mixed speech after billing confirmation. Establish an approved synthesis service and supported voices before enabling external playback for users. Integrate a reviewed LLM and validated conversation safety, privacy and consent flows. Add interruption and streaming tests once integrations are connected. Recorded speech and explicitly edited text should enter that future flow only under its own consent and controls.

Long Sarvam replies are synthesized in two parts (`frontend/src/features/speech/chunked-playback.ts`), so sound starts after the opening sentence.
