// Defines the browser client for the regular backend API.
// It sends account requests and exposes shared data types to the screens.

export type Module = 'tann' | 'mann';
export type Persona = 'masculine' | 'feminine';
export type Language =
  | 'auto'
  | 'en'
  | 'hi'
  | 'hinglish'
  | 'hi-Latn'
  | 'od'
  | 'bn'
  | 'ta'
  | 'te'
  | 'mr'
  | 'gu'
  | 'kn'
  | 'ml'
  | 'pa';
export type Mode = 'temporary' | 'normal';
export type PrivateValue = 'unknown' | 'not_applicable' | 'prefer_not_to_say' | null;
export interface Fact {
  value: string;
  date?: string;
}
export interface Measurement {
  value: number;
  date?: string;
}
export interface Details {
  name?: string | null;
  relationship?: string | null;
  age?: number | PrivateValue;
  dateOfBirth?: string | null;
  genderIdentity?: string | null;
  sexRelatedInfo?: string | null;
  height?: Measurement | PrivateValue;
  weight?: Measurement | PrivateValue;
  conditions?: Fact[] | PrivateValue;
  allergies?: Fact[] | PrivateValue;
  medications?: Fact[] | PrivateValue;
  surgeries?: Fact[] | PrivateValue;
  history?: Fact[] | PrivateValue;
}
export interface Authorization {
  granted: boolean;
  basis: 'adult_permission' | 'legal_guardian';
  source?: string;
  at?: string;
}
export interface Profile {
  id: string;
  kind: 'self' | 'adult' | 'minor';
  details: Details;
  authorization: Authorization | null;
}
export interface Settings {
  language: Language;
  voice: string | null;
  formOfAddress: string | null;
  selfExpression: string | null;
  memoryEnabled: boolean;
  crossModuleContextEnabled: boolean;
  tannProfileEnabled: boolean;
  mannProfileEnabled: boolean;
}
export interface Session {
  id: string;
  module: Module;
  profileId: string;
  mode: Mode;
  expiresAt: string;
  /** Only for people without an account: how many messages they may still send. */
  guest?: { limit: number; left: number };
}
export interface Citation {
  id: string;
  title: string;
  publisher: string;
  url: string;
  section?: string | null;
  excerpt: string;
  /** Attribution or licence note supplied with the source. */
  rights?: string | null;
  page?: number;
  kind?: string;
  documentId?: string;
}
export interface ReplyExplainability {
  hasSupportingContext?: boolean;
  lookedAt?: string[];
  visionScreening?: {
    model: string;
    inferenceMs: number;
    classCount?: number;
    topPredictions: {
      domain: string;
      condition: string;
      displayLabel?: string;
      confidence: number;
    }[];
  };
  mode:
    | 'triage_clarification'
    | 'medicine_guide'
    | 'evidence_grounded'
    | 'general_education'
    | 'support_grounded';
  languageLabel: string;
  featureImportance: { factor: string; detail: string }[];
  safetyChecks: { rule: string; status: 'Passed' | 'Active' | 'Enforced' }[];
  evidence: {
    id: string;
    title: string;
    publisher?: string;
    page?: number;
    section?: string;
    rights?: string;
    excerpt: string;
    matchPercent: number;
  }[];
  counterfactual: string;
}
export interface LabMarker {
  name: string;
  value: string;
  referenceRange: string;
  status: 'normal' | 'borderline' | 'out_of_range' | 'info';
  plainMeaning: string;
}
/** A live step while AyuTann prepares a reply, reported by the server as it happens. */
export interface ReplyProgress {
  stage: 'understanding' | 'searching' | 'found' | 'writing';
  count?: number;
  publishers?: string[];
}
export interface Reply {
  /** Free messages left for someone without an account. */
  guestLeft?: number;
  /** How soon to get care, for AyuTann symptom replies: at home, see a doctor soon, or now. */
  urgency?: 'home' | 'soon' | 'now';
  /** Short answers the user can tap instead of typing, for AyuTann's newest question. */
  choices?: string[];
  /** AyuMann body-language label for the 3D figure (see features/avatar/avatar-signal.ts). */
  gesture?: string;
  /** How a voice reply should be performed: its words with sound marks, and its feeling. */
  speech?: { text: string; feeling: string };
  labMarkers?: LabMarker[];
  explainability?: ReplyExplainability;
  text: string;
  model?: string | null;
  status: 'complete' | 'truncated' | 'safety_response';
  language: string;
  safety?: { level: string; flags: string[]; reason?: string };
  citations?: Citation[];
  evidence?: {
    status: 'retrieved' | 'no_match' | 'unavailable';
    sources: Citation[];
    citedIds?: string[];
  };
}
export interface Medicine {
  id: number | string;
  name: string;
  genericName: string;
  uses: string;
  sideEffects: string[];
  precautions: string;
  urgentSigns: string[];
  sourceUrl: string;
  status?:
    | 'reviewed-summary'
    | 'label-excerpt'
    | 'source-grounded-summary'
    | 'ingredient-references'
    | 'guide-unavailable'
    | 'catalog-summary';
  activeIngredients?: string[];
  howToTake?: string;
  habitForming?: boolean;
  therapeuticCategory?: string;
  verifiedSubstitutes?: string[];
  imageUrl?: string;
  strengthNote?: string;
  prescriptionStatus?: string;
  prescriptionCategory?: 'prescription' | 'common-otc' | 'unverified';
  drugRegistryUrl?: string;
  regulatoryNote?: string;
  catalogComposition?: string;
  guideCoverage?: string;
  compositionSubtitle?: string;
  brandExamples?: string[];
  availableForms?: string[];
  catalogName?: string;
  searchTerm?: string;
  availableStrengths?: string[];
  formulations?: { composition: string; form: string }[];
}
export interface ApprovedRecord {
  id: string;
  module: Module;
  content: string;
  share: boolean;
  created_at: string;
}
export type RecordPath = 'memories' | 'summaries';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
type GetToken = (force?: boolean) => Promise<string | null>;
type Options = {
  method?: 'POST' | 'PATCH' | 'DELETE';
  data?: unknown;
  signal?: AbortSignal;
};

const signInRequired = 'ayu-sign-in-required';
/** Tells the app that the server no longer recognises this person, so it can lock the screen. */
export const reportSignedOut = () => window.dispatchEvent(new Event(signInRequired));
export function onSignedOut(run: () => void) {
  window.addEventListener(signInRequired, run);
  return () => window.removeEventListener(signInRequired, run);
}

async function request<T>(path: string, options: Options = {}, token?: string): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (options.data !== undefined) headers.set('Content-Type', 'application/json');
  try {
    const response = await fetch(path, {
      method: options.method || 'GET',
      headers,
      cache: 'no-store',
      redirect: 'error',
      signal: options.signal,
      body: options.data === undefined ? undefined : JSON.stringify(options.data),
    });
    const payload = await response.json().catch(() => undefined);
    if (!response.ok) {
      const detail = payload?.error;
      if (detail?.code === 'sign_in_required') reportSignedOut();
      throw new ApiError(
        response.status,
        detail?.code ?? 'request_failed',
        detail?.message ??
          (typeof detail === 'string'
            ? detail
            : 'AyuMitra could not complete this request. Try again.'),
      );
    }
    if (payload === undefined)
      throw new ApiError(
        502,
        'invalid_response',
        'AyuMitra received an unexpected response. Try again.',
      );
    return payload as T;
  } catch (error) {
    if (error instanceof ApiError || options.signal?.aborted) throw error;
    throw new ApiError(
      0,
      'connection',
      'Could not reach AyuMitra. Check your connection and try again.',
    );
  }
}

// Create a browser API client that gets a token for requests and reports when sign-in expires.
export function createAyuClient(getToken: GetToken, sessionExpired: () => void) {
  let queue: Promise<unknown> = Promise.resolve();
  let accountEpoch = 0;
  async function protectedRequest<T>(path: string, options?: Options) {
    const abort = options?.signal;
    const epoch = accountEpoch;
    const checkAccount = () => {
      if (epoch !== accountEpoch)
        throw new ApiError(401, 'account_changed', 'The signed-in account changed.');
    };
    const task = queue.then(async () => {
      abort?.throwIfAborted();
      checkAccount();
      const token = await getToken();
      checkAccount();
      if (!token) {
        sessionExpired();
        throw new ApiError(401, 'unauthenticated', 'Please sign in to continue.');
      }
      try {
        const result = await request<T>('/api/v1/' + path, options, token);
        checkAccount();
        return result;
      } catch (error) {
        checkAccount();
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        checkAccount();
        const refreshed = await getToken(true);
        checkAccount();
        if (refreshed && refreshed !== token) {
          try {
            const result = await request<T>('/api/v1/' + path, options, refreshed);
            checkAccount();
            return result;
          } catch (retry) {
            checkAccount();
            if (!(retry instanceof ApiError) || retry.status !== 401) throw retry;
          }
        }
        sessionExpired();
        throw new ApiError(
          401,
          'unauthenticated',
          'Your sign-in session expired. Sign in to continue.',
        );
      }
    });
    queue = task.catch(() => {});
    return task;
  }
  return {
    reset: () => {
      accountEpoch += 1;
    },
    settings: () => protectedRequest<Settings>('settings'),
    updateSettings: (patch: Partial<Settings>) =>
      protectedRequest<Settings>('settings', { method: 'PATCH', data: patch }),
    profiles: () => protectedRequest<{ profiles: Profile[] }>('profiles'),
    updateProfile: (
      id: string,
      data: {
        details?: Details;
        authorization?: Pick<Authorization, 'granted' | 'basis'>;
      },
    ) => protectedRequest<Profile>('profiles/' + id, { method: 'PATCH', data }),
    addProfile: (data: {
      kind: 'adult' | 'minor';
      details: Details;
      authorization?: Pick<Authorization, 'granted' | 'basis'>;
    }) => protectedRequest<Profile>('profiles', { method: 'POST', data }),
    deleteProfile: (id: string) =>
      protectedRequest<{ status: 'deleted' }>('profiles/' + id, { method: 'DELETE' }),
    deleteAccount: () => protectedRequest<{ status: 'deleted' }>('me', { method: 'DELETE' }),
    startSession: (data: { module: Module; profileId: string; mode: Mode }) =>
      protectedRequest<Session>('sessions', { method: 'POST', data }),
    sendMessage: (id: string, text: string, useSavedContext: boolean, signal: AbortSignal) =>
      protectedRequest<Reply>('sessions/' + id + '/messages', {
        method: 'POST',
        data: { text, useSavedContext },
        signal,
      }),
    endSession: (id: string) =>
      protectedRequest<{ status: 'ended' }>('sessions/' + id + '/end', {
        method: 'POST',
        data: {},
      }),
    records: (kind: RecordPath, profileId: string, after?: string) =>
      protectedRequest<{ items: ApprovedRecord[]; next: string | null }>(
        kind + '?' + new URLSearchParams({ profileId, ...(after ? { after } : {}) }),
      ),
    deleteRecord: (kind: RecordPath, id: string) =>
      protectedRequest<{ status: 'deleted' }>(kind + '/' + id, { method: 'DELETE' }),
    saveRecord: (
      kind: RecordPath,
      id: string | null,
      data: { content: string; share: boolean; profileId?: string; module?: Module },
    ) =>
      protectedRequest<ApprovedRecord>(kind + (id ? '/' + id : ''), {
        method: id ? 'PATCH' : 'POST',
        data: { ...data, approved: true },
      }),
  };
}
export type AyuClient = ReturnType<typeof createAyuClient>;

type MedicineSearchResponse = {
  results: Medicine[];
  source?: string;
  didYouMean?: string[];
};
const medicineResponses = new Map<string, { until: number; response: MedicineSearchResponse }>();
async function searchMedicines(q: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const text = q.trim();
  const cached = medicineResponses.get(text);
  medicineResponses.delete(text);
  if (cached && cached.until > Date.now()) {
    medicineResponses.set(text, cached);
    return cached.response;
  }
  const response = await request<MedicineSearchResponse>(
    '/api/medicines/search?' + new URLSearchParams({ q: text }),
    { signal },
  );
  signal.throwIfAborted();
  if (response.results.length) {
    medicineResponses.set(text, { until: Date.now() + 60_000, response });
    if (medicineResponses.size > 64)
      medicineResponses.delete(medicineResponses.keys().next().value!);
  }
  return response;
}

/** One generic medicine (an active-ingredient combination) with its brands and guidance. */
export interface GenericWarning {
  verdict: string;
  note?: string;
}
export interface GenericMedicine {
  key: string;
  name: string;
  ingredients: string[];
  category: string | null;
  uses: string[];
  howItWorks: string | null;
  howToTake: string[];
  foodTiming: 'with or without food' | 'before food' | 'after food' | 'with food' | null;
  foodNote: string | null;
  sideEffects: string[];
  seriousSigns: string | null;
  warnings: Partial<
    Record<
      | 'pregnancy'
      | 'breastfeeding'
      | 'driving'
      | 'alcohol'
      | 'kidney'
      | 'liver'
      | 'heart'
      | 'children'
      | 'elderly',
      GenericWarning
    >
  >;
  strengths: { strength: string; form: string | null; brandCount: number }[];
  forms: string[];
  habitForming: boolean;
  brandCount: number;
  brands: {
    name: string;
    strength?: string | null;
    form?: string | null;
    maker?: string | null;
    image?: string | null;
  }[];
  imageUrl: string | null;
  sources: string[];
  reviewed?: {
    uses: string | null;
    precautions: string | null;
    urgentSigns: string | null;
    sourceUrl: string | null;
    drugRegistryUrl: string | null;
  };
}
export interface GenericSuggestion {
  key: string;
  name: string;
  category: string | null;
  brandCount: number;
  matchedBrand?: string;
}

export const publicApi = {
  medicines: searchMedicines,
  /** Up to six suggestions, one per generic medicine; `hint` explains an empty result. */
  suggestMedicines: (q: string, signal?: AbortSignal) =>
    request<{ results: GenericSuggestion[]; fuzzy: boolean; hint?: string }>(
      '/api/medicines/suggest?' + new URLSearchParams({ q: q.trim() }),
      { signal },
    ),
  genericMedicine: (key: string, signal?: AbortSignal) =>
    request<{ medicine: GenericMedicine }>(
      '/api/medicines/generic?' + new URLSearchParams({ key }),
      { signal },
    ),
  everydayMedicines: (signal?: AbortSignal) =>
    request<{
      groups: { title: string; items: { key: string; name: string; brandCount: number }[] }[];
    }>('/api/medicines/everyday', { signal }),
  emergency: (language: Language = 'en', signal?: AbortSignal) =>
    request<{ text: string }>('/api/v1/emergency-guidance?' + new URLSearchParams({ language }), {
      signal,
    }),
};
export const modules = { tann: 'AyuTann', mann: 'AyuMann' };
export const languages: Record<Language, string> = {
  auto: 'Match my messages',
  en: 'English',
  hi: 'हिन्दी · Hindi',
  hinglish: 'Hinglish',
  'hi-Latn': 'Hindi in Latin script',
  od: 'ଓଡ଼ିଆ · Odia',
  bn: 'বাংলা · Bengali',
  ta: 'தமிழ் · Tamil',
  te: 'తెలుగు · Telugu',
  mr: 'मराठी · Marathi',
  gu: 'ગુજરાતી · Gujarati',
  kn: 'ಕನ್ನಡ · Kannada',
  ml: 'മലയാളം · Malayalam',
  pa: 'ਪੰਜਾਬੀ · Punjabi',
};

export function errorText(error: unknown) {
  if (error instanceof ApiError && error.code === 'generation_disabled') {
    return 'AI conversation is currently unavailable. Ayu can still display safety guidance from the service.';
  }
  if (error instanceof ApiError && error.code === 'account_busy')
    return 'Another request is finishing. Wait a moment and try again.';
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}
