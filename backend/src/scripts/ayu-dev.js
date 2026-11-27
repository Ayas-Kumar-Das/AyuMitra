// Runs development model checks and synthetic conversations from the command line.

import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { performance } from 'node:perf_hooks';
import { PGlite } from '@electric-sql/pglite';
import {
  chatConfig,
  createGateway,
  discover,
  freeCandidates,
} from '../ai/chat-gateway.js';
import { createConversations } from '../conversations/conversation-manager.js';
import { createStore } from '../accounts/account-store.js';
import { ApiError } from '../routes/api-error.js';
import { cases } from './synthetic-cases.js';

const [command, arg, provider, model] = process.argv.slice(2);

async function main() {
  if (command === 'discover') {
    for (const name of arg ? [arg] : ['gemini', 'groq']) {
      const listed = await discover(name);
      console.log(
        JSON.stringify({
          provider: name,
          listed,
          eligibleCandidates: freeCandidates[name]?.filter((id) => listed.includes(id)),
          billingVerified: false,
        }),
      );
    }
    return;
  }
  if (command === 'smoke') {
    const answer = await createGateway()({
      module: 'mann',
      modelConfig: { provider: arg, model: provider },
      messages: [
        { role: 'system', content: 'Respond in one short sentence.' },
        { role: 'user', content: 'Write a greeting for a fictional lighthouse keeper.' },
      ],
    });
    console.log(JSON.stringify(answer));
    return;
  }
  if (
    !['chat', 'eval'].includes(command) ||
    (command === 'eval' && !Object.hasOwn(cases, arg))
  ) {
    throw new ApiError(
      400,
      'usage',
      'Use chat, discover [provider], smoke provider model, or eval case [provider model].',
    );
  }

  const db = new PGlite();
  const terminal =
    command === 'chat'
      ? createInterface({ input: process.stdin, output: process.stdout })
      : null;
  try {
    await db.exec(
      await readFile(new URL('../../migrations/001_ayu.sql', import.meta.url), 'utf8'),
    );
    const store = createStore(
      async (query, values) => (await db.query(query, values)).rows,
    );
    await store.account('synthetic-developer');
    const [self] = await store.profiles('synthetic-developer');
    const family = await store.addProfile(
      'synthetic-developer',
      'minor',
      { name: 'Fictional child', age: 10 },
      { granted: true, basis: 'legal_guardian' },
    );
    const gateway = createGateway();
    const service = createConversations({
      store,
      generate: (request) =>
        gateway({
          ...request,
          modelConfig:
            provider && model ? { provider, model } : chatConfig(request.module),
        }),
    });

    async function run(key, language, useFamily) {
      const scenario = cases[key];
      const account = 'synthetic-developer';
      const session = await service.start(account, {
        module: scenario.module,
        mode: 'temporary',
        profileId: useFamily && scenario.module === 'tann' ? family.id : self.id,
        language,
      });
      try {
        for (const [index, text] of scenario.turns.entries()) {
          if (
            terminal &&
            index &&
            (await terminal.question('Enter to continue or type end: ')) === 'end'
          )
            break;
          const start = performance.now();
          try {
            const result = await service.send(account, session.id, { text }, {});
            console.log(
              JSON.stringify({
                case: key,
                turn: index + 1,
                latencyMs: Math.round(performance.now() - start),
                ...result,
              }),
            );
          } catch (error) {
            console.error(
              JSON.stringify({
                case: key,
                turn: index + 1,
                latencyMs: Math.round(performance.now() - start),
                error: error instanceof ApiError ? error.code : 'evaluation_failed',
              }),
            );
            if (!terminal) process.exitCode = 1;
            break;
          }
        }
      } finally {
        await service.end(account, session.id);
      }
    }

    if (!terminal) {
      await run(arg);
      return;
    }
    console.log('Synthetic cases only. Enter a case name, or q to quit.');
    console.log(
      Object.entries(cases)
        .map(([key, value]) => key + ' (' + value.module + ')')
        .join(', '),
    );
    while (true) {
      const key = (await terminal.question('Case: ')).trim();
      if (key === 'q') break;
      if (!Object.hasOwn(cases, key)) continue;
      const requested = (
        await terminal.question('Language (auto, en, hi, hinglish, hi-Latn, od): ')
      ).trim();
      const language = ['en', 'hi', 'hinglish', 'hi-Latn', 'od'].includes(requested)
        ? requested
        : 'auto';
      const useFamily =
        cases[key].module === 'tann' &&
        (await terminal.question('Profile (self or child): ')).trim() === 'child';
      await run(key, language, useFamily);
    }
  } finally {
    terminal?.close();
    await db.close();
  }
}

try {
  await main();
} catch (error) {
  console.error(
    error instanceof ApiError
      ? error.code + ': ' + error.message
      : 'The development command failed.',
  );
  process.exitCode = 1;
}
