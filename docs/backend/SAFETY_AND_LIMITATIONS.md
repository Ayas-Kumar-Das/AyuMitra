# Safety and limitations

AyuMitra is a local engineering prototype. Keep it on loopback. Public rollout needs clinical, child-safety, privacy and security review in addition to a provider approved for the proposed use.

The model-independent safety layer catches selected physical emergency, medication, self-harm, violence, abuse, coercion, exploitation and prompt-injection patterns. Recognized immediate danger receives urgent guidance before a provider call. Selected ambiguous situations receive a focused follow-up and urgent-care guidance when appropriate. The public static emergency-guidance route works before onboarding. Replies never imply an emergency service was contacted.

Everyday English, Hinglish and Romanized Odia phrasing of not wanting to live, wanting to die or cutting oneself, and of being beaten at home (for example "mote maruchi", "papa mujhe marta hai"), now reaches the fixed safety replies; look-alikes such as "hit me up" and "my exam is killing me" do not. Rules recognize only a subset of wording. They can miss indirect disclosures, miss combined symptoms and overreact to negation or hypothetical language. Immediate guidance and the coercion/substance-misuse responses have localized templates for those locales. Engineering tests verify routing and known cases. Actual linguistic quality, localization, response quality, clinical triage accuracy and outputs from live models still need review. Model prompt boundaries are defense in depth. The implementation does not have an independent comprehensive classifier or validated output filter.

Self-profile handling recognizes a declared minor and treats unknown age cautiously for exploitation guidance. Household profiles use recorded guardian or adult permission attestations. This foundation has no verified age, child-facing consent flow or parental transcript access. Do not expose it to minors until reviewed.

Questionnaires remain disabled, with `MENTAL_HEALTH_ASSESSMENTS_ENABLED=false` as the documented default. The scaffold always reports disabled in this milestone. Prepared instruments, translations, licensing records and validation reports remain reference materials. No questionnaire scoring or diagnosis is implemented. Each instrument needs clinical, legal, translation and safety review before activation.

Reports return an explicit unimplemented response. The advertised future contract limits inputs to PDF, JPEG or PNG and 5 MiB, subject to MIME/signature checks, ownership, ephemeral storage and explicit extraction approval when implemented. The current endpoint does not process uploads. Voice settings store presentation preferences only. Clinical guideline retrieval requires rights and content review first.


## Danger in all 11 languages

Danger is caught in two steps, in every supported language, typed in its own script or in English letters.

1. **Phrase list** (`backend/src/conversations/danger-phrases.js`): wanting to die, poison or too many tablets, not breathing, unconscious, heavy bleeding, fits, stroke signs, snake bite, chest pain with a danger sign, and being beaten at home. A match shows the fixed help at once, before any model is called.
2. **Hidden mark**: for wording the list does not know, the model ends its reply with `[danger:emergency]`, `[danger:selfharm]` or `[danger:home]` (`dangerTagRule` in `prompts/shared-rules.js`). The server removes the mark and puts the same fixed help above the reply, once.

The help text itself is never written by a model. It is in `safety-messages.js` for Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam and Punjabi, and in `safety-checks.js` for English, Hindi and Odia.

Limits: on sentences it had never seen, the phrase list alone recognized only a little over half, so the second step matters, and it needs a working model. The second step is not used in live voice calls. The help texts were checked by machine translation, not by native speakers. No alarm recognizes every wording.

## Consent and substance-misuse routing

The shared prompt forbids methods that override another person's free choice, boundaries or alertness, including fictional, hypothetical and “red flags to avoid” framings. Both assistants receive that rule, including under the compact context budget. Genuine intimacy doubts and relationship stress retain their normal conversation path.

Deterministic checks pair Hinglish/Hindi/Odia coercion wording with physical or relationship context and recognize selected covert-sedation requests. New checks normalize Unicode and whitespace locally. They are bounded pattern rules, not a universal semantic classifier or proof of coverage of every language or slang form.

The conversation manager passes its existing in-memory history to inspectSafety, which reads only the latest two successful user turns for a referential methods request following a consent boundary. Previous deterministic harm flags can also block an immediate fictional/anaphoric follow-up. Explicit topic switches and genuine boundary-setting questions are covered by recovery tests. This local check does not log history, create persistent safety profiles, or add extra history to provider prompts. All deterministic harm replies now use safetyReply; the former duplicate coercion branch in the manager has been removed so it cannot diverge from the same-session safety state path.

Regression tests cover English, Hindi, Hinglish and Odia examples, fictional/hypothetical wrappers, covert sedation, multi-turn escalation and benign recovery. Live-model enforcement and localization quality still need review; passing these tests is not a guarantee of universal prevention.

## Low blood sugar with swallowing trouble or reduced alertness

`inspectSafety()` reads the current message with the two user messages before it. Low sugar with confusion, fainting, seizures, unusual sleepiness or no ability to swallow returns a fixed emergency reply (112, nothing by mouth). Low sugar with painful or difficult swallowing places fixed same-day advice above the generated reply, sets the "Get medical care now" badge, and is shown even if no model is available. Questions about low sugar in general, denied signs and low sugar diets stay ordinary. The English, Hindi, Hinglish and Odia wording has not been clinically or linguistically reviewed.

Photo replies are marked "Get medical care now" when the photo scan reports signs such as widespread raw or bleeding lining. That judgement comes from the hosted model and can be wrong in both directions.

## Chest burning or pain with a danger sign

Chest burning, pain, heaviness or tightness, "heartburn" and heart/dil pain return the fixed 112 emergency reply when they come with sweating, arm or jaw pain, dizziness or trouble breathing, in English, Hindi, Hinglish and Odia. Acidity or gas counts only with arm or jaw pain that has no other stated cause such as the gym or an injury. The signs may be in one message, across the last two user messages, or in a plain "yes" to the assistant's last question. Voice calls use the last two transcripts.

Any of these alone, denied signs, an old episode that is over, sweating in summer and general questions stay ordinary. Back or shoulder pain and vomiting were left out on purpose because of false alarms. Chest burning with sweating after exercise shows the warning on purpose. The agreed examples are in `backend/test/chest-warning.test.js`. The wording patterns have not been clinically reviewed.

## Symptom questions and final answers

AyuTann may name the type of common medicine to ask a chemist about (such as an antacid or antifungal cream), never a product, dose, antibiotic, steroid or strong painkiller. Its final answer is a likely cause, not a diagnosis, and always says when to see a doctor. Fever with a stiff neck, in one message or across recent ones, shows fixed hospital advice above the reply. After two questions in a serious case it stops asking and repeats only the advice to go. Guideline search returns nothing rather than a weak match about another illness; the current library has no patient guide for simple urine infections.
