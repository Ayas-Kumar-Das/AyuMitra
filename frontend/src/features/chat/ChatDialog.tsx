import { speechLanguageHint, type LocalReplyLanguage } from '../../services/temporaryChatClient';
// Shows the conversation, message box, attachments and voice controls for AyuTann and AyuMann.
// It uses the conversation hook to send text and hands microphone actions to the appropriate
// speech component.

import { Cardio, Mirage } from 'ldrs/react';
import 'ldrs/react/Cardio.css';
import 'ldrs/react/Mirage.css';
import { GeminiLiveCall } from '../voice/GeminiLiveCall';
import {
  readLocalChats,
  readLocalThreadTitles,
  renameLocalThread,
  deleteLocalThread,
} from '../profile/local-profile-store';
import {
  readChatAttachment,
  fitChatAttachmentBatch,
  maxPhotoFiles,
  maxDocumentFiles,
  type ChatAttachment,
} from './chat-attachments';
/** Shows messages, draft controls, profile selection and voice for the active assistant. */

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  History,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Pause, Play, Square, Copy, Check } from '../../components/animate-ui/icons/AnimatedIcons';
import { PanelLeft } from '../../components/animate-ui/icons/panel-left';
import { MessageCircleDashed } from '../../components/animate-ui/icons/message-circle-dashed';
import { Image as FileImage } from '@/components/animate-ui/icons/image';
import { FileText } from '@/components/animate-ui/icons/file-text';
import { Mic } from '../../components/animate-ui/icons/mic';
import { AudioLines } from '../../components/animate-ui/icons/audio-lines';
import { Send } from '../../components/animate-ui/icons/send';
import { AnimateIcon } from '@animate-ui/react/icons';
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'motion/react';
import { ReplyText } from './ReplyText';
import { Modal } from '../../components/Modal';
import {
  modules,
  type Language,
  type Mode,
  type Module,
  type Persona,
  type Profile,
  type Settings,
} from '../../services/api';
import type { LocalStatus } from '../../services/temporaryChatClient';
import { VoiceStageBoundary } from '../speech/VoiceStageBoundary';
import { ConversationVoice } from '../speech/ConversationVoice';
import type { Conversation } from './useConversation';
import { LabReportCard } from './LabReportCard';
import { ReplyProgressSteps, SourceBadge, UrgencyMarker } from './ReplyStatus';
import { AttachmentViewer, type ViewedAttachment } from './AttachmentViewer';
import { MessageSources } from './MessageSources';
import { citedSources, cleanReplyText, showsSources } from './reply-references';
import { usePopoverDismiss } from '../../hooks/usePopoverDismiss';
import {
  createBrowserDictation,
  isBrowserSttSupported,
  isBrowserTtsSupported,
  stopBrowserTts,
} from '../../services/browserSpeech';

export function availableProfiles(profiles: Profile[], module: Module) {
  return profiles.filter(
    (profile) => profile.kind === 'self' || (module === 'tann' && profile.authorization?.granted),
  );
}
export function profileName(profile?: Profile) {
  if (!profile) return 'Profile';
  const name = profile.details.name;
  const label =
    name && !['unknown', 'not_applicable', 'prefer_not_to_say'].includes(name) ? name : undefined;
  return profile.kind === 'self' ? (label ? label + ' (self)' : 'Self') : label || 'Family member';
}
const attachmentTypes = [
  ['Image', FileImage],
  ['Document', FileText],
] as const;

function MessageActions({ text }: { text: string }) {
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setStatus('Reply copied.');
    } catch {
      setStatus('Clipboard is unavailable. You can select and copy the reply text.');
    }
  }
  return (
    <div className="message-actions flex items-center gap-[.15rem]">
      <button
        className="icon-button compact"
        onClick={copy}
        aria-label="Copy reply"
        data-tooltip="Copy reply"
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
      </button>
      <span role="status" className="sr-only">
        {status}
      </span>
    </div>
  );
}

export function ChatDialog({
  instantWorkspace = false,
  startupError,
  onRetryStartup,
  onSaveTakeaway,
  greetingName,
  localTemporary,
  localHistoryEnabled = false,
  onLocalTemporary,
  module,
  profiles,
  settings,
  conversation,
  online,
  onDismiss,
  onProfile,
  local,
  voiceOpen,
  onVoice,
  persona,
  replyLanguage,
  liveReplyLanguage = 'auto',
  externalConsent = false,
}: {
  instantWorkspace?: boolean;
  startupError?: string;
  onRetryStartup?: () => void;
  onSaveTakeaway?: (text: string, sourceIds: string[]) => void;
  greetingName?: string;
  localTemporary?: boolean;
  localHistoryEnabled?: boolean;
  onLocalTemporary?: (value: boolean) => void;
  module: Module;
  profiles: Profile[];
  settings: Settings | null;
  conversation: Conversation;
  online: boolean;
  onDismiss: () => void;
  onEnded: () => void;
  onUrgent: () => void;
  onProfile: () => void;
  threads?: Partial<Record<Module, Conversation>>;
  local?: LocalStatus;
  voiceOpen?: boolean;
  onVoice?: () => void;
  persona?: Persona;
  replyLanguage?: Language;
  liveReplyLanguage?: Language;
  onReplyLanguage?: (language: Language) => void;
  externalConsent?: boolean;
}) {
  const {
    session,
    draft,
    setDraft,
    turns,
    pending,
    submitted,
    partial,
    problem,
    expired,
    restartRequired,
    start,
    send,
    end,
    stopWaiting,
  } = conversation;
  const isTemporaryChat = localTemporary ?? (!local && session?.mode === 'temporary');
  const actualModule = session?.module ?? module;
  const options = availableProfiles(profiles, actualModule);
  const [selection, setSelection] = useState(options[0]?.id ?? '');
  const [mode, setMode] = useState<Mode>('normal');
  const [savedContext, setSavedContext] = useState(false);
  const [savedTakeawayIds, setSavedTakeawayIds] = useState<string[]>([]);
  const [attachments, setAttachments] = useState(false);
  const [viewing, setViewing] = useState<ViewedAttachment | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<ChatAttachment[]>([]);
  const [dictatedLanguage, setDictatedLanguage] = useState<LocalReplyLanguage>();
  const [attachmentError, setAttachmentError] = useState('');
  const [readingFile, setReadingFile] = useState(false);
  const uploadInput = useRef<HTMLInputElement>(null);
  const attachmentVersion = useRef(0);
  const attachmentRoot = useRef<HTMLDivElement>(null);
  const [renamed, setRenamed] = useState(readLocalThreadTitles);
  const [sidebar, setSidebar] = useState(() => matchMedia('(min-width: 900px)').matches);
  const reduced = useReducedMotion();
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const noMotion = reduced || Boolean(document.querySelector('[data-motion-off="true"]'));
  const input = useRef<HTMLTextAreaElement>(null);
  const composer = useRef<HTMLElement>(null);
  const [multiline, setMultiline] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [voiceStage, setVoiceStage] = useState<HTMLDivElement | null>(null);
  const voiceCapability = local?.voice;
  const serverStt = Boolean(
    voiceCapability?.enabled &&
    (voiceCapability.sttByModule?.[actualModule] ?? voiceCapability.stt),
  );
  const localStt = Boolean(
    voiceCapability?.localSttByModule?.[actualModule] ?? voiceCapability?.localStt,
  );
  const browserStt = isBrowserSttSupported();
  const browserVoice = browserStt && isBrowserTtsSupported();
  const [browserListening, setBrowserListening] = useState(false);
  const [browserPaused, setBrowserPaused] = useState(false);
  const [browserSpeechError, setBrowserSpeechError] = useState('');
  const browserDictation = useRef(createBrowserDictation());
  const liveAvailable = Boolean(local?.voice.live?.[actualModule]);
  const geminiLive = Boolean(voiceOpen && liveAvailable);
  const voiceActive = Boolean(voiceOpen && (liveAvailable || serverStt || browserVoice));
  const speechActive = dictating || voiceActive;
  useEffect(() => {
    if (!geminiLive) return;
    setDictating(false);
    setBrowserListening(false);
    setBrowserPaused(false);
    browserDictation.current.dispose();
    stopBrowserTts();
  }, [geminiLive]);
  useEffect(() => {
    setBrowserListening(false);
    setBrowserPaused(false);
    setBrowserSpeechError('');
    return () => {
      browserDictation.current.dispose();
      stopBrowserTts();
    };
  }, [session?.id, actualModule]);
  function toggleBrowserDictation() {
    if (browserListening) {
      browserDictation.current.stop();
      return;
    }
    setBrowserPaused(false);
    let text = draft.trimEnd();
    setBrowserSpeechError('');
    setBrowserListening(true);
    const append = (part: string) => [text, part].filter(Boolean).join(' ').slice(0, 2000);
    browserDictation.current.start({
      lang: replyLanguage,
      continuous: true,
      onInterim: (part) => setDraft(append(part)),
      onFinal: (part) => {
        text = append(part);
        setDraft(text);
      },
      onError: (message) => {
        setBrowserSpeechError(message);
        setBrowserListening(false);
      },
      onEnd: () => {
        setDraft(text);
        setBrowserListening(false);
      },
    });
  }

  const list = useRef<HTMLDivElement>(null);
  const attachmentTrigger = useRef<HTMLButtonElement>(null);
  usePopoverDismiss(attachments, attachmentRoot, () => setAttachments(false), attachmentTrigger);
  const hasContext = Boolean(
    settings?.memoryEnabled ||
    settings?.[actualModule === 'tann' ? 'tannProfileEnabled' : 'mannProfileEnabled'],
  );
  const hasSwitch = session && session.module !== module;
  const activeProfile = options.find((option) => option.id === session?.profileId);

  // Follows the newest text while the person is reading at the bottom of the conversation.
  const pinnedToBottom = useRef(true);
  useEffect(() => {
    pinnedToBottom.current = true;
    if (list.current)
      list.current.scrollTo({
        top: turns.length || submitted || partial ? list.current.scrollHeight : 0,
        behavior: noMotion ? 'instant' : 'smooth',
      });
  }, [session?.id, turns.length, submitted, pending, noMotion, voiceActive]);
  useEffect(() => {
    const feed = list.current;
    if (!feed) return;
    let lastTop = feed.scrollTop;
    const onScroll = () => {
      const gap = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
      // Scrolling up to reread releases the pin; returning near the bottom restores it.
      if (feed.scrollTop < lastTop - 4 && gap > 80) pinnedToBottom.current = false;
      else if (gap < 80) pinnedToBottom.current = true;
      lastTop = feed.scrollTop;
    };
    const follow = () => {
      if (pinnedToBottom.current && (turns.length || submitted || partial))
        feed.scrollTop = feed.scrollHeight;
    };
    const resize = new ResizeObserver(follow);
    const watch = () => Array.from(feed.children).forEach((child) => resize.observe(child));
    const mutations = new MutationObserver(() => {
      watch();
      follow();
    });
    watch();
    mutations.observe(feed, { childList: true, subtree: true, characterData: true });
    feed.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      resize.disconnect();
      mutations.disconnect();
      feed.removeEventListener('scroll', onScroll);
    };
  }, [session?.id, voiceActive, turns.length, submitted, partial]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const dialog = list.current?.closest('dialog');
    if (!viewport || !dialog) return;
    // Mobile keyboards can shrink the visible viewport without resizing the layout viewport.
    const refresh = () => {
      const keyboard = viewport.height + 60 < window.innerHeight;
      if (keyboard) {
        dialog.style.setProperty('--chat-keyboard-height', viewport.height + 'px');
        dialog.style.setProperty('--chat-keyboard-top', viewport.offsetTop + 'px');
      } else {
        dialog.style.removeProperty('--chat-keyboard-height');
        dialog.style.removeProperty('--chat-keyboard-top');
      }
    };
    viewport.addEventListener('resize', refresh);
    viewport.addEventListener('scroll', refresh);
    refresh();
    return () => {
      viewport.removeEventListener('resize', refresh);
      viewport.removeEventListener('scroll', refresh);
      dialog.style.removeProperty('--chat-keyboard-height');
      dialog.style.removeProperty('--chat-keyboard-top');
    };
  }, [session]);

  useLayoutEffect(() => {
    const field = input.current,
      capsule = field?.closest<HTMLElement>('.input-capsule');
    if (!field || !capsule) return;
    const refresh = () => {
      const css = getComputedStyle(field),
        canvas = document.createElement('canvas'),
        context = canvas.getContext('2d');
      if (context) context.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      const available = capsule.clientWidth - 164;
      const width = context?.measureText(draft).width ?? 0;
      setMultiline(draft.includes('\n') || width > available);
      field.style.height = 'auto';
      field.style.height = Math.min(field.scrollHeight, 160) + 'px';
    };
    refresh();
    let width = capsule.clientWidth;
    const observer = new ResizeObserver(() => {
      if (capsule.clientWidth !== width) {
        width = capsule.clientWidth;
        refresh();
      }
    });
    observer.observe(capsule);
    return () => observer.disconnect();
  }, [draft, session, multiline, speechActive, attachedFiles.length]);
  useLayoutEffect(() => {
    const dock = composer.current,
      panel = dock?.closest<HTMLElement>('.chat-main'),
      dialog = dock?.closest('dialog');
    const header = dialog?.querySelector<HTMLElement>('.dialog-header'),
      toolbar = panel?.querySelector<HTMLElement>('.chat-toolbar');
    if (!dock || !panel || !header) return;
    const refresh = () => {
      panel.style.setProperty('--chat-top-padding', `${(toolbar?.offsetHeight ?? 0) + 56}px`);
      panel.style.setProperty('--composer-dock-height', `${dock.offsetHeight}px`);
    };
    refresh();
    const observer = new ResizeObserver(refresh);
    [dock, header, toolbar].forEach((node) => {
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, [session, speechActive, attachedFiles.length]);

  useEffect(() => {
    const query = matchMedia('(max-width: 700px)');
    const compact = () => {
      if (query.matches) setSidebar(false);
    };
    query.addEventListener('change', compact);
    return () => query.removeEventListener('change', compact);
  }, []);
  const close = () => {
    if (closeTimer.current) return;
    browserDictation.current.dispose();
    setBrowserListening(false);
    setDictating(false);
    stopBrowserTts();
    const finishClose = () => {
      if (voiceActive) onVoice?.();
      onDismiss();
    };
    if (
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.querySelector('[data-motion-off="true"]')
    ) {
      finishClose();
      return;
    }
    setClosing(true);
    closeTimer.current = setTimeout(finishClose, 200);
  };
  const isSubmitting = useRef<symbol | null>(null);
  const cancelSending = conversation.cancelSending;
  useEffect(() => () => cancelSending(), [cancelSending, actualModule]);

  async function submit(event?: FormEvent, recoverVoice = false) {
    event?.preventDefault();
    if (isSubmitting.current) return;
    browserDictation.current.dispose();
    setBrowserListening(false);
    if (online && !pending && !readingFile && (!local?.llm.remote || externalConsent)) {
      const submission = Symbol();
      isSubmitting.current = submission;
      const sentFiles = attachedFiles;
      setAttachedFiles([]);
      try {
        const sent = await send(
          draft.trim() || (attachedFiles.length ? 'Please explain the attached content.' : ''),
          hasContext && savedContext,
          externalConsent,
          local
            ? replyLanguage === 'auto'
              ? (dictatedLanguage ?? replyLanguage)
              : replyLanguage
            : undefined,
          sentFiles,
          recoverVoice,
        );
        if (sent) setDictatedLanguage(undefined);
        if (!sent && isSubmitting.current === submission) setAttachedFiles(sentFiles);
      } finally {
        if (isSubmitting.current === submission) isSubmitting.current = null;
      }
    }
  }
  useEffect(() => {
    isSubmitting.current = null;
    setDictatedLanguage(undefined);
    setAttachedFiles([]);
    setAttachmentError('');
    setReadingFile(false);
    attachmentVersion.current++;
    return () => {
      attachmentVersion.current++;
    };
  }, [session?.id, expired]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.code === 'KeyD') {
        event.preventDefault();
        document.querySelector<HTMLButtonElement>('.composer-mic:not(:disabled)')?.click();
      }
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);
  async function chooseFiles(list: FileList | null) {
    if (!list || readingFile) return;
    const version = attachmentVersion.current;
    setAttachmentError('');
    setReadingFile(true);
    setAttachments(false);
    try {
      const files = Array.from(list);
      const existing = new Map(
        attachedFiles.map((item) => [
          item.fileId ?? item.id,
          item.fileKind ?? (item.isDocument ? 'document' : 'photo'),
        ]),
      );
      const documents = files.filter(
        (file) => file.type === 'application/pdf' || /\.(pdf|txt)$/i.test(file.name),
      );
      if (
        [...existing.values()].filter((kind) => kind === 'photo').length +
          files.length -
          documents.length >
        maxPhotoFiles
      )
        throw new Error('Attach up to 12 image files per message.');
      if (
        [...existing.values()].filter((kind) => kind === 'document').length + documents.length >
        maxDocumentFiles
      )
        throw new Error('Attach up to 5 PDF or text files per message.');
      const next: ChatAttachment[] = [];
      let remaining =
        12 - attachedFiles.filter((item) => item.kind === 'image' && item.isDocument).length;
      let documentsLeft = documents.length;
      for (const file of files) {
        const document = documents.includes(file);
        const prepared = await readChatAttachment(
          file,
          document ? Math.ceil(remaining / Math.max(1, documentsLeft)) : 0,
        );
        next.push(...prepared);
        remaining -= prepared.filter((item) => item.kind === 'image' && item.isDocument).length;
        if (document) documentsLeft--;
      }
      const fitted = await fitChatAttachmentBatch([...attachedFiles, ...next]);
      if (version === attachmentVersion.current) setAttachedFiles(fitted);
    } catch (error) {
      if (version === attachmentVersion.current) setAttachmentError((error as Error).message);
    } finally {
      if (version === attachmentVersion.current) setReadingFile(false);
      if (uploadInput.current) uploadInput.current.value = '';
    }
  }
  async function switchProfile(id: string, nextModule = actualModule) {
    if (pending) return;
    const nextMode = session?.mode ?? mode;
    if (await end()) {
      setSelection(id);
      await start(nextModule, id, nextMode);
    }
  }

  const subtitle =
    !local && session
      ? profileName(activeProfile) +
        (session.mode === 'temporary' ? ' · Temporary chat' : ' · Standard chat')
      : actualModule === 'tann'
        ? 'Your health-information companion'
        : 'Your everyday conversation companion';
  const titleBlock = (
    <div className="chat-heading">
      <h2 aria-hidden="true">{modules[actualModule]}</h2>
    </div>
  );
  // Show the incoming empty row immediately; only a confirmed session becomes a retained thread.
  const openingThread =
    pending === 'start' && session && !conversation.archiveId
      ? [
          {
            session: { ...session, id: 'opening-thread' },
            turns: [],
            draft: '',
            createdAt: Number.MAX_SAFE_INTEGER,
          },
        ]
      : [];
  const archiveEnabled = localHistoryEnabled && !isTemporaryChat;
  const savedThreads = archiveEnabled
    ? readLocalChats().filter((thread) => thread.module === actualModule)
    : [];
  const [editingTitle, setEditingTitle] = useState<{ id: string; value: string } | null>(null);
  const tray = useRef<HTMLDivElement>(null);
  const [trayEdges, setTrayEdges] = useState({ left: false, right: false });
  const displayedFiles = attachedFiles.filter(
    (file, index, items) =>
      items.findIndex((item) => (item.fileId ?? item.id) === (file.fileId ?? file.id)) === index,
  );
  useLayoutEffect(() => {
    const element = tray.current;
    if (!element) return;
    const update = () =>
      setTrayEdges({
        left: element.scrollLeft > 1,
        right: element.scrollLeft + element.clientWidth < element.scrollWidth - 1,
      });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    element.addEventListener('scroll', update);
    update();
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, [attachedFiles, speechActive, session]);
  async function deleteThread(id: string) {
    if (pending) return;
    try {
      if (!(await conversation.removeThread(id))) return;
      deleteLocalThread(id);
      setRenamed((titles) => {
        const next = { ...titles };
        delete next[id];
        return next;
      });
      setRenameError('');
    } catch {
      setRenameError('Could not delete this chat on this device.');
    }
  }
  const [renameError, setRenameError] = useState('');
  function saveTitle() {
    if (!editingTitle) return;
    const { id, value } = editingTitle;
    const title = value.trim();
    setEditingTitle(null);
    if (!title) return;
    try {
      renameLocalThread(id, title);
      setRenamed((titles) => ({ ...titles, [id]: title }));
      setRenameError('');
    } catch {
      setRenameError('Could not save this title on this device.');
    }
  }
  const editTitle = (id: string, title: string) => {
    setRenameError('');
    setEditingTitle({ id, value: title.slice(0, 80) });
  };
  const renameInput = (id: string, title: string) =>
    editingTitle?.id === id ? (
      <input
        className="thread-title-input"
        aria-label="Chat title"
        maxLength={80}
        autoFocus
        value={editingTitle.value}
        onChange={(event) => setEditingTitle({ id, value: event.target.value })}
        onBlur={(event) => {
          if (event.currentTarget.dataset.cancelled !== 'true') saveTitle();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            saveTitle();
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.dataset.cancelled = 'true';
            setEditingTitle(null);
          }
        }}
      />
    ) : (
      <span className="thread-actions">
        <button
          type="button"
          disabled={Boolean(pending)}
          className="icon-button thread-rename"
          aria-label={'Rename ' + title}
          data-tooltip="Rename"
          onClick={() => editTitle(id, title)}
        >
          <Pencil size={14} />
        </button>
        <button
          type="button"
          className="icon-button thread-delete"
          disabled={Boolean(pending)}
          aria-label={'Delete ' + title}
          data-tooltip="Delete"
          onClick={() => void deleteThread(id)}
        >
          <Trash2 size={14} />
        </button>
      </span>
    );
  function measureTitle(row: HTMLDivElement) {
    const label = row.querySelector('.thread-label');
    const text = label?.firstElementChild;
    row.style.setProperty(
      '--thread-title-travel',
      `${-Math.max(0, (text?.scrollWidth ?? 0) - (label?.clientWidth ?? 0))}px`,
    );
  }
  const visibleThreads = session
    ? [
        ...openingThread,
        {
          session,
          turns,
          draft,
          createdAt: conversation.createdAt,
          archiveId: conversation.archiveId,
        },
        ...(conversation.history ?? []),
      ]
        .filter(
          (thread) =>
            thread.session.module === actualModule &&
            thread.session.profileId === session.profileId &&
            Date.parse(thread.session.expiresAt) > Date.now(),
        )
        .sort((a, b) => b.createdAt - a.createdAt)
    : [];
  const currentThreadId = conversation.archiveId ?? session?.id;
  return (
    <Modal
      hideHeading={Boolean(session)}
      title={modules[actualModule]}
      subtitle={subtitle}
      headerStart={
        session ? (
          <>
            <AnimateIcon asChild animateOnHover>
              <button
                className="icon-button"
                data-tooltip-disabled
                aria-label="Toggle chat history"
                aria-expanded={sidebar}
                aria-controls="chat-sidebar"
                onClick={() => {
                  setEditingTitle(null);
                  setSidebar(!sidebar);
                }}
              >
                <PanelLeft size={20} animateOnHover />
              </button>
            </AnimateIcon>
            <div className="header-title">{titleBlock}</div>
          </>
        ) : undefined
      }
      headerEnd={
        onLocalTemporary || session ? (
          <AnimateIcon asChild animateOnHover animation="path">
            <button
              type="button"
              role="checkbox"
              className="temporary-indicator"
              data-tooltip-disabled
              aria-label="Temporary Chat"
              aria-checked={isTemporaryChat}
              disabled={Boolean(pending) || expired || !session}
              onClick={() => {
                setEditingTitle(null);
                if (onLocalTemporary) onLocalTemporary(!isTemporaryChat);
                else if (session)
                  void start(
                    actualModule,
                    session.profileId,
                    isTemporaryChat ? 'normal' : 'temporary',
                    true,
                  );
              }}
            >
              <MessageCircleDashed size={18} animateOnHover animation="path" />
              <span>Temporary Chat</span>
            </button>
          </AnimateIcon>
        ) : undefined
      }
      kind={
        'chat-transition' +
        (closing ? ' chat-closing' : '') +
        (session || instantWorkspace
          ? ' chat-dialog overflow-hidden chat-workspace' +
            (session && sidebar ? ' sidebar-open' : '')
          : '')
      }
      onClose={close}
    >
      {!session && instantWorkspace ? (
        <div className="chat-startup">
          <p role={startupError || problem ? 'alert' : 'status'}>
            {startupError ||
              problem?.message ||
              (voiceOpen ? 'Connecting voice chat…' : 'Connecting chat…')}
          </p>
          {(startupError || problem) && (
            <button className="secondary" onClick={onRetryStartup}>
              Try again
            </button>
          )}
        </div>
      ) : !session ? (
        <form
          className="dialog-body grid gap-4 min-w-0"
          onSubmit={(e) => {
            e.preventDefault();
            const id = options.find((option) => option.id === selection)?.id ?? options[0]?.id;
            if (id && online) void start(module, id, mode);
          }}
        >
          {!local && (
            <>
              <label>
                Chat profile
                <select
                  value={
                    options.some((option) => option.id === selection)
                      ? selection
                      : (options[0]?.id ?? '')
                  }
                  onChange={(e) => setSelection(e.target.value)}
                  disabled={!options.length || !!pending}
                >
                  {options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {profileName(option)}
                    </option>
                  ))}
                </select>
              </label>
              {!options.length && (
                <p className="notice">Complete your self profile to start a conversation.</p>
              )}
              <label className="switch-line">
                <input
                  type="checkbox"
                  checked={mode === 'temporary'}
                  onChange={(e) => setMode(e.target.checked ? 'temporary' : 'normal')}
                />{' '}
                Temporary chat
              </label>
              <p className="hint">
                Temporary chats save no transcript, summary or new memory. Active sessions expire
                after 30 minutes.
              </p>
            </>
          )}
          {problem && (
            <p className="error" role="alert">
              {problem.message}
            </p>
          )}
          {!online && <p className="notice">You’re offline. Reconnect to start a chat.</p>}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
            <button className="primary" disabled={!online || !!pending || !options.length}>
              {pending ? 'Opening…' : 'Start chat'}
            </button>
            {!local && (
              <button type="button" className="text-button" onClick={onProfile}>
                Manage profiles
              </button>
            )}
          </div>
        </form>
      ) : (
        <MotionConfig reducedMotion={noMotion ? 'always' : 'user'}>
          <div
            className="chat-layout flex min-h-0 relative"
            data-sidebar={sidebar}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && sidebar) {
                event.preventDefault();
                event.stopPropagation();
                setSidebar(false);
              }
            }}
          >
            <aside id="chat-sidebar" className="chat-sidebar" aria-label="Chat history">
              <div className="sidebar-content">
                <button
                  className="secondary new-chat"
                  aria-label="New Chat"
                  data-tooltip-disabled={sidebar || undefined}
                  data-tooltip-side="left"
                  disabled={Boolean(pending && pending !== 'send')}
                  onClick={() => {
                    isSubmitting.current = null;
                    setEditingTitle(null);
                    setDictating(false);
                    if (voiceActive) onVoice?.();
                    void start(actualModule, session.profileId, session.mode, true);
                  }}
                >
                  <Plus size={17} />
                  <span aria-hidden="true">New Chat</span>
                </button>
                <div className="chat-history-rail" inert={sidebar} aria-hidden={sidebar}>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Chat History"
                    data-tooltip-side="left"
                    onClick={() => setSidebar(true)}
                  >
                    <History size={19} />
                  </button>
                </div>
                <section className="thread-list" inert={!sidebar} aria-hidden={!sidebar}>
                  <h3>Chat History</h3>
                  <AnimatePresence initial={false} mode="wait">
                    <motion.div
                      key={isTemporaryChat ? 'temporary' : 'history'}
                      className="thread-list-state"
                      initial={noMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={noMotion ? undefined : { opacity: 0, y: -3 }}
                      transition={{ duration: noMotion ? 0 : 0.2, ease: 'easeOut' }}
                    >
                      {isTemporaryChat ? (
                        <p className="thread-empty-note">
                          Temporary chat is on — no history is being saved.
                        </p>
                      ) : (
                        <>
                          {visibleThreads.map((thread) => {
                            const id =
                              ('archiveId' in thread ? thread.archiveId : undefined) ??
                              thread.session.id;
                            const title =
                              renamed[id] ||
                              savedThreads.find((saved) => saved.id === id)?.title ||
                              thread.turns[0]?.text ||
                              (id === currentThreadId && pending === 'send'
                                ? submitted
                                : 'New chat');
                            return (
                              <div
                                className="thread-row"
                                key={id}
                                onPointerEnter={(event) => measureTitle(event.currentTarget)}
                                onFocus={(event) => measureTitle(event.currentTarget)}
                                data-current={
                                  id === (openingThread.length ? 'opening-thread' : currentThreadId)
                                    ? true
                                    : undefined
                                }
                              >
                                {editingTitle?.id !== id && (
                                  <button
                                    className="thread-link thread-label"
                                    disabled={!!pending}
                                    aria-current={
                                      id ===
                                      (openingThread.length ? 'opening-thread' : currentThreadId)
                                        ? 'true'
                                        : undefined
                                    }
                                    onDoubleClick={() => {
                                      if (id !== 'opening-thread') editTitle(id, title);
                                    }}
                                    onClick={() => {
                                      if (id === currentThreadId) return;
                                      setDictating(false);
                                      if (voiceActive) onVoice?.();
                                      conversation.resume(thread.session.id);
                                    }}
                                  >
                                    <span>{title}</span>
                                  </button>
                                )}
                                {id !== 'opening-thread' && renameInput(id, title)}
                              </div>
                            );
                          })}
                          {savedThreads
                            .filter(
                              (saved) =>
                                !visibleThreads.some(
                                  (thread) =>
                                    (('archiveId' in thread ? thread.archiveId : undefined) ??
                                      thread.session.id) === saved.id,
                                ),
                            )
                            .map((saved) => {
                              const title =
                                renamed[saved.id] ??
                                saved.title ??
                                saved.messages[0]?.text ??
                                'Saved chat';
                              return (
                                <div
                                  key={saved.id}
                                  className="thread-row"
                                  onPointerEnter={(event) => measureTitle(event.currentTarget)}
                                  onFocus={(event) => measureTitle(event.currentTarget)}
                                >
                                  {editingTitle?.id !== saved.id && (
                                    <button
                                      type="button"
                                      className="thread-link thread-label"
                                      disabled={!!pending}
                                      onDoubleClick={() => editTitle(saved.id, title)}
                                      onClick={() => {
                                        setDictating(false);
                                        if (voiceActive) onVoice?.();
                                        void start(
                                          actualModule,
                                          session.profileId,
                                          session.mode,
                                          true,
                                          false,
                                          saved,
                                        );
                                      }}
                                    >
                                      <span>{title}</span>
                                    </button>
                                  )}
                                  {renameInput(saved.id, title)}
                                </div>
                              );
                            })}
                          {renameError && <p role="alert">{renameError}</p>}
                        </>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </section>
                {!isTemporaryChat && (
                  <p className="sidebar-footnote">
                    {archiveEnabled
                      ? 'Your conversations are saved on this device.'
                      : 'Your conversations stay in this tab until they end or expire.'}
                  </p>
                )}
              </div>
            </aside>
            <div
              className="chat-main min-w-0 min-h-0"
              onPointerDown={() => {
                // On phones the history drawer overlays the chat; tapping the chat closes it.
                if (sidebar && matchMedia('(max-width: 760px)').matches) setSidebar(false);
              }}
            >
              <div className="chat-toolbar gap-[.5rem] items-center flex-wrap">
                {options.length > 1 && !expired && (
                  <label className="inline-select flex items-center gap-[.2rem]">
                    <span className="sr-only">Change chat profile</span>
                    <select
                      value={session.profileId}
                      disabled={!!pending}
                      onChange={(e) => {
                        void switchProfile(e.target.value);
                      }}
                    >
                      {options.map((option) => (
                        <option key={option.id} value={option.id}>
                          {profileName(option)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} />
                  </label>
                )}
                {hasSwitch && !expired && (
                  <button
                    className="text-button"
                    disabled={!!pending}
                    onClick={() =>
                      void switchProfile(
                        availableProfiles(profiles, module)[0]?.id ?? session.profileId,
                        module,
                      )
                    }
                  >
                    Switch to {modules[module]}
                  </button>
                )}
              </div>
              <div
                className={
                  'chat-messages min-w-0 overflow-y-auto overscroll-contain' +
                  (voiceActive ? ' chat-voice-feed' : '')
                }
                role="log"
                aria-label="Conversation"
                ref={list}
                tabIndex={0}
              >
                {voiceActive ? (
                  <div className="voice-stage-slot" ref={geminiLive ? undefined : setVoiceStage}>
                    {geminiLive && !closing && (
                      <GeminiLiveCall
                        key={session.id}
                        module={actualModule}
                        language={liveReplyLanguage}
                        onTurn={(turn, incomplete) =>
                          conversation.appendVoiceTurn(turn.input, {
                            text: turn.output,
                            status: turn.safety
                              ? 'safety_response'
                              : incomplete
                                ? 'truncated'
                                : 'complete',
                            language: liveReplyLanguage,
                            citations: turn.safety ? [] : turn.citations,
                          })
                        }
                        onDone={() => onVoice?.()}
                      />
                    )}
                  </div>
                ) : (
                  <>
                    {local && !local.llm[module] && (
                      <p className="notice">
                        Replies are temporarily unavailable. Urgent help is still available.
                      </p>
                    )}
                    {!turns.length && pending !== 'send' && (
                      <div className="chat-welcome p-[.25rem_0]">
                        <AnimatePresence initial={false}>
                          {isTemporaryChat && (
                            <motion.p
                              key="temporary-status"
                              className="temporary-chat-status"
                              role="status"
                              initial={noMotion ? false : { opacity: 0, y: 4, scale: 0.985 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={noMotion ? undefined : { opacity: 0, y: -3, scale: 0.985 }}
                              transition={{
                                duration: noMotion ? 0 : 0.2,
                                ease: 'easeOut',
                              }}
                            >
                              Temporary Chat is active — this conversation won’t be saved to your
                              Chat History
                            </motion.p>
                          )}
                        </AnimatePresence>
                        <h3>
                          {greetingName
                            ? actualModule === 'tann'
                              ? `What would you like to understand, ${greetingName}?`
                              : `Hey ${greetingName}, what’s on your mind?`
                            : actualModule === 'tann'
                              ? 'What would you like to understand?'
                              : 'What’s on your mind?'}
                        </h3>
                        <p>
                          {actualModule === 'tann'
                            ? 'A little clarity for your health questions.'
                            : 'There’s room for your everyday thoughts here.'}
                        </p>
                        {local && (
                          <div className="chat-suggestions flex flex-wrap mt-[.85rem]">
                            {(actualModule === 'tann'
                              ? [
                                  'Why do I feel tired and dizzy lately?',
                                  'What warning signs matter in high fever?',
                                ]
                              : [
                                  'Yaar aaj dimaag bohot heavy lag raha hai',
                                  'I need to vent about something',
                                ]
                            ).map((question) => (
                              <button
                                type="button"
                                className="secondary"
                                key={question}
                                onClick={() => setDraft(question)}
                              >
                                {question}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {turns.map((turn) => (
                      <div className="chat-turn grid" key={turn.id}>
                        <div className="user-message justify-self-end flex flex-col items-start gap-1.5">
                          <span className="sr-only">You</span>
                          {turn.documents?.map((document, index) => (
                            <button
                              type="button"
                              key={index}
                              className="sent-document"
                              aria-label={'View ' + document.name}
                              onClick={() =>
                                setViewing({
                                  name: document.name,
                                  kind:
                                    /\.pdf$/i.test(document.name) || document.pageCount
                                      ? 'pdf'
                                      : 'text',
                                  url: document.url,
                                })
                              }
                            >
                              <FileText size={16} aria-hidden="true" />
                              <span className="sent-document-name">{document.name}</span>
                              {document.pageCount ? (
                                <span className="sent-document-pages">
                                  {document.pageCount} {document.pageCount === 1 ? 'page' : 'pages'}
                                </span>
                              ) : null}
                            </button>
                          ))}
                          {turn.thumbnails?.length ? (
                            <div className="sent-photos">
                              {turn.thumbnails.map((src, index) => (
                                <button
                                  type="button"
                                  key={index}
                                  className="sent-photo"
                                  aria-label={'View photo ' + (index + 1)}
                                  onClick={() =>
                                    setViewing({
                                      name: 'Photo ' + (index + 1),
                                      kind: 'photo',
                                      url: turn.photoUrls?.[index],
                                      fallback: src,
                                    })
                                  }
                                >
                                  <img src={src} alt="" />
                                </button>
                              ))}
                            </div>
                          ) : null}
                          {turn.text}
                        </div>
                        <div
                          className={
                            'ayu-message group' +
                            (turn.reply.status === 'safety_response'
                              ? ' safety-message p-[.7rem_.9rem] rounded-[.625rem]'
                              : '')
                          }
                        >
                          {turn.reply.status === 'safety_response' && (
                            <strong>Safety guidance</strong>
                          )}
                          {actualModule === 'tann' &&
                            onSaveTakeaway &&
                            (citedSources(turn.reply).length > 0 ||
                              (turn.reply.labMarkers?.length ?? 0) > 0 ||
                              cleanReplyText(turn.reply.text).length >= 340) &&
                            turn.reply.status !== 'safety_response' && (
                              <button
                                className="save-takeaway"
                                type="button"
                                disabled={savedTakeawayIds.includes(session.id + '-' + turn.id)}
                                onClick={() => {
                                  onSaveTakeaway(
                                    cleanReplyText(turn.reply.text),
                                    citedSources(turn.reply).map((s) => s.id),
                                  );
                                  setSavedTakeawayIds((ids) => [
                                    ...ids,
                                    session.id + '-' + turn.id,
                                  ]);
                                }}
                              >
                                {savedTakeawayIds.includes(session.id + '-' + turn.id)
                                  ? 'Takeaway saved'
                                  : 'Save takeaway'}
                              </button>
                            )}
                          {actualModule === 'tann' && <UrgencyMarker level={turn.reply.urgency} />}
                          <ReplyText
                            text={cleanReplyText(turn.reply.text)}
                            immediate={turn.reply.status === 'safety_response' || turn.streamed}
                          />
                          {turn.reply.status === 'truncated' && (
                            <small>The service returned a shortened reply.</small>
                          )}
                          {actualModule === 'tann' && (
                            <LabReportCard markers={turn.reply.labMarkers} />
                          )}
                          {actualModule === 'tann' && showsSources(turn.reply) && (
                            <SourceBadge reply={turn.reply} />
                          )}
                          {actualModule === 'tann' && showsSources(turn.reply) ? (
                            <MessageSources
                              module={actualModule}
                              reply={turn.reply}
                              actions={<MessageActions text={cleanReplyText(turn.reply.text)} />}
                            />
                          ) : (
                            <MessageActions text={cleanReplyText(turn.reply.text)} />
                          )}
                        </div>
                      </div>
                    ))}
                    {pending === 'send' && (
                      <div className="user-message justify-self-end flex flex-col items-start gap-1.5 pending-message">
                        {conversation.submittedDocuments.map((doc, index) => (
                          <span
                            key={index}
                            className="mb-2 inline-flex max-w-full rounded-lg border border-white/30 px-3 py-1 text-sm [overflow-wrap:anywhere]"
                          >
                            📄 {doc.name}
                            {doc.pageCount
                              ? ' · ' + doc.pageCount + (doc.pageCount === 1 ? ' page' : ' pages')
                              : ''}
                          </span>
                        ))}
                        {conversation.submittedThumbnails?.map((src, index) => (
                          <img
                            key={index}
                            src={src}
                            alt="Uploaded attachment"
                            className="mb-2 max-h-40 max-w-full rounded-lg"
                          />
                        ))}
                        {submitted}
                      </div>
                    )}
                    {pending === 'send' && !partial && (
                      <div
                        className="ayu-message thinking-message inline-flex max-w-full items-center gap-2 px-3.5 py-2 rounded-2xl w-fit [overflow-wrap:anywhere]"
                        role="status"
                      >
                        {actualModule === 'tann' &&
                        conversation.progress.length &&
                        !conversation.submittedDocuments.length &&
                        conversation.submittedAttachmentKind !== 'photo' ? (
                          <ReplyProgressSteps steps={conversation.progress} />
                        ) : (
                          <span className="min-w-0">
                            {conversation.submittedDocuments.length
                              ? `Reviewing ${conversation.submittedDocuments[0].name}…`
                              : actualModule === 'tann' &&
                                  conversation.submittedAttachmentKind === 'photo'
                                ? 'Analyzing image with clinical vision model…'
                                : actualModule === 'mann'
                                  ? 'Typing…'
                                  : 'Thinking'}
                          </span>
                        )}
                        {!noMotion && (
                          <span className="inline-flex items-center" aria-hidden="true">
                            {actualModule === 'tann' ? (
                              <Cardio size="22" stroke="2.5" speed="2" color="#02456d" />
                            ) : (
                              <Mirage size="28" speed="2.5" color="#02456d" />
                            )}
                          </span>
                        )}
                      </div>
                    )}
                    {partial && (
                      <div className="ayu-message" aria-live="off">
                        {!pending && <strong>Incomplete reply</strong>}
                        {partial}
                      </div>
                    )}
                  </>
                )}
              </div>
              <AttachmentViewer item={viewing} onClose={() => setViewing(null)} />
              <footer ref={composer} className="chat-composer-dock">
                <form
                  className="chat-composer grid"
                  onSubmit={(e) => void submit(e)}
                  aria-label="Message composer"
                >
                  {!online && (
                    <p className="notice" role="status">
                      You’re offline. Your draft will stay here until you reconnect.
                    </p>
                  )}
                  {problem && (
                    <div className="error" role="alert">
                      {problem.message}
                      {problem.retry && online && draft.trim() && !pending && (
                        <button
                          className="text-button"
                          type="button"
                          onClick={() => void submit(undefined, voiceActive)}
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  )}
                  {(expired || restartRequired) && (
                    <button
                      className="secondary chat-restart justify-self-start"
                      type="button"
                      disabled={!!pending || (!online && !expired)}
                      onClick={() => {
                        setSelection(session.profileId);
                        setMode(session.mode);
                        void end({ keepDraft: true });
                      }}
                    >
                      Start a new chat
                    </button>
                  )}
                  {hasContext && !expired && (
                    <label className="switch-line context-setting">
                      <input
                        type="checkbox"
                        checked={savedContext}
                        onChange={(e) => setSavedContext(e.target.checked)}
                      />{' '}
                      Use eligible saved context
                    </label>
                  )}
                  {closing && speechActive ? null : geminiLive ? null : speechActive &&
                    (serverStt || browserVoice) ? (
                    <VoiceStageBoundary
                      onExit={() => {
                        setDictating(false);
                        if (voiceActive) onVoice?.();
                      }}
                    >
                      <ConversationVoice
                        capability={{
                          ...voiceCapability,
                          enabled: serverStt,
                          stt: serverStt,
                          localStt,
                          model: voiceCapability?.model ?? 'browser',
                          edge: voiceCapability?.edge ?? false,
                          browserPlayback: voiceCapability?.browserPlayback ?? browserVoice,
                        }}
                        module={actualModule}
                        persona={persona ?? 'feminine'}
                        language={replyLanguage}
                        consent={externalConsent}
                        setDraft={setDraft}
                        draft={draft}
                        turn={turns.at(-1)}
                        pending={pending === 'send'}
                        compact={dictating}
                        stage={voiceStage}
                        onTranscript={(text, languageCode) =>
                          text.trim() && online && (!local?.llm.remote || externalConsent)
                            ? send(
                                text,
                                hasContext && savedContext,
                                externalConsent,
                                replyLanguage === 'auto'
                                  ? (speechLanguageHint(languageCode) ?? replyLanguage)
                                  : replyLanguage,
                                undefined,
                                true,
                              )
                            : Promise.resolve(false)
                        }
                        onDetectedLanguage={(code) => setDictatedLanguage(speechLanguageHint(code))}
                        onBrowserFallback={
                          browserStt
                            ? () => {
                                setDictating(false);
                                toggleBrowserDictation();
                              }
                            : undefined
                        }
                        onDone={() => {
                          setDictating(false);
                          if (voiceActive) {
                            if (pending === 'send') stopWaiting();
                            onVoice?.();
                          }
                        }}
                      />
                    </VoiceStageBoundary>
                  ) : browserListening || browserPaused ? (
                    <section className="composer-dictation input-capsule" aria-label="Dictation">
                      <div className="dictation-input">{draft}</div>
                      <button
                        type="button"
                        className="icon-button speech-round"
                        disabled={browserPaused && browserListening}
                        aria-label={browserPaused ? 'Resume dictation' : 'Pause dictation'}
                        onClick={() => {
                          if (browserPaused) toggleBrowserDictation();
                          else {
                            setBrowserPaused(true);
                            browserDictation.current.stop();
                          }
                        }}
                      >
                        {browserPaused ? <Play size={18} /> : <Pause size={18} />}
                      </button>
                      <button
                        type="button"
                        className="icon-button speech-round composer-mic"
                        aria-label="Stop dictation"
                        onClick={() => {
                          setBrowserPaused(false);
                          browserDictation.current.stop();
                        }}
                      >
                        <Square size={18} />
                      </button>
                    </section>
                  ) : (
                    <>
                      <input
                        ref={uploadInput}
                        type="file"
                        hidden
                        multiple
                        aria-label="Choose chat attachment"
                        onChange={(e) => void chooseFiles(e.target.files)}
                      />
                      {readingFile && <p role="status">Reading attachment…</p>}
                      {attachmentError && <p role="alert">{attachmentError}</p>}
                      <div
                        className="composer-actions input-capsule"
                        data-multiline={multiline}
                        data-attachments={attachedFiles.length > 0}
                      >
                        {displayedFiles.length > 0 && (
                          <div className="attachment-tray">
                            {trayEdges.left && (
                              <button
                                type="button"
                                className="attachment-scroll attachment-scroll-left"
                                aria-label="Scroll attachments left"
                                onClick={() =>
                                  tray.current?.scrollBy({
                                    left: -220,
                                    behavior: noMotion ? 'instant' : 'smooth',
                                  })
                                }
                              >
                                <ChevronLeft size={16} />
                              </button>
                            )}
                            <div
                              className="attachment-previews"
                              ref={tray}
                              role="region"
                              aria-label="Attached files"
                              tabIndex={0}
                            >
                              {displayedFiles.map((file) => {
                                const photo = !file.isDocument && file.kind === 'image';
                                const name = file.originalName ?? file.name;
                                const pdf = /\.pdf$/i.test(name) || Boolean(file.pageCount);
                                return (
                                  <div
                                    key={file.fileId ?? file.id}
                                    className={
                                      'attachment-card ' +
                                      (photo ? 'attachment-photo' : 'attachment-document')
                                    }
                                  >
                                    <button
                                      type="button"
                                      className="attachment-open"
                                      aria-label={'View ' + name}
                                      onClick={() =>
                                        setViewing({
                                          name,
                                          kind: photo ? 'photo' : pdf ? 'pdf' : 'text',
                                          url: file.previewUrl,
                                          fallback: photo ? file.thumbnail : undefined,
                                        })
                                      }
                                    />
                                    {photo ? (
                                      <img
                                        src={
                                          file.thumbnail ??
                                          'data:' + file.mimeType + ';base64,' + file.data
                                        }
                                        alt={name}
                                      />
                                    ) : (
                                      <>
                                        <span className="attachment-filename">{name}</span>
                                        <span className="attachment-file-details">
                                          <b data-pdf={pdf}>{pdf ? 'PDF' : 'TXT'}</b>
                                          {file.pageCount
                                            ? file.pageCount + ' pages'
                                            : pdf
                                              ? 'PDF'
                                              : 'Text file'}
                                        </span>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      className="attachment-remove"
                                      disabled={Boolean(pending)}
                                      aria-label={'Remove attachment ' + name}
                                      onClick={() =>
                                        setAttachedFiles((items) =>
                                          items.filter(
                                            (item) =>
                                              (item.fileId ?? item.id) !== (file.fileId ?? file.id),
                                          ),
                                        )
                                      }
                                    >
                                      ×
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                            {trayEdges.right && (
                              <button
                                type="button"
                                className="attachment-scroll attachment-scroll-right"
                                aria-label="Scroll attachments right"
                                onClick={() =>
                                  tray.current?.scrollBy({
                                    left: 220,
                                    behavior: noMotion ? 'instant' : 'smooth',
                                  })
                                }
                              >
                                <ChevronRight size={16} />
                              </button>
                            )}
                          </div>
                        )}

                        <div
                          ref={attachmentRoot}
                          className="attachment-control relative"
                          onKeyDown={(event) => {
                            if (event.key === 'Escape' && attachments) {
                              event.preventDefault();
                              event.stopPropagation();
                              setAttachments(false);
                              attachmentTrigger.current?.focus();
                            }
                          }}
                        >
                          <AnimateIcon asChild animateOnHover>
                            <button
                              type="button"
                              ref={attachmentTrigger}
                              className="icon-button"
                              data-tooltip="Attachment options"
                              aria-label="Attachment options"
                              disabled={readingFile || Boolean(pending)}
                              aria-expanded={attachments}
                              aria-controls="attachment-options"
                              onClick={() => setAttachments(!attachments)}
                            >
                              <Plus size={20} />
                            </button>
                          </AnimateIcon>
                          {
                            <div
                              inert={!attachments}
                              data-open={attachments}
                              className="attachment-menu w-[min(17.5rem,calc(100vw-3rem))] p-2 rounded-2xl absolute z-2 left-0 bottom-[calc(100%_+_.25rem)] [background:var(--sheet)] [box-shadow:0_8px_30px_#15303c2e]"
                              id="attachment-options"
                            >
                              {attachmentTypes.map(([label, Icon]) => (
                                <AnimateIcon key={label} asChild animateOnHover>
                                  <button
                                    type="button"
                                    className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-left transition-colors duration-150 hover:bg-[#02456d]/8"
                                    disabled={!local || local.llm.provider === 'local'}
                                    onClick={() => {
                                      if (uploadInput.current) {
                                        uploadInput.current.accept =
                                          'image/png,image/jpeg,image/webp,.pdf,.txt';
                                        uploadInput.current.click();
                                      }
                                    }}
                                  >
                                    <Icon size={18} className="shrink-0" />
                                    <span className="flex flex-col gap-1 leading-tight">
                                      <span className="text-[0.95rem] font-medium">{label}</span>
                                      <span className="text-xs opacity-65">
                                        {label === 'Image'
                                          ? 'Up to 12 photos · 15 MB each'
                                          : 'Up to 5 PDFs · 15 MB each'}
                                      </span>
                                    </span>
                                  </button>
                                </AnimateIcon>
                              ))}
                            </div>
                          }
                        </div>
                        <div className="composer-center flex-[1] min-w-0">
                          <label className="sr-only" htmlFor="chat-draft">
                            Message
                          </label>
                          <textarea
                            ref={input}
                            id="chat-draft"
                            value={draft}
                            onChange={(e) => {
                              if (browserListening) {
                                browserDictation.current.dispose();
                                setBrowserListening(false);
                              }
                              setDictatedLanguage(undefined);
                              setDraft(e.target.value);
                            }}
                            maxLength={2000}
                            placeholder="Write a message…"
                            rows={1}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                void submit();
                              }
                            }}
                          />
                        </div>
                        {(serverStt || browserStt) && (
                          <AnimateIcon asChild animateOnHover animation="wiggle">
                            <button
                              type="button"
                              className="icon-button composer-mic"
                              disabled={!!pending || expired || (!externalConsent && !localStt)}
                              aria-label="Dictate message"
                              data-tooltip="Dictate"
                              data-shortcut="Ctrl+Shift+D"
                              onClick={() =>
                                (serverStt && (online || localStt)) || !browserStt
                                  ? setDictating(true)
                                  : toggleBrowserDictation()
                              }
                            >
                              <Mic size={18} animateOnHover animation="wiggle" />
                            </button>
                          </AnimateIcon>
                        )}
                        {(liveAvailable ||
                          serverStt ||
                          browserVoice ||
                          draft.trim() ||
                          attachedFiles.length ||
                          pending === 'send') && (
                          <AnimateIcon asChild animateOnHover>
                            <button
                              className="composer-primary"
                              type="button"
                              aria-label={
                                pending === 'send'
                                  ? 'Stop response'
                                  : draft.trim() || attachedFiles.length
                                    ? 'Send message'
                                    : 'Voice chat'
                              }
                              disabled={
                                readingFile ||
                                (pending === 'send'
                                  ? false
                                  : draft.trim() || attachedFiles.length
                                    ? !online ||
                                      expired ||
                                      restartRequired ||
                                      !!pending ||
                                      Boolean(local?.llm.remote && !externalConsent)
                                    : !(liveAvailable || serverStt || browserVoice) ||
                                      !onVoice ||
                                      expired ||
                                      !!pending ||
                                      (!liveAvailable && !externalConsent && !localStt))
                              }
                              onClick={(event) => {
                                event.preventDefault();
                                if (pending === 'send') stopWaiting();
                                else if (draft.trim() || attachedFiles.length) void submit();
                                else {
                                  browserDictation.current.dispose();
                                  setBrowserListening(false);
                                  onVoice?.();
                                }
                              }}
                            >
                              <AnimatePresence mode="wait" initial={false}>
                                <motion.span
                                  key={
                                    pending === 'send'
                                      ? 'stop'
                                      : draft.trim() || attachedFiles.length
                                        ? 'send'
                                        : 'voice'
                                  }
                                  initial={noMotion ? false : { opacity: 0, scale: 0.8 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={noMotion ? undefined : { opacity: 0, scale: 0.8 }}
                                  transition={{ duration: noMotion ? 0 : 0.16 }}
                                >
                                  {pending === 'send' ? (
                                    <Square size={18} />
                                  ) : draft.trim() || attachedFiles.length ? (
                                    <Send size={19} animateOnHover />
                                  ) : (
                                    <AudioLines size={19} animateOnHover />
                                  )}
                                </motion.span>
                              </AnimatePresence>
                            </button>
                          </AnimateIcon>
                        )}
                      </div>
                    </>
                  )}
                  {browserSpeechError && (
                    <small role="status" className="composer-note">
                      {browserSpeechError}
                    </small>
                  )}
                  {browserListening && (
                    <small role="status" className="composer-note">
                      Listening…
                    </small>
                  )}
                  {local && (
                    <small className="composer-note">
                      Educational guidance only · Avoid sharing personal IDs or medical records.
                    </small>
                  )}
                  {!local && (
                    <small className="composer-note">Voice and dictation are coming soon.</small>
                  )}
                </form>
              </footer>
            </div>
          </div>
        </MotionConfig>
      )}
    </Modal>
  );
}
