# How AyuMitra works

1. **Choose an assistant.** The website loads AyuTann for physical health or AyuMann for emotional support. Each assistant has its own instructions and eligible sources.
2. **Enter text or record speech.** The browser sends a text turn on confirmation. Development transcription can fill an editable draft. A separate diagnostics panel tests speech features independently.
3. **Open a session.** The signed-in API verifies the account and profile access. The development API creates an anonymous session on your computer. Safety checks can return a reply before model generation.
4. **Find relevant knowledge.** The development API searches selected passages for eligible questions. It uses SQLite text search, concept matching, and cached vectors when enabled. Offline evaluation can use reviewed PDF excerpts. Hosted Google evaluation is limited to approved project notes and fixed synthetic turns.
5. **Generate where enabled.** A compatible local model can answer development questions. Hosted Google testing checks provider and consent gates, and tries the next model after eligible early failures. Ordinary signed-in generation remains disabled.
6. **Show the reply.** Supported paths stream reply fragments. Evidence-sensitive paths can wait for validation before display. The backend checks reported citations against provided sources. Development voice can read a completed reply with a compatible engine.

The landing pages, temporary session flow, built-in safety checks and selected local document searches work today. Generation and speech depend on the configured runtime. WHO AUDIT and WHO-5 are offline references. Interactive scoring and full live conversational voice remain incomplete.

To follow a turn in the code, open the [chat window](../frontend/src/features/chat/ChatDialog.tsx), then the [signed-in route](../backend/src/routes/account-and-chat-api.js) or [temporary development route](../backend/src/development/temporary-chat-api.js). Both use the [conversation manager](../backend/src/conversations/conversation-manager.js). The development route can call [medical document search](../backend/src/knowledge/medical-document-search.js) when the turn is eligible.

[Local testing](testing/LOCAL_CONVERSATION_TESTING.md) · [API contracts](backend/API.md) · [Knowledge search](../backend/RAG_IMPLEMENTATION.md) · [Dataset purposes](../backend/DATASETS_README.md)
