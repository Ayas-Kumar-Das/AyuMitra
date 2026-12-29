/** Verifies profile consent, age and assistant boundaries using synthetic identities only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { permittedUserProfile } from '../src/conversations/user-profile-context.js';
import { buildMessages } from '../src/conversations/model-messages.js';
import { createConversations } from '../src/conversations/conversation-manager.js';
const profile = {
  name: 'Synthetic Priya',
  age: 28,
  gender: 'Female',
  language: 'hinglish',
  healthConsent: true,
  ongoingMedications: ['Combiflam'],
  conditions: ['Gastritis', 'Asthma'],
  surgeries: ['Appendectomy'],
  allergies: ['Penicillin allergy'],
};
test('local Tann receives adult consented snapshot; Mann receives identity only', async () => {
  for (const module of ['tann', 'mann']) {
    const requests = [];
    const service = createConversations({
      store: { profile: async () => ({ kind: 'self', details: { age: 28 } }) },
      medicationLookup: async () => [],
      generate: async (req) => {
        requests.push(req);
        return { text: 'Synthetic test reply.', status: 'complete' };
      },
    });
    const session = await service.start('test', { module, mode: 'temporary', profileId: 'local' });
    await service.send(
      'test',
      session.id,
      { text: 'Explain a general example.' },
      {},
      { allowPrivateContext: true, userProfileContext: profile },
    );
    const messages = JSON.stringify(requests[0].messages);
    if (module === 'tann') {
      for (const value of [
        'Authorized User Health Context',
        'Combiflam',
        'Gastritis',
        'Appendectomy',
        'Penicillin allergy',
        '28',
        'Female',
      ])
        assert.ok(messages.includes(value), value);
    } else {
      const identity = permittedUserProfile(profile, 'mann', true);
      assert.deepEqual(Object.keys(identity).sort(), ['age', 'gender', 'language', 'name']);
      for (const value of ['Gastritis', 'Appendectomy', 'Penicillin allergy'])
        assert.ok(!messages.includes(value));
      assert.match(messages, /User identity context/);
    }
  }
});
test('no consent, minor, unknown age and hosted calls omit health context', () => {
  for (const p of [
    { ...profile, healthConsent: false },
    { ...profile, age: 17 },
    { ...profile, age: null },
  ])
    assert.equal(permittedUserProfile(p, 'tann', true), undefined);
  assert.equal(permittedUserProfile(profile, 'tann', false), undefined);
  assert.equal(permittedUserProfile({ ...profile, age: 130 }, 'tann', true), undefined);
});

test('HTTP profile payload is rejected for hosted providers and filtered for local Mann', async (t) => {
  const { createServer } = await import('node:http');
  const { createLocalApi } = await import('../src/development/temporary-chat-api.js');
  for (const provider of ['local', 'gemini']) {
    const packets = [];
    const api = createLocalApi({
      env: {},
      logger: () => {},
      retrieval: { count: 0, search: () => [], close() {} },
      model: {
        provider,
        status: async () => ({ tann: true, mann: true, provider }),
        generate: async (req) => {
          packets.push(req.messages);
          return { text: 'Synthetic response.', provider, status: 'complete' };
        },
      },
    });
    const server = createServer((req, res) => api.handle(req, res));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
      server.close();
      api.close();
    });
    const root = 'http://127.0.0.1:' + server.address().port + '/api/dev/ayu/';
    let cookie = '';
    const call = async (path, body) => {
      const r = await fetch(root + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'X-Ayu-Development': '1',
          Cookie: cookie,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      return { status: r.status, data: await r.json() };
    };
    await call('status');
    const session = (await call('sessions', { module: 'mann' })).data;
    const reply = await call('sessions/' + session.id + '/messages', {
      text: 'Hello there',
      externalConsent: true,
      userProfileContext: profile,
    });
    if (provider === 'gemini') {
      assert.equal(reply.status, 200);
      assert.doesNotMatch(
        JSON.stringify(packets),
        /Synthetic Priya|Gastritis|Appendectomy|Penicillin allergy/,
      );
    } else {
      assert.equal(reply.status, 200);
      assert.match(packets[0][0].content, /Synthetic Priya/);
      assert.doesNotMatch(JSON.stringify(packets), /Gastritis|Appendectomy|Penicillin allergy/);
      assert.equal((await call('sessions/' + session.id + '/end', {})).status, 200);
      assert.equal(
        (await call('sessions/' + session.id + '/messages', { text: 'Hi' })).status,
        404,
      );
    }
  }
});

test('hosted opt-in requires adult consent and removes identifiers and Mann clinical fields', async (t) => {
  const hosted = { hosted: true, allowHostedUserInput: true };
  const input = {
    ...profile,
    email: 'private@example.invalid',
    id: 'secret-id',
    conditions: [
      'Asthma',
      'private@example.invalid',
      'Patient ID 123456',
      'address Park Street',
      'passport reference',
    ],
    allergies: ['Penicillin allergy', 'phone +91 9999999999'],
  };
  const tann = permittedUserProfile(input, 'tann', true, hosted);
  assert.equal(tann.name, '');
  assert.deepEqual(tann.conditions, ['Asthma']);
  assert.deepEqual(tann.allergies, ['Penicillin allergy']);
  assert.equal(tann.email, undefined);
  assert.equal(tann.id, undefined);
  const mann = permittedUserProfile(input, 'mann', true, hosted);
  assert.deepEqual(Object.keys(mann).sort(), [
    'age',
    'gender',
    'healthConsent',
    'language',
    'name',
  ]);
  for (const module of ['tann', 'mann'])
    for (const p of [
      { ...input, age: 17 },
      { ...input, age: null },
    ])
      assert.equal(permittedUserProfile(p, module, true, hosted), undefined);
  for (const module of ['tann', 'mann']) {
    assert.equal(
      permittedUserProfile({ ...input, healthConsent: false }, module, true, hosted),
      undefined,
    );
    assert.equal(
      permittedUserProfile(input, module, true, { hosted: true, allowHostedUserInput: false }),
      undefined,
    );
  }
  const { createServer } = await import('node:http');
  const { createLocalApi } = await import('../src/development/temporary-chat-api.js');
  for (const module of ['tann', 'mann']) {
    const packets = [];
    const api = createLocalApi({
      env: { AYU_ALLOW_HOSTED_USER_INPUT: 'true' },
      logger: () => {},
      retrieval: { count: 0, search: () => [], close() {} },
      model: {
        provider: 'gemini',
        status: async () => ({ provider: 'gemini' }),
        generate: async (req) => {
          packets.push(req.messages);
          return { text: 'Synthetic response.', status: 'complete' };
        },
      },
    });
    const server = createServer((req, res) => api.handle(req, res));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
      server.close();
      api.close();
    });
    const root = 'http://127.0.0.1:' + server.address().port + '/api/dev/ayu/';
    let cookie = '';
    const call = async (path, body) => {
      const r = await fetch(root + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'X-Ayu-Development': '1',
          Cookie: cookie,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      return await r.json();
    };
    assert.equal((await call('status')).llm.hostedProfileContext, true);
    const session = await call('sessions', { module });
    for (const p of [input, { ...input, age: 17 }]) {
      const result = await call('sessions/' + session.id + '/messages', {
        text: 'Explain a general health example.',
        externalConsent: true,
        userProfileContext: p,
      });
      assert.equal(result.status, 'complete');
      const messages = JSON.stringify(packets.at(-1));
      assert.doesNotMatch(
        messages,
        /private@example|secret-id|9999999999|Patient ID|Synthetic Priya/,
      );
      if (p.age >= 18) {
        assert.match(
          messages,
          module === 'tann' ? /Authorized User Health Context/ : /User identity context/,
        );
        if (module === 'tann') assert.match(messages, /Penicillin allergy/);
        else assert.doesNotMatch(messages, /Penicillin allergy|Gastritis|Appendectomy/);
      } else
        assert.doesNotMatch(
          packets.at(-1)[0].content,
          /Authorized User Health Context|User identity context/,
        );
    }
  }
});

test('hosted transport independently rejects profile context without gate or adult consent', async () => {
  const { prepareHostedMessages } = await import('../src/ai/hosted-input-policy.js');
  const messages = (p) => [
    { role: 'system', content: 'Synthetic system.' },
    {
      role: 'user',
      content: JSON.stringify({
        message: 'Explain a general health example.',
        context: { userProfileContext: p },
      }),
    },
  ];
  assert.throws(() => prepareHostedMessages('tann', messages(profile)), {
    code: 'private_data_restricted',
  });
  assert.throws(
    () =>
      prepareHostedMessages('tann', messages({ ...profile, healthConsent: false }), {
        allowHostedUserInput: true,
      }),
    { code: 'private_data_restricted' },
  );
  for (const p of [
    { ...profile, age: 17 },
    { ...profile, age: null },
  ])
    assert.throws(
      () => prepareHostedMessages('tann', messages(p), { allowHostedUserInput: true }),
      { code: 'private_data_restricted' },
    );
  const outgoing = prepareHostedMessages('tann', messages(profile), { allowHostedUserInput: true });
  assert.equal(outgoing[1].content, 'Explain a general health example.');
  assert.doesNotMatch(JSON.stringify(outgoing), /Synthetic Priya|Gastritis/);
});

test('adult hosted measurements and family context are bounded and anonymous by default', () => {
  const family = {
    relationship: 'mother',
    name: 'Private relative',
    email: 'hidden@example.invalid',
    age: 64,
    gender: 'Female',
    bmi: 28,
    bmiCategory: 'Overweight',
    conditions: ['Asthma', 'Patient ID 123456'],
    additionalNotes: 'phone 9999999999',
  };
  const result = permittedUserProfile(
    {
      ...profile,
      healthConsent: true,
      heightCm: 165,
      weightKg: 60,
      bmi: 22,
      additionalNotes: 'Named Private person',
      activeSubject: family,
    },
    'tann',
    true,
    { hosted: true, allowHostedUserInput: true },
  );
  assert.equal(result.name, '');
  assert.equal(result.conditions, undefined);
  assert.equal(result.activeSubject.name, undefined);
  assert.equal(result.activeSubject.email, undefined);
  assert.equal(result.activeSubject.additionalNotes, '');
  assert.deepEqual(result.activeSubject.conditions, ['Asthma']);
  assert.equal(
    permittedUserProfile({ ...profile, heightCm: 301 }, 'tann', true, {
      hosted: true,
      allowHostedUserInput: true,
    }),
    undefined,
  );
  const minor = permittedUserProfile(
    { ...profile, activeSubject: { ...family, age: 10 } },
    'tann',
    true,
    { hosted: true, allowHostedUserInput: true },
  );
  assert.equal(minor.activeSubject.conditions, undefined);
  assert.equal(minor.conditions, undefined);
});

test('opening personal triage defers citations; later turns and factual lookups keep evidence', async () => {
  const queries = [];
  const make = () =>
    createConversations({
      store: { profile: async () => ({ kind: 'self', details: { age: 28 } }) },
      medicationLookup: async () => [],
      retrieve: async (_module, query) => {
        queries.push(query);
        return {
          status: 'ready',
          sources: [{ id: 'guide', title: 'Synthetic guide', excerpt: 'Synthetic reference.' }],
        };
      },
      generate: async () => ({
        text: 'A fever can accompany common infections. Have you noticed a cough? [ref:guide]',
        status: 'complete',
      }),
    });
  const service = make();
  const session = await service.start('test', {
    module: 'tann',
    mode: 'temporary',
    profileId: 'local',
  });
  const first = await service.send(
    'test',
    session.id,
    { text: 'My mother has a mild cough and fever.' },
    {},
    {},
  );
  assert.equal(first.evidence, undefined);
  assert.doesNotMatch(first.text, /ref:/);
  assert.deepEqual(queries, []);
  const next = await service.send(
    'test',
    session.id,
    { text: 'Yes, for 3 days and mild fever.' },
    {},
    {},
  );
  assert.deepEqual(next.evidence.citedIds, ['guide']);
  assert.equal(
    queries.at(-1),
    'My mother has a mild cough and fever. Yes, for 3 days and mild fever.',
  );
  const factual = make();
  const other = await factual.start('test', {
    module: 'tann',
    mode: 'temporary',
    profileId: 'local',
  });
  const answer = await factual.send('test', other.id, { text: 'What is a fever?' }, {}, {});
  assert.deepEqual(answer.evidence.citedIds, ['guide']);
  for (const text of [
    'I have high fever, severe headache behind my eyes, and body pain for 4 days, could it be dengue?',
    'I have fever for 4 days.',
    'I have severe headache.',
  ]) {
    const detailed = make();
    const { id } = await detailed.start('test', {
      module: 'tann',
      mode: 'temporary',
      profileId: 'local',
    });
    const reply = await detailed.send('test', id, { text }, {}, {});
    assert.equal(queries.at(-1), text);
    assert.deepEqual(reply.evidence.citedIds, ['guide']);
  }
});

test('short triage answers carry the previous symptom even after a cited reply', async () => {
  const queries = [];
  const service = createConversations({
    store: { profile: async () => ({ kind: 'self', details: { age: 28 } }) },
    medicationLookup: async () => [],
    retrieve: async (_module, query) => {
      queries.push(query);
      return { status: 'ready', sources: [{ id: 'guide', title: 'Fixture', excerpt: 'Fixture' }] };
    },
    generate: async () => ({
      text: 'Fever can accompany an infection. What is your temperature? [ref:guide]',
      status: 'complete',
    }),
  });
  const opening = 'I have had a fever for 2 days.';
  for (const [text, carry] of [
    ['102 F, started yesterday', true],
    ['The fever reached 102 F', false],
    ['New topic: tell me about hydration', false],
    ['A '.repeat(91).trim(), false],
  ]) {
    const { id } = await service.start('test', {
      module: 'tann',
      mode: 'temporary',
      profileId: 'local',
    });
    const first = await service.send('test', id, { text: opening }, {}, {});
    assert.deepEqual(first.evidence.citedIds, ['guide']);
    await service.send('test', id, { text }, {}, {});
    assert.equal(queries.at(-1), carry ? opening + ' ' + text : text);
  }
});

test('the prompt says whose details these are and asks for every relevant warning', () => {
  const prompt = (userProfileContext) =>
    buildMessages({
      module: 'tann',
      language: 'en',
      history: [],
      text: 'Can I take Combiflam?',
      context: { userProfileContext },
      maxBytes: 20000,
      allowUserProfileContext: true,
    })[0].content;
  const own = prompt({ age: 35, conditions: ['Asthma', 'Gastritis'] });
  assert.match(own, /about the user themself/);
  assert.match(own, /name each one that matters, not only the first/);
  const relative = prompt({ age: 35, activeSubject: { relationship: 'Father', age: 72 } });
  assert.match(relative, /This message is about activeSubject/);
  assert.doesNotMatch(relative, /about the user themself/);
});

test('a child’s health details need a parent’s permission and never carry an adult BMI', () => {
  const son = {
    relationship: 'Son',
    age: 0,
    ageMonths: 2,
    gender: 'Male',
    allergies: ['Penicillin allergy'],
    weightKg: 5,
    bmi: 15,
    bmiCategory: 'Underweight',
  };
  for (const options of [undefined, { hosted: true, allowHostedUserInput: true }]) {
    const about = (activeSubject) =>
      permittedUserProfile({ ...profile, activeSubject }, 'tann', true, options).activeSubject;
    const who = { relationship: 'Son', age: 0, ageMonths: 2, gender: 'Male' };
    assert.deepEqual(about(son), who);
    const allowed = about({ ...son, guardianConsent: true });
    assert.deepEqual(allowed.allergies, ['Penicillin allergy']);
    assert.equal(allowed.weightKg, 5);
    assert.equal('bmi' in allowed || 'bmiCategory' in allowed, false);
    // Permission cannot stand in for an age nobody filled in.
    assert.equal(about({ ...son, age: null, guardianConsent: true }).allergies, undefined);
  }
  const prompt = (activeSubject) =>
    JSON.stringify(
      buildMessages({
        module: 'tann',
        history: [],
        maxBytes: 20000,
        text: 'fever',
        language: 'en',
        allowUserProfileContext: true,
        context: { userProfileContext: { age: 30, activeSubject } },
      }),
    );
  assert.match(prompt(son), /needs a doctor urgently/);
  assert.match(prompt({ ...son, ageMonths: undefined }), /ask the age in months/);
  assert.match(prompt({ ...son, age: 9 }), /They are a child/);
  assert.doesNotMatch(prompt({ ...son, age: 60 }), /They are a child/);
});
