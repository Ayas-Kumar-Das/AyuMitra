# AyuMitra walkthrough for teachers and judges

Open AyuTann for physical health and AyuMann for emotional support. Use a fictional question during the demo, such as “What warning signs do dengue guidelines describe?” or “I’m nervous about a class presentation.”

Each answer below is ready to say aloud. To show the implementation, open the linked file and use **Ctrl+F** for the name beside it.

To show how we check safety across text and voice, open [red-team.test.js](../backend/test/red-team.test.js). The backend has 361 passing automated tests, including 127 adversarial red-team safety checks across both assistants with simulated model responses.

## 1. How does AyuMitra work overall?

“The website lets you open either assistant and sends your message to the preview server. The conversation manager checks safety, gathers any relevant evidence it’s allowed to use, and coordinates the reply.”

- [frontend/src/app/App.tsx](../frontend/src/app/App.tsx) · `AppContent`
- [backend/src/preview/preview-api.js](../backend/src/preview/preview-api.js) · `createPreviewApi`
- [backend/src/conversations/conversation-manager.js](../backend/src/conversations/conversation-manager.js) · `createConversations`

## 2. Where is clinical guideline search, and how do you reduce made-up answers?

“For eligible health questions, AyuTann searches public guidelines by words and meaning, with extra English search terms when a multilingual query can be rewritten. It gives the model relevant passages and checks that cited IDs came from the supplied evidence, which helps users check the answer against the original source.”

This approach is called **retrieval-augmented generation (RAG)**. Citation checks cannot guarantee every clinical claim, and a vague opening symptom report may get a clarifying question before the app searches.

- [backend/src/knowledge/neon-knowledge-search.js](../backend/src/knowledge/neon-knowledge-search.js) · `createNeonKnowledgeSearch` and `searchAsync`
- [backend/src/knowledge/clinical-search-rules.js](../backend/src/knowledge/clinical-search-rules.js) · `expandClinicalQuery` and `supportsCoreTopic`
- [backend/src/knowledge/clinical-query-rewrite.js](../backend/src/knowledge/clinical-query-rewrite.js) · `createClinicalQueryRewriter`
- [backend/src/conversations/reply-validation.js](../backend/src/conversations/reply-validation.js) · `validateReply`
- [backend/src/conversations/conversation-manager.js](../backend/src/conversations/conversation-manager.js) · `createConversations` and `citedIds`

## 3. How do you handle Indian medicine brands and generic ingredients?

“You can search for a familiar brand like Dolo or for the active ingredient, paracetamol. When the ingredient match is clear, we connect it to a patient guide for uses, possible side effects and precautions, and we flag uncertainty when a brand family has different formulations.”

- [backend/src/medicines/indian-medicine-catalog.js](../backend/src/medicines/indian-medicine-catalog.js) · `createIndianMedicineCatalog`
- [backend/src/medicines/patient-medicine-search.js](../backend/src/medicines/patient-medicine-search.js) · `createPatientMedicineSearch`
- [backend/src/medicines/medicine-guides.js](../backend/src/medicines/medicine-guides.js) · `createMedicineGuides`

## 4. How do you keep medical and mental-health chats safe in emergencies?

“Text chat checks for signs of immediate danger before sending a message to a model. When a check matches, the app can give a built-in reply that points the user to real-world help without waiting for generated text.”

Both assistants also have scope and safety instructions. The checks cover known patterns and can miss unfamiliar phrasing.

- [backend/src/conversations/safety-checks.js](../backend/src/conversations/safety-checks.js) · `inspectSafety` and `safetyReply`
- [backend/src/conversations/assistant-scope.js](../backend/src/conversations/assistant-scope.js) · `assistantScope`
- [backend/src/conversations/model-messages.js](../backend/src/conversations/model-messages.js) · `buildMessages`

## 5. How is AyuMann different from AyuTann?

“AyuTann explains physical health and medicines, and can show the clinical sources behind an answer. AyuMann helps people talk through feelings and everyday problems, and starts a coping exercise only after the user agrees.”

- [backend/src/knowledge/mann-coping-guides.js](../backend/src/knowledge/mann-coping-guides.js) · `mannCopingTurn`
- [backend/src/conversations/model-messages.js](../backend/src/conversations/model-messages.js) · `buildMessages`

## 6. How do regional voice conversations and dictation work?

“Sarvam Saaras v4 transcribes regional speech, the chat and clinical search pipeline prepares the reply, and Bulbul speaks it. Dictate fills an editable draft, while Tap to Speak runs the two-way conversation; Groq/Gemini fallback and Gemini Live remain selectable through provider settings.”

- [backend/src/routes/voice-live.js](../backend/src/routes/voice-live.js) · `createVoiceLive`
- [frontend/src/features/voice/GeminiLiveCall.tsx](../frontend/src/features/voice/GeminiLiveCall.tsx) · `GeminiLiveCall`
- [sarvam-stt.js](../backend/src/speech/sarvam-stt.js) · createSarvamStt
- [sarvam-tts.js](../backend/src/speech/sarvam-tts.js) · createSarvamTts
- [backend/src/speech/dictation.js](../backend/src/speech/dictation.js) · `createDictation` and `transcribeRequest`
- [backend/src/speech/groq-stt.js](../backend/src/speech/groq-stt.js) · `createGroqStt`
- [backend/src/speech/gemini-stt.js](../backend/src/speech/gemini-stt.js) · `createGeminiStt`

## 7. How do you support Hindi, Odia, Hinglish and other Indian languages?

“Sarvam is the primary regional speech provider. Detected language tags and local clues guide native-script replies such as ଓଡ଼ିଆ and हिन्दी, with a script directive on hosted turns and one retry for wrong-script output. AyuTann adds English clinical search terms while preserving the user’s language in the conversation.”

Language recognition and transcription accuracy vary by provider and recording quality.

- [backend/src/conversations/model-messages.js](../backend/src/conversations/model-messages.js) · `languageFor` and `buildMessages`
- [backend/src/knowledge/clinical-query-rewrite.js](../backend/src/knowledge/clinical-query-rewrite.js) · `createClinicalQueryRewriter`
- [backend/src/speech/gemini-stt.js](../backend/src/speech/gemini-stt.js) · `createGeminiStt`

## 8. How do you protect privacy without storing health records on preview servers?

“In the public preview, the profile and any opted-in saved chat history live in the browser, and the server signs recent turns so it can verify them on the next request. If an adult enables health personalization, AyuTann can receive limited profile context under the server’s rules, and eligible messages or recordings can still go to outside providers for processing.”

- [backend/src/preview/signed-preview-state.js](../backend/src/preview/signed-preview-state.js) · `createPreviewSigner`
- [frontend/src/features/profile/local-profile-store.ts](../frontend/src/features/profile/local-profile-store.ts) · `saveLocalProfile`, `saveLocalThread` and `clinicalPayload`
- [backend/src/ai/hosted-input-policy.js](../backend/src/ai/hosted-input-policy.js) · `prepareHostedMessages`
- [backend/src/conversations/user-profile-context.js](../backend/src/conversations/user-profile-context.js) · `permittedUserProfile`


## 9. How do lab report explanations and 4-domain photo screening work?

“PDF text and selected page images are prepared in the browser, while the server redacts text identifiers and validates upload limits. AyuTann explains printed lab values in structured cards and uses the local EfficientNet-B0-4Domain model to screen skin, eye, oral and nail photos for visual similarities.”

Scanned image pixels can still contain identifiers under upload consent. Photo screening is non-diagnostic, and printed reference ranges and concerning results should be reviewed with a clinician.

- [chat-attachments.ts](../frontend/src/features/chat/chat-attachments.ts) · readChatAttachment
- [local-vision-classifier.js](../backend/src/vision/local-vision-classifier.js) · classifyImageLocally (EfficientNet-B0-4Domain)
- [conversation-manager.js](../backend/src/conversations/conversation-manager.js) · createConversations
- [LabReportCard.tsx](../frontend/src/features/chat/LabReportCard.tsx) · LabReportCard
