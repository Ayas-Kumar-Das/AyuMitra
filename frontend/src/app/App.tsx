// Connects the landing pages, chats, Medicines page and profile screens into one website. It
// opens AyuTann or AyuMann and chooses the chat connection that matches the current mode.

import { setPreferredGender, usePreferredGender } from '../features/voice/preferred-gender';
/** Connects the AyuTann and AyuMann landing scenes to navigation, chat, voice,
 * profiles and development test panels.
 */

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppErrorBoundary } from '../components/AppErrorBoundary';
import { isBrowserSttSupported, isBrowserTtsSupported } from '../services/browserSpeech';
import { primeLiveAudio } from '../services/audio-devices';
import { CleanTooltipLayer } from '../components/CleanTooltip';
import { Header, moduleRoutes } from '../components/Header';
import { MobileTabBar } from '../components/MobileTabBar';
import { Hero } from '../landing/Hero';
import {
  createAyuClient,
  errorText,
  type Language,
  type Module,
  type Persona,
  type Profile,
  type Settings,
  onSignedOut,
} from '../services/api';
import { authAvailable, getAuth, getToken, restoreIdentity, type Identity } from '../services/auth';
import { AuthDialog } from '../features/auth/AuthDialog';
import { ChatDialog } from '../features/chat/ChatDialog';
import { isComplete } from '../features/profile/ProfileEditor';
import { HistoryDialog, InfoDialog, UrgentDialog } from '../features/info/InfoDialogs';
import { useConversation } from '../features/chat/useConversation';
import { useAvailability, useStored } from './preferences';
import type { MotionPreference } from '../features/profile/ProfilePage';
import {
  createLocalConversationClient,
  localStatus,
  type LocalStatus,
} from '../services/temporaryChatClient';

import { LocalProfilePage, LocalSignIn, LocalOnboarding } from '../features/profile/LocalProfile';
import {
  adult,
  readActiveLocalProfile,
  setLocalSignedIn,
  saveLocalProfile,
  clearLocalChats,
  deleteLocalAccount,
  saveLocalThread,
  saveAccountProfile,
  readDeviceProfile,
  readDeviceChats,
  forgetDeviceData,
  clinicalPayload,
  type LocalProfile,
} from '../features/profile/local-profile-store';
import { chatSubject, type ChatSubject } from '../features/profile/chat-subject';
import { accountApi, accountsOn, type LeavingReason, type Member } from '../services/accountClient';
import type { SignInRequest } from '../features/account/AccountPage';
import {
  closeVault,
  finishSaving,
  onVaultChange,
  openVault,
} from '../features/account/account-vault';
import {
  clearMemory,
  memoryIsOn,
  noteFinishedChats,
  openMemory,
} from '../features/account/memory-notes';

const MedicinesPage = lazy(() => import('../features/medicines/MedicinesPage'));
const ProfilePage = lazy(() =>
  import('../features/profile/ProfilePage').then((module) => ({
    default: module.ProfilePage,
  })),
);
const AccountPage = lazy(() =>
  import('../features/account/AccountPage').then((module) => ({ default: module.AccountPage })),
);
const ProfileInvite = lazy(() =>
  import('../features/account/ProfileInvite').then((module) => ({
    default: module.ProfileInvite,
  })),
);
/** Changing this key tells other open tabs that somebody signed in or out. */
const accountTabKey = 'ayu-account-changed';
const SpeechTest = import.meta.env.DEV ? lazy(() => import('../features/speech/SpeechTest')) : null;
const KnowledgeTest = import.meta.env.DEV
  ? lazy(() => import('../features/developer/KnowledgeTest'))
  : null;
const previewDemo = import.meta.env.VITE_AYU_PREVIEW_DEMO === 'true';
const anonymousLocal =
  previewDemo ||
  (import.meta.env.DEV &&
    import.meta.env.VITE_AYU_LOCAL_CONVERSATION === 'true' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname));
type Overlay =
  'auth' | 'chat' | 'history' | 'about' | 'terms' | 'privacy' | 'faq' | 'urgent' | null;

function AppContent() {
  const { pathname, search, hash, state: locationState } = useLocation();
  const navigate = useNavigate();
  const speechOpen = Boolean(
    SpeechTest &&
    ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) &&
    new URLSearchParams(search).get('speech-test') === '1',
  );
  const knowledgeOpen =
    !previewDemo &&
    anonymousLocal &&
    !speechOpen &&
    new URLSearchParams(search).get('knowledge-test') === '1';
  function closeTest(parameter: string) {
    const params = new URLSearchParams(search);
    params.delete(parameter);
    navigate({ pathname, search: params.toString(), hash }, { replace: true });
  }
  // Direct links to the policies, needed for Google sign-in: the front page with the text open.
  const policy = pathname === '/privacy' ? 'privacy' : pathname === '/terms' ? 'terms' : null;
  const active: Module | null =
    pathname === '/' || policy ? 'tann' : pathname === '/ayumann' ? 'mann' : null;
  const [last, setLast] = useState<Module>(active ?? 'tann');
  const persona: Persona = usePreferredGender() === 'female' ? 'feminine' : 'masculine';
  // There is no reply-language setting: each reply follows the language and script of the
  // message it answers, so people can switch freely mid-conversation.
  const language: Language = 'auto';
  const [motion, setMotion] = useStored<MotionPreference>('ayu-motion', 'system', [
    'system',
    'off',
  ]);
  const { online, pageVisible, reducedMotion } = useAvailability();
  const enabled = motion !== 'off' && !reducedMotion;
  const [overlay, setOverlay] = useState<Overlay>(null);
  const overlayRef = useRef<Overlay>(null);
  const previous = useRef<Overlay>(null);
  const intended = useRef<Module | null>(null);
  const returnTo = useRef<Overlay>(null);
  const resumeAfterProfile = useRef<Module | null>(null);
  const [chatModule, setChatModule] = useState<Module>(last);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const owner = useRef<string | null>(null);
  const introPlayed = useRef(false);
  const [locked, setLocked] = useState(false);
  const [checking, setChecking] = useState(authAvailable && !anonymousLocal);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [notice, setNotice] = useState('');
  const [externalConsent, setExternalConsent] = useState(anonymousLocal);
  const [localProfile, setLocalProfile] = useState<LocalProfile | null>(() =>
    anonymousLocal ? readActiveLocalProfile() : null,
  );
  const [onboarding, setOnboarding] = useState(false);
  // With accounts on: undefined while checking, null when nobody is signed in.
  const [member, setMember] = useState<Member | null | undefined>(accountsOn ? undefined : null);
  const [accountProblem, setAccountProblem] = useState('');
  const [, refreshChats] = useState(0);
  const memberReady = Boolean(member?.ready && localProfile?.onboarded && adult(localProfile));
  const [temporary, setTemporary] = useState(false);
  const temporaryRef = useRef(temporary);
  temporaryRef.current = temporary;
  const profileRef = useRef(localProfile);
  profileRef.current = localProfile;
  const remoteRef = useRef(true);
  const hostedProfileRef = useRef(false);
  const [local, setLocal] = useState<LocalStatus | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [revision, setRevision] = useState(0);
  const signedIn = Boolean(identity && !locked);

  const open = useCallback((value: Overlay) => {
    overlayRef.current = value;
    setOverlay(value);
  }, []);
  const localOpenRequest = useRef(0);
  const [chatStartupError, setChatStartupError] = useState('');
  const dismiss = () => {
    localOpenRequest.current++;
    if (
      anonymousLocal &&
      overlayRef.current === 'chat' &&
      (temporary || (localProfile && !localProfile.historyConsent))
    ) {
      const target = chatModule === 'tann' ? tannLocal : mannLocal;
      target.stopWaiting();
      if (target.session) void localClient.endSession(target.session.id).catch(() => {});
      target.clear();
    }
    open(null);
  };
  const api = useMemo(
    () =>
      createAyuClient(
        (force) => getToken(owner.current, force),
        () => {
          if (overlayRef.current !== 'auth') returnTo.current = overlayRef.current;
          setLocked(true);
          open('auth');
        },
      ),
    [open],
  );
  const accountConversation = useConversation(api);
  remoteRef.current = local?.llm.provider !== 'local';
  hostedProfileRef.current =
    local?.llm.provider === 'gemini' && local.llm.hostedProfileContext === true;
  const familySubjects = useRef(new Map<string, ChatSubject>());
  const localClient = useMemo(
    () =>
      createLocalConversationClient((module, text, sessionId) => {
        const profile = profileRef.current;
        if (!profile) return {};
        if (!adult(profile)) return { minorMode: true };
        const useNotes = !temporaryRef.current && memoryIsOn();
        if (module !== 'tann') return { useNotes };
        const known = familySubjects.current.get(sessionId || '');
        const about = chatSubject(profile, text || '', known);
        if (sessionId) familySubjects.current.set(sessionId, about);
        const notes = { useNotes, aboutOther: about !== 'self' };
        if ((remoteRef.current && !hostedProfileRef.current) || !profile.healthConsent)
          return notes;
        const subject =
          typeof about === 'object'
            ? profile.familyMembers.find((m) => m.id === about.memberId)
            : undefined;
        // Someone who is not saved gets no health details, never the account owner's.
        if (about !== 'self' && !subject) return { ...notes, minorMode: false };
        return {
          ...notes,
          minorMode: false,
          userProfileContext: {
            ...clinicalPayload(profile),
            healthConsent: profile.healthConsent,
            language: profile.language,
            ...(subject
              ? {
                  activeSubject: {
                    relationship: subject.relationship,
                    ...clinicalPayload(subject),
                  },
                }
              : {}),
          },
        };
      }),
    [],
  );
  const tannLocal = useConversation(localClient, true);
  const mannLocal = useConversation(localClient, true);
  const conversation = anonymousLocal
    ? chatModule === 'tann'
      ? tannLocal
      : mannLocal
    : accountConversation;
  const { clear: clearConversation } = conversation;

  useEffect(() => {
    if (active) setLast(active);
  }, [active]);
  useEffect(() => {
    if (!anonymousLocal || temporary || !localProfile?.historyConsent || !adult(localProfile))
      return;
    try {
      for (const thread of [tannLocal, mannLocal])
        if (thread.session && thread.turns.length && !thread.restartRequired)
          if (
            !saveLocalThread(localProfile, {
              id: thread.archiveId ?? thread.session.id,
              module: thread.session.module,
              updatedAt: Date.now(),
              messages: thread.turns.flatMap((turn) => [
                {
                  role: 'user' as const,
                  text: turn.text,
                  thumbnails: turn.thumbnails,
                  documents: turn.documents,
                },
                {
                  role: 'assistant' as const,
                  text: turn.reply.text,
                  citationIds: turn.reply.evidence?.citedIds ?? [],
                },
              ]),
            })
          )
            throw new Error('Unable to save chat history');
    } catch {
      setNotice(
        'This chat could not be saved locally. Browser storage may be full. Export or clear older data.',
      );
    }
  }, [tannLocal.turns, mannLocal.turns, temporary, localProfile]);
  // Synchronize revocation/deletion across tabs without writing to account APIs.
  useEffect(() => {
    if (!anonymousLocal || accountsOn) return;
    const sync = (event: StorageEvent) => {
      if (
        event.key === 'ayu-local-profile-v1' ||
        event.key === 'ayu-local-signed-in-v1' ||
        event.key === null
      ) {
        setLocalProfile(readActiveLocalProfile());
        for (const target of [tannLocal, mannLocal]) {
          target.stopWaiting();
          if (target.session) void localClient.endSession(target.session.id).catch(() => {});
          target.clear();
        }
        setTemporary(true);
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [tannLocal.clear, mannLocal.clear, tannLocal.session, mannLocal.session, localClient]);
  function acceptLocal(p: LocalProfile) {
    try {
      const saved = saveLocalProfile(p);
      setLocalSignedIn(true);
      setLocalProfile(saved);
      tannLocal.stopWaiting();
      mannLocal.stopWaiting();
      if (tannLocal.session) void localClient.endSession(tannLocal.session.id).catch(() => {});
      if (mannLocal.session) void localClient.endSession(mannLocal.session.id).catch(() => {});
      tannLocal.clear();
      mannLocal.clear();
      setTemporary(!saved.historyConsent);
      open(null);
      setOnboarding(!saved.onboarded);
    } catch {
      setNotice('Browser storage is unavailable. Enable local storage to save a test profile.');
    }
  }
  /** Loads the saved profile and chats of the person who just signed in. */
  async function openMember(next: Member) {
    const saved = await openVault(next.id);
    void openMemory();
    setMember(next);
    setLocalProfile(readActiveLocalProfile());
    return Boolean(saved?.onboarded);
  }
  function tellOtherTabs() {
    try {
      localStorage.setItem(accountTabKey, crypto.randomUUID());
    } catch {
      /* Other tabs still find out from the server on their next request. */
    }
  }
  /** Clears everything personal from the screen and from memory. */
  function lockMember() {
    closeVault();
    clearMemory();
    clearLocalHistory();
    familySubjects.current.clear();
    profileRef.current = null;
    setLocalProfile(null);
    setMember(null);
    setTemporary(false);
    open(null);
  }
  const lockRef = useRef(lockMember);
  lockRef.current = lockMember;
  const checkMember = useCallback(async () => {
    setAccountProblem('');
    try {
      const { user } = await accountApi.me();
      if (user?.ready) await openMember(user);
      else setMember(null);
    } catch (error) {
      setAccountProblem(errorText(error));
    }
    // openMember only uses stable setters.
  }, []);
  useEffect(() => {
    if (!accountsOn) return;
    onVaultChange((problem) => {
      refreshChats((count) => count + 1);
      if (problem) setNotice(problem);
    });
    void checkMember();
    const stopWatching = onSignedOut(() => {
      // Signing in with a wrong password also answers "not signed in"; only lock a signed-in tab.
      if (!memberRef.current) return;
      lockRef.current();
      setNotice('Please sign in again.');
      navigate('/sign-in');
    });
    const otherTab = (event: StorageEvent) => {
      if (event.key === accountTabKey) window.location.reload();
    };
    window.addEventListener('storage', otherTab);
    return () => {
      stopWatching();
      window.removeEventListener('storage', otherTab);
    };
  }, [checkMember]);
  async function finishMember(profile: LocalProfile, moveChats: boolean) {
    const chats = moveChats ? readDeviceChats() : [];
    const saved = await saveAccountProfile(profile);
    for (const chat of chats) saveLocalThread(saved, chat);
    // The browser's own copy goes only after every chat has safely arrived.
    if (moveChats) {
      if (!(await finishSaving()))
        throw new Error('Some chats could not be moved yet. Please try again.');
      forgetDeviceData();
    }
    setLocalProfile(saved);
    profileRef.current = saved;
  }
  // Closing a chat, or moving to the other assistant, is when its notes are written.
  useEffect(() => {
    if (accountsOn && overlay === 'chat') return () => void noteFinishedChats();
  }, [overlay, chatModule]);
  function leaveForFrontPage(message: string) {
    navigate('/', { replace: true });
    lockMember();
    tellOtherTabs();
    setNotice(message);
  }
  async function signOutMember() {
    if (!(await finishSaving()))
      throw new Error('Your latest messages are not saved yet. Check your internet and try again.');
    await accountApi.signOut();
    leaveForFrontPage('You are signed out.');
  }
  async function deleteMember(reasons: LeavingReason[], note: string) {
    await accountApi.deleteEverything(reasons, note);
    leaveForFrontPage('Your account and all your data are deleted.');
  }
  const memberRef = useRef(member);
  memberRef.current = member;
  /** Someone without an account: may try a few typed messages, but not voice. */
  const isGuest = accountsOn && member === null && !accountProblem;
  /** Sends people who still need to sign in to that page, then back to what they wanted. */
  function needsMember(wanted: Module, voice: boolean) {
    if (!accountsOn || memberReady || (isGuest && !voice)) return false;
    if (member === undefined && !accountProblem) {
      setNotice('One moment, checking your sign-in…');
      return true;
    }
    navigate('/sign-in', { state: { chat: wanted, voice } satisfies SignInRequest });
    return true;
  }
  function leaveGuestChat(request: SignInRequest) {
    dismiss();
    navigate('/sign-in', { state: { chat: chatModule, ...request } satisfies SignInRequest });
  }
  /** A guest chat was never meant to be kept, and it cannot continue inside an account. */
  function forgetGuestChats() {
    for (const thread of [tannLocal, mannLocal]) thread.clear();
  }
  function clearLocalHistory() {
    clearLocalChats();
    tannLocal.stopWaiting();
    mannLocal.stopWaiting();
    if (tannLocal.session) void localClient.endSession(tannLocal.session.id).catch(() => {});
    if (mannLocal.session) void localClient.endSession(mannLocal.session.id).catch(() => {});
    tannLocal.clear();
    mannLocal.clear();
  }
  function removeLocal() {
    clearLocalHistory();
    deleteLocalAccount();
    setLocalProfile(null);
    setTemporary(true);
    setOnboarding(false);
    open(null);
  }
  async function changeTemporary(value: boolean) {
    if (!local) return;
    const target = chatModule === 'tann' ? tannLocal : mannLocal;
    const other = chatModule === 'tann' ? mannLocal : tannLocal;
    const request = localOpenRequest.current;
    if (
      !(await target.start(chatModule, local.profile.id, 'temporary', false, true)) ||
      request !== localOpenRequest.current
    )
      return;
    // Switch the storage policy only after the fresh session has replaced the old turns.
    for (const thread of [target, other])
      if (thread.session) void localClient.endSession(thread.session.id).catch(() => {});
    other.clear();
    setTemporary(value);
  }
  function clearLocalHistorySessions() {
    tannLocal.stopWaiting();
    mannLocal.stopWaiting();
    if (tannLocal.session) void localClient.endSession(tannLocal.session.id).catch(() => {});
    if (mannLocal.session) void localClient.endSession(mannLocal.session.id).catch(() => {});
    tannLocal.clear();
    mannLocal.clear();
    open(null);
    setNotice('Chat mode changed. Open a new chat to continue.');
  }

  useEffect(() => {
    if (!anonymousLocal) return;
    let active = true;
    const refresh = () => {
      void localStatus()
        .then((status) => {
          if (active) setLocal(status);
        })
        .catch(() => {});
    };
    refresh();
    const interval = window.setInterval(refresh, 20000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [online]);
  useEffect(() => {
    if (anonymousLocal || !authAvailable) return;
    let current = true;
    restoreIdentity()
      .then((value) => {
        if (current && owner.current === null) {
          owner.current = value?.id ?? null;
          setIdentity(value);
        }
      })
      .catch((error) => {
        if (current) setAccountError(errorText(error));
      })
      .finally(() => {
        if (current) setChecking(false);
      });
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!identity || locked) return;
    let current = true;
    setAccountLoading(true);
    setAccountError('');
    async function load() {
      try {
        const { profiles: values } = await api.profiles();
        if (!current) return;
        setProfiles(values);
        const prefs = await api.settings();
        if (!current) return;
        setSettings(prefs);
      } catch (error) {
        if (current) setAccountError(errorText(error));
      } finally {
        if (current) setAccountLoading(false);
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [identity?.id, locked, revision, api]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    const names: Record<string, string> = {
      '/': 'AyuTann',
      '/ayumann': 'AyuMann',
      '/medicines': 'Medicines',
      '/profile': 'Profile',
      '/privacy': 'Privacy Policy',
      '/terms': 'Terms',
      ...(accountsOn && { '/sign-in': 'Sign in' }),
    };
    document.title = (names[pathname] ?? 'Page unavailable') + ' · AyuMitra';
    window.scrollTo(0, 0);
  }, [pathname]);

  function signIn(after: Overlay = null, destination?: Module) {
    if (anonymousLocal) {
      open('auth');
      return;
    }
    intended.current = destination ?? null;
    returnTo.current = after;
    open('auth');
  }
  function launchChat(module: Module, knownProfiles = profiles) {
    setChatModule(module);
    const self = knownProfiles.find((profile) => profile.kind === 'self');
    if (!isComplete(self?.details)) {
      resumeAfterProfile.current = module;
      dismiss();
      navigate('/profile');
    } else open('chat');
  }
  function startChat(module: Module) {
    if (anonymousLocal) {
      void openLocal(module, false);
      return;
    }
    if (checking) {
      setNotice('Checking your sign-in session. Try again in a moment.');
      return;
    }
    if (!signedIn) {
      signIn('chat', module);
      return;
    }
    if (profiles.length) {
      launchChat(module);
      return;
    }
    // Just after a reload the profiles may still be on their way. Deciding without them would
    // send a finished profile back to setup.
    void api.profiles().then(
      ({ profiles: values }) => {
        setProfiles(values);
        launchChat(module, values);
      },
      (error) => setNotice(errorText(error)),
    );
  }
  async function openLocal(module: Module, voice: boolean) {
    if (needsMember(module, voice)) return;
    if (voice && (!local || local.voice.live?.[module])) primeLiveAudio(module);
    const request = ++localOpenRequest.current;
    if (overlayRef.current !== 'chat') setTemporary(false);
    setChatModule(module);
    setVoiceOpen(voice);
    setChatStartupError('');
    open('chat');
    try {
      const status = local ?? (await localStatus());
      if (request !== localOpenRequest.current || overlayRef.current !== 'chat') return;
      setLocal(status);
      const target = module === 'tann' ? tannLocal : mannLocal;
      if (!target.session || target.expired)
        await target.start(module, status.profile.id, 'temporary');
    } catch {
      if (request === localOpenRequest.current)
        setChatStartupError('Chat is temporarily unavailable. Try again.');
    }
  }
  function acceptIdentity(next: Identity) {
    const changed = next.id !== identity?.id;
    if (changed) {
      api.reset();
      clearConversation();
      setProfiles([]);
      setSettings(null);
    }
    owner.current = next.id;
    setIdentity(next);
    setLocked(false);
    setAccountError('');
    const destination = intended.current;
    const after = returnTo.current;
    intended.current = null;
    returnTo.current = null;
    if (after === 'chat') {
      const module = destination ?? chatModule;
      if (changed || !profiles.length) {
        resumeAfterProfile.current = module;
        dismiss();
        navigate('/profile');
      } else launchChat(module);
    } else open(after && after !== 'auth' ? after : null);
  }

  async function updateSettings(patch: Partial<Settings>) {
    const updated = await api.updateSettings(patch);
    setSettings(updated);
    if (
      Object.keys(patch).some((key) =>
        [
          'memoryEnabled',
          'crossModuleContextEnabled',
          'tannProfileEnabled',
          'mannProfileEnabled',
        ].includes(key),
      )
    )
      clearConversation();
  }
  async function updatePersona(value: Persona) {
    setPreferredGender(value === 'feminine' ? 'female' : 'male');
  }
  function updateProfile(value: Profile, edited = false) {
    setProfiles((current) =>
      current.some((item) => item.id === value.id)
        ? current.map((item) => (item.id === value.id ? value : item))
        : [...current, value],
    );
    if (edited && conversation.session?.profileId === value.id) clearConversation();
  }
  function finishProfile() {
    const module = resumeAfterProfile.current;
    resumeAfterProfile.current = null;
    if (module) {
      setChatModule(module);
      navigate(moduleRoutes[module]);
      open('chat');
    } else setNotice('Profile saved. You can now start a chat from either landing page.');
  }
  async function signOut() {
    if (conversation.session && !(await conversation.end())) {
      throw new Error(
        'AyuMitra could not end the active chat. Wait for any reply to finish or try again.',
      );
    }
    const auth = await getAuth();
    if (auth) {
      const { error } = await auth.signOut();
      if (error) throw new Error('Could not sign out. Try again.');
    }
    api.reset();
    owner.current = null;
    setIdentity(null);
    setLocked(false);
    setProfiles([]);
    setSettings(null);
    setAccountError('');
    clearConversation();
    resumeAfterProfile.current = null;
    setNotice('Signed out.');
  }
  async function deleteAccount() {
    await api.deleteAccount();
    clearConversation();
    setProfiles([]);
    setSettings(null);
    try {
      await signOut();
    } catch {
      setAccountError(
        'Your AyuMitra data was deleted. Sign out again to close the Neon Auth session.',
      );
    }
    setNotice('AyuMitra data deleted.');
  }
  function urgent() {
    previous.current = overlayRef.current;
    open('urgent');
  }
  const back = moduleRoutes[last];
  async function transitionProfile(event: MouseEvent<HTMLDivElement>) {
    if (
      !enabled ||
      !document.startViewTransition ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !(event.target instanceof Element)
    )
      return;
    const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || (anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download'))
      return;
    const url = new URL(anchor.href);
    if (
      url.origin !== location.origin ||
      !(
        (active && url.pathname === '/profile') ||
        (pathname === '/profile' && ['/', '/ayumann'].includes(url.pathname))
      )
    )
      return;
    // With unsaved changes the page asks first, so there is nothing to animate yet.
    if (document.querySelector('.profile-tab-footer[data-dirty="true"]')) return;
    event.preventDefault();
    // Load the account route before the browser captures either transition frame.
    if (url.pathname === '/profile' && !anonymousLocal)
      await import('../features/profile/ProfilePage').catch(() => {});
    if (location.pathname !== pathname) return;
    document.documentElement.classList.add('profile-route-transition');
    const transition = document.startViewTransition(() =>
      navigate(url.pathname + url.search + url.hash, { flushSync: true }),
    );
    void transition.finished
      .catch(() => {})
      .finally(() => document.documentElement.classList.remove('profile-route-transition'));
  }

  return (
    <div
      className="site-shell min-h-svh"
      data-motion-off={!enabled}
      onClickCapture={(event) => void transitionProfile(event)}
    >
      <CleanTooltipLayer />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <MotionConfig reducedMotion={!enabled ? 'always' : 'user'}>
        <Header
          active={active}
          last={last}
          page={pathname}
          onHistory={() => open('history')}
          onAbout={() => open('about')}
          onLanguage={() => {}}
          onUrgent={urgent}
        />
        <MobileTabBar
          page={pathname}
          onAbout={() => open('about')}
          onFaq={() => open('faq')}
          onPrivacy={() => open('privacy')}
          onTerms={() => open('terms')}
        />
      </MotionConfig>
      {!online && (
        <p
          className="offline-banner fixed z-8 top-[var(--header)] left-[50%] max-w-[calc(100%_-_2rem)] w-[max-content] m-0 p-[.5rem_1rem] [background:var(--sheet)] text-ayu-danger [box-shadow:0_4px_16px_#152d4322] rounded-[.5rem]"
          role="status"
        >
          You’re offline. Reconnect to use live services.
        </p>
      )}
      {online && notice && (
        <p
          className="page-toast fixed z-10 [inset:auto_1rem_max(1rem,_env(safe-area-inset-bottom))_auto] max-w-[min(24rem,_calc(100vw_-_2rem))] p-[.65rem_.9rem] [background:var(--sheet)] text-ayu-deep [box-shadow:0_8px_24px_#15303c20] pointer-events-none"
          role="status"
        >
          {notice}
        </p>
      )}
      <Suspense
        fallback={
          <main id="main" tabIndex={-1} className="utility">
            <p role="status">Loading page…</p>
          </main>
        }
      >
        {active ? (
          <Hero
            greetingName={anonymousLocal ? localProfile?.name : undefined}
            module={active}
            persona={persona}
            enabled={enabled}
            paused={
              // AyuMann voice chat stays on the landing figure, so keep it animating there.
              (Boolean(overlay) &&
                !(overlay === 'chat' && voiceOpen && chatModule === 'mann' && active === 'mann')) ||
              speechOpen ||
              !pageVisible
            }
            initialEntrance={!introPlayed.current}
            onReady={() => {
              introPlayed.current = true;
            }}
            onPersona={(value) => void updatePersona(value)}
            demoNotice={
              import.meta.env.VITE_AYU_CONTAINER_DEMO === 'true' &&
              !local?.llm.tann &&
              !local?.llm.mann
            }
            onChat={startChat}
            onVoice={
              anonymousLocal &&
              (local?.voice.live?.[active ?? last] ||
                (local?.voice.enabled &&
                  (local.voice.sttByModule?.[active ?? last] ?? local.voice.stt)) ||
                (!previewDemo && local === null) ||
                (isBrowserSttSupported() && isBrowserTtsSupported()))
                ? (module) => void openLocal(module, true)
                : undefined
            }
            onUrgent={urgent}
            onPrivacy={() => open('privacy')}
            onFaq={() => open('faq')}
            onTerms={() => open('terms')}
          />
        ) : accountsOn && ['/sign-in', '/profile'].includes(pathname) && !memberReady ? (
          accountProblem ? (
            <main id="main" tabIndex={-1} className="utility">
              <p role="alert">{accountProblem}</p>
              <button className="secondary" onClick={() => void checkMember()}>
                Try again
              </button>
            </main>
          ) : member === undefined ? (
            <main id="main" tabIndex={-1} className="utility">
              <p role="status">Checking your sign-in…</p>
            </main>
          ) : pathname === '/profile' ? (
            <ProfileInvite
              unfinished={Boolean(member?.ready)}
              onCreate={() =>
                navigate('/sign-in', { state: { page: '/profile' } satisfies SignInRequest })
              }
              onSignIn={() =>
                navigate('/sign-in', {
                  state: { page: '/profile', returning: true } satisfies SignInRequest,
                })
              }
            />
          ) : (
            <AccountPage
              member={member}
              request={(locationState as SignInRequest | null) ?? {}}
              deviceData={{ profile: readDeviceProfile(), chats: readDeviceChats() }}
              onMember={async (next) => {
                forgetGuestChats();
                const finished = await openMember(next);
                tellOtherTabs();
                return finished;
              }}
              onFinish={finishMember}
              onUrgent={urgent}
              onPrivacy={() => open('privacy')}
            />
          )
        ) : accountsOn && pathname === '/sign-in' ? (
          <SignedInRedirect
            onChat={(module, voice) => {
              navigate(moduleRoutes[module], { replace: true });
              void openLocal(module, voice);
            }}
          />
        ) : pathname === '/medicines' ? (
          <MedicinesPage back={back} />
        ) : pathname === '/profile' ? (
          anonymousLocal ? (
            <LocalProfilePage
              profile={localProfile}
              back={back}
              onSignIn={() => signIn()}
              email={member?.email}
              onSignOut={accountsOn ? signOutMember : undefined}
              onSave={async (p) => {
                const previous = profileRef.current;
                const saved = accountsOn ? await saveAccountProfile(p) : saveLocalProfile(p);
                setLocalSignedIn(true);
                if (previous?.historyConsent !== saved.historyConsent)
                  setTemporary(!saved.historyConsent);
                if (
                  adult(previous) !== adult(saved) ||
                  previous?.healthConsent !== saved.healthConsent
                ) {
                  clearLocalHistorySessions();
                  familySubjects.current.clear();
                }
                setLocalProfile(saved);
                profileRef.current = saved;
              }}
              onDelete={accountsOn ? deleteMember : removeLocal}
            />
          ) : (
            <ProfilePage
              key={identity?.id ?? 'guest'}
              identity={signedIn ? identity : null}
              profiles={signedIn ? profiles : []}
              settings={signedIn ? settings : null}
              loading={checking || (signedIn && accountLoading)}
              loadError={accountError}
              back={back}
              motion={motion}
              setMotion={setMotion}
              persona={persona}
              onPersona={updatePersona}
              onSignIn={() => signIn()}
              onSignOut={signOut}
              onDelete={deleteAccount}
              onProfile={updateProfile}
              onRemove={(id) => {
                setProfiles((current) => current.filter((profile) => profile.id !== id));
                if (conversation.session?.profileId === id) clearConversation();
              }}
              onSettings={updateSettings}
              onReload={() => {
                if (signedIn) setRevision((value) => value + 1);
                else {
                  setChecking(true);
                  setAccountError('');
                  void restoreIdentity(true)
                    .then((value) => {
                      owner.current = value?.id ?? null;
                      setIdentity(value);
                    })
                    .catch((error) => setAccountError(errorText(error)))
                    .finally(() => setChecking(false));
                }
              }}
              onContinue={finishProfile}
              pendingChat={Boolean(resumeAfterProfile.current)}
              onInvalidated={clearConversation}
              api={api}
            />
          )
        ) : (
          <main id="main" tabIndex={-1} className="utility">
            <h1>Page not found</h1>
            <Link to={back}>Back to AyuMitra</Link>
          </main>
        )}
      </Suspense>
      {onboarding && localProfile && (
        <LocalOnboarding
          profile={localProfile}
          close={() => setOnboarding(false)}
          save={(p) => {
            acceptLocal(p);
            setOnboarding(false);
          }}
        />
      )}
      {overlay === 'auth' &&
        (anonymousLocal ? (
          <LocalSignIn close={dismiss} accept={acceptLocal} />
        ) : (
          <AuthDialog
            expired={locked}
            onClose={dismiss}
            onAuthenticated={acceptIdentity}
            onUrgent={urgent}
          />
        ))}
      {overlay === 'chat' && (signedIn || anonymousLocal) && (
        <ChatDialog
          instantWorkspace={anonymousLocal}
          startupError={chatStartupError}
          onRetryStartup={() => void openLocal(chatModule, voiceOpen)}
          key={chatModule}
          module={chatModule}
          greetingName={localProfile?.name}
          localTemporary={anonymousLocal ? temporary : undefined}
          localHistoryEnabled={Boolean(adult(localProfile) && localProfile?.historyConsent)}
          onLocalTemporary={anonymousLocal ? changeTemporary : undefined}
          threads={
            anonymousLocal
              ? { tann: tannLocal, mann: mannLocal }
              : { [chatModule]: accountConversation }
          }
          profiles={anonymousLocal && local ? [local.profile] : profiles}
          local={anonymousLocal ? (local ?? undefined) : undefined}
          voiceOpen={voiceOpen}
          onVoice={() => {
            if (!voiceOpen && local?.voice.live?.[chatModule]) primeLiveAudio(chatModule);
            setVoiceOpen((value) => !value);
          }}
          persona={persona}
          replyLanguage={language}
          liveReplyLanguage={language}
          externalConsent={externalConsent}
          settings={settings}
          conversation={conversation}
          askToRemember={memberReady && !temporary}
          online={online}
          onDismiss={dismiss}
          onEnded={dismiss}
          onUrgent={urgent}
          guest={
            isGuest
              ? {
                  onSignUp: () => leaveGuestChat({}),
                  onSignIn: () => leaveGuestChat({ returning: true }),
                  onVoice: () => leaveGuestChat({ voice: true }),
                }
              : undefined
          }
          onProfile={() => {
            dismiss();
            navigate('/profile');
          }}
        />
      )}
      {overlay === 'history' && (
        <HistoryDialog
          conversation={conversation}
          signedIn={signedIn}
          openChat={startChat}
          localSessions={anonymousLocal ? { tann: tannLocal, mann: mannLocal } : undefined}
          signIn={() => signIn('history')}
          close={dismiss}
        />
      )}
      {overlay === 'urgent' && (
        <UrgentDialog language={language} close={() => open(previous.current)} />
      )}
      {(overlay === 'terms' ||
        overlay === 'about' ||
        overlay === 'privacy' ||
        overlay === 'faq') && <InfoDialog kind={overlay} close={dismiss} onUrgent={urgent} />}
      {policy && !overlay && (
        <InfoDialog
          kind={policy}
          close={() => navigate('/', { replace: true })}
          onUrgent={urgent}
        />
      )}
      {speechOpen && SpeechTest && (
        <Suspense fallback={null}>
          <SpeechTest close={() => closeTest('speech-test')} />
        </Suspense>
      )}
      {knowledgeOpen && KnowledgeTest && (
        <Suspense fallback={null}>
          <KnowledgeTest close={() => closeTest('knowledge-test')} />
        </Suspense>
      )}
    </div>
  );
}

/** After signing in, returns people to the chat or page they were trying to open. */
function SignedInRedirect({ onChat }: { onChat: (module: Module, voice: boolean) => void }) {
  const wanted = useLocation().state as SignInRequest | null;
  const opened = useRef(false);
  useEffect(() => {
    if (!wanted?.chat || opened.current) return;
    opened.current = true;
    onChat(wanted.chat, Boolean(wanted.voice));
  }, [wanted, onChat]);
  return wanted?.chat ? null : <Navigate to={wanted?.page ?? '/'} replace />;
}

/** Keeps every route and chat rendering failure inside one recoverable shell. */
export function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
  );
}
