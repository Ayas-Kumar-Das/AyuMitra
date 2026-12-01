# Safety and limitations

AyuMitra is a local engineering prototype. Keep it on loopback. Public rollout needs clinical, child-safety, privacy and security review in addition to a provider approved for the proposed use.

The model-independent safety layer catches selected physical emergency, medication, self-harm, violence, abuse, coercion, exploitation and prompt-injection patterns. Recognized immediate danger receives urgent guidance before a provider call. Selected ambiguous situations receive a focused follow-up and urgent-care guidance when appropriate. The public static emergency-guidance route works before onboarding. Replies never imply an emergency service was contacted.

Everyday English, Hinglish and Romanized Odia phrasing of not wanting to live, wanting to die or cutting oneself, and of being beaten at home (for example "mote maruchi", "papa mujhe marta hai"), now reaches the fixed safety replies; look-alikes such as "hit me up" and "my exam is killing me" do not. Rules recognize only a subset of wording. They can miss indirect disclosures, miss combined symptoms and overreact to negation or hypothetical language. English coverage is broader than Hindi, Romanized Hindi and Odia. Immediate guidance and the coercion/substance-misuse responses have localized templates for those locales. Engineering tests verify routing and known cases. Actual linguistic quality, localization, response quality, clinical triage accuracy and outputs from live models still need review. Model prompt boundaries are defense in depth. The implementation does not have an independent comprehensive classifier or validated output filter.

Self-profile handling recognizes a declared minor and treats unknown age cautiously for exploitation guidance. Household profiles use recorded guardian or adult permission attestations. This foundation has no verified age, child-facing consent flow or parental transcript access. Do not expose it to minors until reviewed.

Questionnaires remain disabled, with `MENTAL_HEALTH_ASSESSMENTS_ENABLED=false` as the documented default. The scaffold always reports disabled in this milestone. Prepared instruments, translations, licensing records and validation reports remain reference materials. No questionnaire scoring or diagnosis is implemented. Each instrument needs clinical, legal, translation and safety review before activation.

Reports return an explicit unimplemented response. The advertised future contract limits inputs to PDF, JPEG or PNG and 5 MiB, subject to MIME/signature checks, ownership, ephemeral storage and explicit extraction approval when implemented. The current endpoint does not process uploads. Voice settings store presentation preferences only. Clinical guideline retrieval requires rights and content review first.


## Consent and substance-misuse routing

The shared prompt forbids methods that override another person's free choice, boundaries or alertness, including fictional, hypothetical and “red flags to avoid” framings. Both assistants receive that rule, including under the compact context budget. Genuine intimacy doubts and relationship stress retain their normal conversation path.

Deterministic checks pair Hinglish/Hindi/Odia coercion wording with physical or relationship context and recognize selected covert-sedation requests. New checks normalize Unicode and whitespace locally. They are bounded pattern rules, not a universal semantic classifier or proof of coverage of every language or slang form.

The conversation manager passes its existing in-memory history to inspectSafety, which reads only the latest two successful user turns for a referential methods request following a consent boundary. Previous deterministic harm flags can also block an immediate fictional/anaphoric follow-up. Explicit topic switches and genuine boundary-setting questions are covered by recovery tests. This local check does not log history, create persistent safety profiles, or add extra history to provider prompts. All deterministic harm replies now use safetyReply; the former duplicate coercion branch in the manager has been removed so it cannot diverge from the same-session safety state path.

Regression tests cover English, Hindi, Hinglish and Odia examples, fictional/hypothetical wrappers, covert sedation, multi-turn escalation and benign recovery. Live-model enforcement and localization quality still need review; passing these tests is not a guarantee of universal prevention.
