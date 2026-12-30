# Memory and privacy

The verified Neon subject identifies an Ayu account. Every profile and memory operation is scoped to that account. Household profiles have separate IDs and histories. Adult permission and guardian authority are recorded as owner attestations. Independent verification and invitations need a later implementation. Revocation hides affected health fields and memory and ends sessions using that profile. Deleting the family profile removes its app data. Household AyuMann sessions are blocked.

Both conversation modes keep up to six recent turns in process memory, with a 30-minute lifetime and a periodic expiry sweep. Switching patients clears turns. Concurrent requests within an account are serialized by rejecting overlaps. Restarting the process discards active sessions. The server writes neither transcripts nor content to logs, analytics or caches.

The normal mode can save a short summary at session end when the caller provides the exact text with explicit approval and memory consent is enabled. Facts use the separate approved memory API. The conversation engine never turns statements into permanent medical facts on its own. Corrections retain previous approved text and its timestamp, up to 20 edits per record. Summary retrieval excludes records older than 30 days. A development database operator can periodically remove expired rows with `DELETE FROM ayu.memory WHERE kind='summary' AND created_at <= now() - interval '30 days';`. Facts persist until deleted.

Temporary mode writes no session data, summaries or facts. It can read saved context when the request opts in and settings permit it. The patient's structured data also needs module-specific permission. Approved records from the same module are eligible. Cross-module retrieval additionally requires the account's cross-module setting, per-record sharing, the self profile and a relevance match. Relevance uses word overlap, so it misses paraphrases and short words. Context is trimmed to a configurable byte limit.

Deleting an Ayu account removes application rows and clears active sessions. Managed Neon credentials remain with the identity service. A later protected data request can initialize a new empty Ayu profile for that identity. Database backup and restore retention follow the infrastructure configuration.

Hosted chat answers personal health questions after external-processing consent (input policy `personal-4`). Before any text leaves the server, `redactPersonalText()` replaces names given as "my name is", emails, links, phone, Aadhaar, record and labelled ID numbers with [redacted]; only attempts to override the assistant’s rules are refused. Retrieval never sends a query that still contains an identifier to an embedding or rewrite service. Bare names without a label cannot be detected, and the Gemini free tier may use and review submitted content, so the consent screen must say so and real identifiers should not be typed. Rejected and local safety turns do not enter hosted history. The rule policy is bounded and is not an exhaustive sensitive-data detector: keep real patient material out of this preview. Error logs contain fixed metadata and request IDs, never chat bodies or credentials. Gemini free-tier processing and Groq retention depend on provider policies and settings. Temporary mode describes application storage only. Independently requested ICD-11 lookups transmit the submitted term to WHO. Use generic classification terms. [Educational acceptance](../testing/EDUCATIONAL_CHAT_ACCEPTANCE.md) · [Gemini terms](https://ai.google.dev/gemini-api/terms) · [Groq data handling](https://console.groq.com/docs/your-data)

## Accounts in the test copy

With accounts switched on, a person's profile and chats (words only, no photos or files) are saved to their account and held in the browser's memory while signed in, never in browser storage. The sign-in cookie cannot be read by page scripts. Every read and write uses the id from the session, never one sent by the browser. Temporary Chat is not saved. Staff with database access can read saved chats; encrypting them is a later decision.

Deleting removes the account, sessions, profile and chats at once. The optional leaving reason is kept with the month only, without a name, email or account id. Neon keeps a short restore history, so deleted rows disappear from backups after that window.

Guest chats are not saved. To count free messages, `ayu_attempts` keeps only a number beside keyed fingerprints: one of the guest cookie (one year), one of network and device type together (90 days), and a daily one of the network as a backstop against scripts.

## Notes between chats

Only for people with an account, and never from a Temporary Chat. The sign-up page says so beside the privacy policy tick, notes start from that moment, and Profile switches them off. Nothing is asked in the chat. Google's free AI writes the notes from a finished chat after identifiers are removed, and relevant notes go along with later messages.

- AyuMann may use AyuTann's notes about the person or their family. A private subject (periods, pregnancy, private parts, sexual health, HIV) is left out of the request until the person mentions it.
- AyuTann gets only hints from a fixed list, such as "sleeping badly", about the person themself.
- Talk of self-harm keeps only "Check in gently", for AyuMann. Violence at home, and "don't remember this", leave no note from that chat.
- Friends, guesses, general questions, small talk and identifiers are not noted.
- Short notes fade after 14 days. Deleting a chat, a note, all notes or the account removes them at once.

Limits: the model may misunderstand a chat, so a person can check and delete every note in Profile. Live voice calls do not use notes yet.
