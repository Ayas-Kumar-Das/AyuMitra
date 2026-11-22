# Browser speech fallback

## Completed integration

When local.voice.enabled is true, the existing Windows/local recording, STT, Edge TTS and playback implementation runs unchanged. When it is unavailable, the frontend detects SpeechRecognition or webkitSpeechRecognition for dictation, and speechSynthesis plus SpeechSynthesisUtterance for voice replies. No new provider dependencies, API keys, backend speech calls or database changes are required.

Dictation starts only after pressing the composer microphone. Interim words are editable in the composer; finalized words append to the draft and are not automatically sent. Press the microphone again to stop. Manual typing stops recognition so another interim event cannot overwrite an edit.

Voice chat requires both browser recognition and synthesis. Enter it using the existing voice-wave control or Talk with Ayu voice action. A finalized utterance becomes a normal text turn through the existing active assistant client and policy gates. The stage follows listening, thinking and speaking. When the utterance ends, recognition resumes; microphone mute, playback pause/resume, interrupt-and-listen and End voice call remain explicit controls. Closing the dialog, ending a call or changing modules cancels recognition and speech. Starting new playback cancels any preceding utterance. Recognized text is bounded by the existing 2,000-character chat limit.

## Languages and voice selection

English and Hinglish use en-IN, Hindi uses hi-IN, and Odia uses or-IN. Voice selection prefers an exact language tag, then another installed voice in the same language. Masculine/feminine name hints are best effort: Web Speech does not expose standardized gender metadata. Browser, operating-system and installed-voice availability determine actual pronunciation and language support. Odia recognition/playback is not claimed as successfully tested on real hardware.

Microphone permission is requested by the browser only when recognition starts. Denied permission, no speech, unsupported language, network and synthesis failures leave a readable error and the text interface available. Recognition may be processed by the browser vendor remotely; using a browser API does not guarantee offline or device-only processing. Existing external-processing and adult health-profile rules remain in force. Vercel permits microphone=(self), while camera remains blocked.

## Verification and limits

Playwright mocks cover explicit activation, live draft insertion, permission denial, no-speech errors, Stop, final-utterance submission exactly once, reply playback, pause/resume, interruption, listening again, mute, dialog cleanup, language mapping, voice hints and cancellation/error settlement. Existing speech tests cover the unchanged local adapter. These are synthetic API tests; they do not claim successful real microphone recognition on every browser. Firefox and other browsers without recognition retain text chat; STT-only browsers can dictate without enabling full voice chat. The public status endpoint describes server voice adapters, while browser capability is detected in the frontend.
