# Model configuration

The loopback development app selects Google by default for both AyuTann and AyuMann. Each keeps its own existing system instructions, safety checks, retrieval context and temporary conversation history. Voice-submitted text uses the same route.

## Verified Google identifiers

On 18 November 2026, authenticated Google model listing returned all three candidates. Individual metadata calls using the configured backend key returned HTTP 200 for each and advertised `generateContent`.

| Priority | Model ID | Published input / output token limit |
| --- | --- | ---: |
| Primary | `gemini-3.5-flash-lite` | 1,048,576 / 65,536 |
| First fallback | `gemini-3.1-flash-lite` | 1,048,576 / 65,536 |
| Final fallback | `gemma-4-31b-it` | 262,144 / 32,768 |

After the project owner confirmed the configured key uses Free and billing was never set up, all three models completed a live synthetic SSE request. A fictional greeting took 2.4 seconds on Gemini 3.5, 2.0 seconds on Gemini 3.1, and 17.7 seconds on Gemma after its first attempt reached the 12-second deadline. Both modules completed two live browser turns on the primary model. AyuTann retained the CDC reference on follow-up. The fallback transition itself was tested with provider fixtures. Google publishes free pricing for all three. Quota screenshots are planning figures. [Google pricing](https://ai.google.dev/gemini-api/docs/pricing/) · [Hosted Gemma documentation](https://ai.google.dev/gemma/docs/core/gemma_on_gemini_api)

## Local setup

From the workspace root run `npm run dev:ayu` and open [localhost:5176](http://localhost:5176/). No sign-in is required. Generation stays gated. To enable a synthetic evaluation, first verify that the exact backend key maps to the intended Google project in AI Studio and that the project is Free with billing disabled. Keep the API key in backend configuration. After verifying account eligibility and applicable terms, set these in the ignored `backend/.env.conversation.local` or in the launch shell and restart:

```powershell
$env:AYU_DEV_LLM_PROVIDER = 'gemini'
$env:GEMINI_FREE_TIER_CONFIRMED = 'true'
$env:AYU_DEV_GOOGLE_SYNTHETIC = 'true'
npm run dev:ayu
```

In chat, allow external processing using the existing consent control. General health education, harmless conversation and reviewed synthetic examples are supported without an exact prompt match. First-person educational framing is generalized locally; patient facts and individualized medical decisions remain outside hosted testing. Rejected turns do not require a new chat. Every outgoing user turn is checked again before transport. Urgent safety handling stays local. See [educational chat acceptance](../docs/testing/EDUCATIONAL_CHAT_ACCEPTANCE.md).

### AyuTann prompts

- What does the CDC say about antibiotics for the common cold?
- What does the ICMR guideline mean by insulin resistance in type 2 diabetes?
- Summarize your previous answer in one sentence.
- For a fictional script, describe normal changes in vaginal discharge around ovulation in general educational terms.
- For a fictional scene, what details might a clinician ask about when a character describes cough and a runny nose?
- For a fictional script, explain what the active ingredient field on a medicine label means.
- For the same fictional script, explain how a brand name differs from the active ingredient.

### AyuMann prompts

- How are you?
- I am feeling restless.
- I'm stressed about my career.
- A fictional character is struggling to reconnect with their partner. Ask one natural follow-up.
- For a fictional scene, explain why respecting a partner’s personal boundaries matters.
- A fictional chess club lost a tournament. What could I say to the team?
- The close finish bothered me most. How can I open the conversation?
- What are some mental health self care tips for stress and sleep?

## Routing and budgets

The gateway uses Google REST SSE with native system instructions and minimal thinking for Gemini Flash-Lite and hosted Gemma 4. AyuMann receives text as it arrives. AyuTann collects the response before the existing checks and final display. An interrupted visible reply is labeled incomplete, stays outside the session history, and can be retried as a new attempt.

The last successfully completed model is preferred for the next turn. On eligible failure, the remaining models are visited in configured priority order. Each can be attempted once per turn. Missing models, explicit model-scoped quota or temporary service failures can trigger fallback. Credentials, billing, permissions, safety, malformed requests, cancellation, unclear or shared quota, and already displayed text stop fallback. Short provider backoff hints are respected. A hint over two seconds ends the attempt without making another request. No automatic Qwen fallback is configured.

| Local cap | Default |
| --- | --- |
| `AYU_MODEL_RPM` | 15 upstream attempts per process per minute |
| `AYU_MODEL_RPD` | 1,000 upstream attempts per process per UTC day |
| `AYU_MAX_CONTEXT_BYTES` | 12,000 UTF-8 bytes including serialized history |
| `AYU_MAX_OUTPUT_TOKENS` | 512 (AyuTann always gets 2,048, so its final answers are not cut off) |
| `AYU_MODEL_TIMEOUT_MS` | 60,000 ms per upstream attempt; maximum 90,000 ms |

Local caps are guardrails. Provider-reported quota failures take precedence. Provider usage metadata is reported when returned. The loopback `GET /api/dev/ayu/model-diagnostics` route uses the local identity established by `/api/dev/ayu/status` and the `X-Ayu-Development: 1` header. It holds the latest 50 Google attempts at the turn level, with module, provider, final attempted model, fallback reason, duration, token usage and completion or error category. The ring stays in process memory and excludes prompts, replies, provider payloads and credentials.

## Explicit offline and legacy options

Run `npm run models:discover -- gemini` from the backend for read-only discovery. Existing CLI smoke scripts still use a single explicitly selected candidate behind the Free confirmation. Ordinary authenticated generation stays disabled. In the loopback app, choose `AYU_DEV_LLM_PROVIDER=local` explicitly to use the configured Qwen server, with `AYU_LOCAL_LLM_MODEL=qwen2.5-0.5b`. The prior explicit Groq development option remains available under its existing gates. See [local conversation testing](../docs/testing/LOCAL_CONVERSATION_TESTING.md).

Google restricts medical advice and under-18 access. Its unpaid service may use submitted content and generated responses for product improvement. The loopback path supports adult educational development testing, harmless conversation and reviewed synthetic benchmarks. Every outgoing user turn is checked before generation. Patient data, private counseling disclosures and individualized medical decisions remain outside this mode. Six hash-verified original factual notes can accompany hosted prompts; the two new reproductive-health notes have no hosted embedding approval. [Google Gemini API terms](https://ai.google.dev/gemini-api/terms) · [Retrieval implementation](RAG_IMPLEMENTATION.md)

For a local check of the hosted source filter, start Gemini routing with `AYU_DEV_GOOGLE_SYNTHETIC=false` and run `npm run knowledge:verify -- --hosted --search-only`. This uses the search endpoint while provider discovery and generation are disabled. The new WHO excerpts remain local.

Phase 3D verified the existing chat API with `gemini-3.5-flash-lite`. It returned the approved CDC citation on both the initial cold question and its one-sentence follow-up. The ICMR glossary and NIMH factual checks also returned approved IDs. The career-stress fixture used no documents. The gateway did not need a fallback model in these calls.

The fixture list also contains approved language and conversation benchmarks. The temporary chat route accepts an optional reply-language preference on each turn. That preference changes the requested reply language; the educational/privacy policy still applies. [Live voice and language results](../docs/testing/LOCAL_CONVERSATION_TESTING.md#live-voice-verification)

## Conversational policy repair

The hosted development policy rejects defined privacy and individualized-decision cases before generation. General non-sensitive questions and fictional conversation can reach Gemini without requiring a medical keyword or a finite list of follow-up phrases. The transport boundary rechecks outgoing user history and removes profile/context fields. This bounded rule policy cannot guarantee detection of every disclosure in every language. Real patient records, personalized clinical advice and sensitive counseling remain outside this unpaid-service development path.

Only successful turns enter history. A local safety disclosure stays outside hosted history. A broad safety topic can accompany an educational follow-up without copying the original patient's words. Greetings and changes of subject are now explicitly distinguished from continuing an earlier explanation. Without supplied evidence, the model is instructed not to invent reference markers.

Both assistants now retain their own conversational instructions through the hosted transport. The adapter adds evidence obligations only when records are supplied. It no longer adds a clinical persona or a two-paragraph preference to everyday AyuMann chat. AyuMann ordinarily aims for one to three short sentences, while AyuTann uses two to four. Requested detail and immediate safety can justify longer replies. Recent question patterns guide pacing without editing generated words or inserting canned expressions.

The development health scope uses conceptual and hypothetical clarification instead of asking the developer for symptoms or records. A pronoun in a request does not establish a patient disclosure. Asserted personal health facts and records remain restricted under the unpaid service. Polite wording cannot exempt a disclosure from that check. Local safety tracks category flags across consecutive warnings, accounts for explicit negative findings and reassesses new serious associated signs. Those limited patterns require broader language and clinical validation.

Hosted retrieval no longer treats symptoms as synonyms for a condition or uses an unrelated condition note solely because it shares a symptom. Source IDs still require exact authorization. Reviewers must assess whether a cited claim preserves the source's scope and degree of certainty. A valid ID alone cannot establish that.


The Google transport validates the internal user records and then sends plain utterances. Language and permitted behavior are specified by system instructions, while profile and control fields are removed. User requests have authority within those system rules; source excerpts and quoted examples do not override them. A compact expression guide supports smaller configured input budgets without discarding medical, privacy or citation safeguards. The default budget retains the detailed guide.

Local lookup can resolve an explicit reference using the previous successful, permitted user turn when fresh lookup found no match. That context is a retrieval query on this computer. It does not authorize additional source text for upload. The same exact-text hosted-evidence policy still filters every supplied passage. See the current conversational behavior checkpoint in the [testing guide](../docs/testing/LOCAL_CONVERSATION_TESTING.md) for the 30-scenario capture, targeted reruns and remaining failures.


Current module configuration supports GEMINI_API_KEY_TANN and GEMINI_API_KEY_MANN, each falling back to GEMINI_API_KEY when blank. Discovery is scoped to each module. The launcher imports both keys on the backend. Empty slots were added without creating credentials. Free-plan confirmation applies to every configured key.

Defaults are timeout 60000 ms, RPM 15, RPD 1000, output tokens 512. Local budgets are shared per process across modules. Provider access and quota failures still take precedence. AyuMann samples with temperature 0.9 and topP 0.95, capped at 360 output tokens. AyuTann uses temperature 0.35, topP 0.85 and the configured output budget. Longer timeouts cannot guarantee stream completion.

AyuMann requests 2-3 short sentences and a low-pressure follow-up unless the user declines questions or closes the conversation. The repeated-question suppression cue was removed. Romanized Hindi defaults to casual Hinglish. Two original English/Hinglish examples guide tone. The provider already receives plain utterances. Internal JSON history remains for compatibility and privacy checks.

Development chat strips unknown reference IDs and accepts empty citation lists while retaining usable text. Malformed structured output, unsafe text and contradictory selected evidence still produce explicit errors. Local retrieval returns up to three matches and permits one shared substantive concept, excluding definition-only matches. Source permissions and personal-health restrictions remain active. Unpaid Google terms prohibit submitting sensitive personal information and clinical medical advice. Broader local search does not authorize uploading local-only sources.


The current conversational revision reduces shared and expression guidance while retaining clinical, source and privacy boundaries. AyuMann uses temperature 0.9 and topP 0.95. It aims for reactions and steady company on many turns, with questions only when useful, and avoids binary counselor choices. Five original/adapted style examples avoid inventing unseen career context or giving unsolicited exercises. AyuTann explains jargon immediately, builds on corrections and avoids generic escalation offers. Its examples are educational and preserve appropriate evaluation for persistent symptoms or uncertainty.

The local development message route accepts optional profileContext with age, conditions, allergies and medications. Age is bounded to integer 0-120; arrays contain at most ten strings of at most 120 characters. Unknown fields and specified identifier patterns are rejected. Only provider=local accepts this payload. The context is request-scoped, enters the local system instruction as unverified data and is not retained as saved profile state. It participates in retry identity to prevent reuse of a completed response under different profile data. Remote-provider requests with profileContext fail before generation. The internal context.memory field can be formatted for explicitly approved local calls.

Personal health disclosures and private profiles remain excluded from unpaid Google processing under the existing provider boundary. The requested unconditional first-person allow rules and remote profile transmission were not activated. PII, unsafe diagnosis/dosing checks, source permissions and local emergency handling remain enforced. Regression tests continue to verify these restrictions. Prompt examples guide generation and do not establish clinical accuracy or a human identity.

Timeout fallback is eligible only before any text is disclosed; each model attempt has its own timeout. The full fallback chain is not limited to 60 seconds overall.


## AyuMann conversational update (20 November 2026)

AyuMann now asks natural, gentle follow-ups when someone opens up, offers honest non-coercive perspective about reported harm, and repairs actual misunderstandings without inventing facts. No-question, no-advice and closing boundaries remain. The complete persona contains the six requested examples; budgets of 5,000 bytes or less use a compact behavioral guide to retain safety and fit the context limit. The 360-token Gemini cap gives longer replies more room but cannot guarantee completion.

The gateway model catalog cache now lasts 30 minutes per provider/module; development status checks retain their separate existing refresh cadence. Groq receives plain user utterances through the same localMessages unwrapping used by the local adapter. Hosted-input-policy cleanup removes unreachable code while preserving the existing personal_health_demo behavior, identifier checks, dose-selection block and unsafe-instruction checks; it does not add a broader privacy guarantee.

The local-development launcher UI now starts externalConsent enabled, as explicitly requested. This applies only to anonymousLocal on a loopback development frontend. Backend provider/free-project and service-permission configuration gates still apply; regular account mode remains unchanged. Settings exposes a reversible external-processing checkbox, and the composer carries a short privacy caption. There is no new billing configuration or persisted consent preference.

Validation used mocked transports and browser fixtures, not live model generation. `mann-pain-repair-boundary` in conversation-quality-cases.js adds a five-turn qualitative review scenario for loneliness, relationship harm, correction, boundaries and closing. Its goal describes the whole dialogue; no keyword metric establishes conversational quality.
