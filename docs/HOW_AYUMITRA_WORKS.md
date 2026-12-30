# How AyuMitra works

This page follows one message from the moment it is sent to the moment the answer appears. The example is made up.

![The path of one question, from "Peshab me jalan ho rahi hai" to a checked answer](images/how-it-works.webp)

## Step by step

1. **Someone writes or speaks.** They pick AyuTann for the body or AyuMann for feelings. Example: "Peshab me jalan ho rahi hai", which means "It burns when I pass urine". With a free account they can also speak; the speech becomes text and follows the same path.
2. **AyuMitra works out the language.** It handles English, Hindi, Odia, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam and Punjabi, in their own script or in English letters. The reply uses the same one. One known gap: Marathi typed in its own script can be answered in Hindi, because both use the same letters.
3. **Emergencies are checked first.** Fixed rules do this, not the AI. If someone writes about chest pain with sweating, they see emergency help and 112 straight away.
4. **Everyday words become medical words.** "Jalan" while passing urine is also searched as "dysuria", so the right health pages can be found.
5. **Trusted health pages are searched.** AyuTann looks through 3,427 short passages from publishers such as WHO, ICMR, NHM, CDC and NHS, by meaning and by exact words. Up to four of the best go on. AyuMann uses its own small set of calming exercises instead.
6. **What the person has shared is added.** For AyuTann this can be their age or a pregnancy from their profile, so the answer fits them. AyuMann does not get their medical details from the profile.
7. **The AI writes the reply.** Google Gemini writes it, using the pages that were found. If the first model is busy, a backup is tried. When someone's symptoms are unclear, AyuTann asks a short question first instead of guessing.
8. **The reply is checked.** It should have no medicine doses or made-up sources. A reply that fails is not used.
9. **The answer appears,** with links to its sources when it used any. In a voice chat it is also read aloud.

If no good page is found, AyuTann can still give a general answer, without sources.

## What is saved

| Who | What happens |
| --- | --- |
| A guest | 10 typed messages with each assistant. The chats stay in that browser tab until they end or expire, and are not saved to an account. |
| Someone with an account | Chats and the health profile are saved, along with small notes such as "had a fever". Notes can be switched off or deleted. |
| Anyone in Temporary Chat | The chat is not saved and leaves no notes. |

[Memory and privacy](backend/MEMORY_AND_PRIVACY.md) has the details.

## What it cannot do

AyuMitra can be wrong. It does not diagnose, prescribe or replace a doctor, and it has not been clinically tested. [Safety and limits](backend/SAFETY_AND_LIMITATIONS.md) explains more.

## Follow it in the code

| Step | File |
| --- | --- |
| The chat window | [ChatDialog.tsx](../frontend/src/features/chat/ChatDialog.tsx) |
| The live site's server | [preview-api.js](../backend/src/preview/preview-api.js) |
| Accounts and saved chats | [accounts](../backend/src/accounts) |
| Running a conversation | [conversation-manager.js](../backend/src/conversations/conversation-manager.js) |
| Working out the language | [language-detection.js](../backend/src/conversations/language-detection.js) |
| Emergency rules | [safety-checks.js](../backend/src/conversations/safety-checks.js) |
| Searching health pages | [neon-knowledge-search.js](../backend/src/knowledge/neon-knowledge-search.js) |
| Checking the reply | [reply-validation.js](../backend/src/conversations/reply-validation.js) |

[API contracts](backend/API.md) · [Knowledge search](../backend/RAG_IMPLEMENTATION.md) · [Where the data comes from](../backend/DATASETS_README.md) · [Local testing](testing/LOCAL_CONVERSATION_TESTING.md)
