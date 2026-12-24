import {
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  getDocsFromServer,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  auth,
  isAdminUser,
  signInWithGoogle,
  logOut,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  escapeHtml,
  renderMarkdown,
  slugify,
  estimateReadTime,
  formatPostDate,
  formatChatTime,
} from './markdown';
import { applyArticleSeo, restoreDefaultSeo } from './seo';
import { initAnalytics } from './analytics';
import { STARTER_POSTS, type PostCategory } from './starterPosts';

const CATEGORIES: PostCategory[] = [
  'Essay Tips',
  'QuestBridge',
  'Common App',
  'Personal Reflections',
  'First-Gen Guides',
];

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface BlogPostDoc {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: PostCategory;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  readTimeMinutes: number;
  status: 'draft' | 'published';
  authorId: string;
  authorName: string;
  createdAtMs: number | null;
  updatedAtMs: number | null;
  publishedAtMs: number | null;
  rawPublishedAt: Timestamp | null;
}

interface ChatThreadDoc {
  id: string;
  visitorUid: string;
  visitorName: string;
  visitorEmail: string;
  status: 'open' | 'closed';
  lastMessagePreview: string;
  lastSenderRole: 'visitor' | 'admin';
  unreadByAdmin: boolean;
  unreadByVisitor: boolean;
  createdAtMs: number | null;
  updatedAtMs: number | null;
}

interface ChatMessageDoc {
  id: string;
  threadId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'visitor' | 'admin';
  text: string;
  createdAtMs: number | null;
}

type AvailabilityStatus = 'open' | 'limited' | 'waitlist' | 'closed';

interface SiteAvailabilityDoc {
  status: AvailabilityStatus;
  label: string;
  spotsText: string;
}

const DEFAULT_AVAILABILITY: SiteAvailabilityDoc = {
  status: 'open',
  label: 'Currently accepting students',
  spotsText: '3 Spots at a time',
};

interface State {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  posts: BlogPostDoc[];
  adminPosts: BlogPostDoc[];
  postsLoaded: boolean;
  activeCategory: string;
  activeReaderSlug: string | null;
  drawerOpen: boolean;
  drawerTab: 'chat' | 'inbox' | 'blog' | 'status' | 'alerts';
  visitorThread: ChatThreadDoc | null;
  visitorMessages: ChatMessageDoc[];
  adminThreads: ChatThreadDoc[];
  selectedThreadId: string | null;
  selectedThreadMessages: ChatMessageDoc[];
  editingPostId: string | null;
  editorPreview: boolean;
  pendingDeletePostId: string | null;
  pendingDeleteThreadId: string | null;
  browserAlertsEnabled: boolean;
  notifyStatus: { ntfyConfigured: boolean; ntfyIssue?: string | null; discordConfigured: boolean } | null;
  availability: SiteAvailabilityDoc;
}

const state: State = {
  authReady: false,
  user: null,
  isAdmin: false,
  posts: [],
  adminPosts: [],
  postsLoaded: false,
  activeCategory: 'All',
  activeReaderSlug: null,
  drawerOpen: false,
  drawerTab: 'chat',
  visitorThread: null,
  visitorMessages: [],
  adminThreads: [],
  selectedThreadId: null,
  selectedThreadMessages: [],
  editingPostId: null,
  editorPreview: false,
  pendingDeletePostId: null,
  pendingDeleteThreadId: null,
  browserAlertsEnabled:
    typeof window !== 'undefined' &&
    window.localStorage.getItem('am_browser_alerts') === '1',
  notifyStatus: null,
  availability: { ...DEFAULT_AVAILABILITY },
};

let visitorThreadUnsub: Unsubscribe | null = null;
let visitorMsgsUnsub: Unsubscribe | null = null;
let adminThreadsUnsub: Unsubscribe | null = null;
let adminMsgsUnsub: Unsubscribe | null = null;
let seenAdminUnreadSnapshot = new Set<string>();
let initialAdminThreadsLoad = true;
let audioCtx: AudioContext | null = null;
let visitorSyncInFlight: string | null = null;
let adminSyncInFlight: string | null = null;
let forceScrollVisitor = false;
let forceScrollAdmin = false;
let openChatSyncTimer: number | null = null;
let openChatSyncRunning = false;
let openChatSyncTick = 0;

function tsToMs(val: unknown): number | null {
  if (val instanceof Timestamp) return val.toMillis();
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return null;
}

function mapPostDoc(id: string, d: Record<string, unknown>): BlogPostDoc {
  return {
    id,
    title: typeof d.title === 'string' ? d.title : '',
    slug: typeof d.slug === 'string' ? d.slug : id,
    excerpt: typeof d.excerpt === 'string' ? d.excerpt : '',
    content: typeof d.content === 'string' ? d.content : '',
    category: (typeof d.category === 'string' ? d.category : 'Essay Tips') as PostCategory,
    tags: Array.isArray(d.tags)
      ? d.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
      : [],
    seoTitle: typeof d.seoTitle === 'string' ? d.seoTitle : '',
    seoDescription: typeof d.seoDescription === 'string' ? d.seoDescription : '',
    readTimeMinutes: typeof d.readTimeMinutes === 'number' ? d.readTimeMinutes : 1,
    status: d.status === 'published' ? 'published' : 'draft',
    authorId: typeof d.authorId === 'string' ? d.authorId : '',
    authorName: typeof d.authorName === 'string' ? d.authorName : 'Aldrich Magpali',
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
    publishedAtMs: tsToMs(d.publishedAt),
    rawPublishedAt: d.publishedAt instanceof Timestamp ? d.publishedAt : null,
  };
}

function mapThreadDoc(id: string, d: Record<string, unknown>): ChatThreadDoc {
  return {
    id,
    visitorUid: typeof d.visitorUid === 'string' ? d.visitorUid : '',
    visitorName: typeof d.visitorName === 'string' ? d.visitorName : 'Visitor',
    visitorEmail: typeof d.visitorEmail === 'string' ? d.visitorEmail : '',
    status: d.status === 'closed' ? 'closed' : 'open',
    lastMessagePreview:
      typeof d.lastMessagePreview === 'string' ? d.lastMessagePreview : '',
    lastSenderRole: d.lastSenderRole === 'admin' ? 'admin' : 'visitor',
    unreadByAdmin: Boolean(d.unreadByAdmin),
    unreadByVisitor: Boolean(d.unreadByVisitor),
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

function mapMessageDoc(id: string, d: Record<string, unknown>): ChatMessageDoc {
  return {
    id,
    threadId: typeof d.threadId === 'string' ? d.threadId : '',
    senderUid: typeof d.senderUid === 'string' ? d.senderUid : '',
    senderName: typeof d.senderName === 'string' ? d.senderName : 'Sender',
    senderRole: d.senderRole === 'admin' ? 'admin' : 'visitor',
    text: typeof d.text === 'string' ? d.text : '',
    createdAtMs: tsToMs(d.createdAt),
  };
}

function showInlineToast(targetId: string, msg: string, isError = false) {
  const el = document.getElementById(targetId);
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('is-error', isError);
  el.classList.add('is-visible');
  if (!isError) {
    window.setTimeout(() => {
      if (el.textContent === msg) el.classList.remove('is-visible');
    }, 5500);
  }
}

function playNotificationChime() {
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return;
      audioCtx = new Ctor();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.36);
  } catch {
    // Audio playback may be blocked until user interaction.
  }
}

function triggerBrowserNotification(title: string, body: string) {
  if (!state.browserAlertsEnabled) return;
  playNotificationChime();
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      const n = new Notification(title, { body });
      n.onclick = () => {
        window.focus();
        state.drawerOpen = true;
        state.drawerTab = 'inbox';
        renderDrawer();
        n.close();
      };
    } catch {
      // Ignore if environment blocks browser notifications.
    }
  }
}

async function fetchNotifyStatus() {
  try {
    const resp = await fetch('/api/notify-status');
    if (resp.ok) {
      state.notifyStatus = (await resp.json()) as {
        ntfyConfigured: boolean;
        ntfyIssue?: string | null;
        discordConfigured: boolean;
      };
    }
  } catch {
    state.notifyStatus = null;
  }
}

async function loadPublicPosts() {
  try {
    const q = query(
      collection(db, 'posts'),
      where('status', '==', 'published'),
      limit(24)
    );
    const snap = await getDocs(q);
    state.posts = snap.docs
      .map((d) => mapPostDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.publishedAtMs ?? b.updatedAtMs ?? 0) - (a.publishedAtMs ?? a.updatedAtMs ?? 0));
    state.postsLoaded = true;
    renderBlogSection();

    if (state.activeReaderSlug) {
      const match = state.posts.find((p) => p.slug === state.activeReaderSlug);
      if (match) openReader(match);
    }
  } catch (err) {
    state.postsLoaded = true;
    renderBlogSection();
    try {
      handleFirestoreError(err, OperationType.LIST, 'posts');
    } catch {
      // Logged with structured FirestoreErrorInfo.
    }
  }
}

async function loadAdminPosts() {
  if (!state.isAdmin) return;
  try {
    const q = query(collection(db, 'posts'), limit(50));
    const snap = await getDocs(q);
    state.adminPosts = snap.docs
      .map((d) => mapPostDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
    renderBlogStudioTab();
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, 'posts');
    } catch {
      // Logged with structured context.
    }
  }
}

function renderBlogSection() {
  const container = document.getElementById('blog-list');
  const filterBar = document.getElementById('blog-filters');
  const ownerBtn = document.getElementById('open-blog-studio-btn');
  if (ownerBtn) {
    ownerBtn.hidden = !state.isAdmin;
  }
  if (!container || !filterBar) return;

  const usedCats = Array.from(new Set(state.posts.map((p) => p.category)));
  const tabs = ['All', ...usedCats];

  if (state.posts.length > 0 && usedCats.length > 0) {
    filterBar.innerHTML = tabs
      .map(
        (cat) =>
          `<button type="button" class="blog-filter-btn${state.activeCategory === cat ? ' is-active' : ''}" data-blog-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
      )
      .join('');
    filterBar.querySelectorAll<HTMLButtonElement>('[data-blog-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeCategory = btn.dataset.blogCat || 'All';
        renderBlogSection();
      });
    });
  } else {
    filterBar.innerHTML = '';
  }

  if (!state.postsLoaded) {
    container.innerHTML = '<p class="blog-empty">Loading articles…</p>';
    return;
  }

  const filtered =
    state.activeCategory === 'All'
      ? state.posts
      : state.posts.filter((p) => p.category === state.activeCategory);

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="blog-empty-box">
        <p class="blog-empty-title">Articles coming soon.</p>
        <p class="blog-empty-copy">
          I’ll be sharing honest guides on Common App and QuestBridge personal statements, voice-first revision checklists, and reflections from first-gen admissions.
          ${state.isAdmin ? ' Open Blog Studio above to publish your first article or import starter drafts.' : ''}
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map(
      (post) => `
      <article class="blog-card">
        <div class="blog-card-top">
          <p class="blog-card-meta">${escapeHtml(post.category)} · ${escapeHtml(formatPostDate(post.publishedAtMs))} · ${post.readTimeMinutes} min read</p>
          <h3 class="blog-card-title">
            <button type="button" class="blog-card-link" data-open-slug="${escapeHtml(post.slug)}">${escapeHtml(post.title)}</button>
          </h3>
          <p class="blog-card-excerpt">${escapeHtml(post.excerpt)}</p>
        </div>
        <div class="blog-card-foot">
          <button type="button" class="u-link blog-read-btn" data-open-slug="${escapeHtml(post.slug)}">Read article &rarr;</button>
        </div>
      </article>
    `
    )
    .join('');

  container.querySelectorAll<HTMLButtonElement>('[data-open-slug]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.dataset.openSlug;
      const post = state.posts.find((p) => p.slug === slug);
      if (post) openReader(post);
    });
  });
}

function openReader(post: BlogPostDoc) {
  const modal = document.getElementById('article-modal');
  const body = document.getElementById('article-modal-body');
  if (!modal || !body) return;

  state.activeReaderSlug = post.slug;
  const nextUrl = `${window.location.pathname}?post=${encodeURIComponent(post.slug)}`;
  window.history.replaceState({}, '', nextUrl);
  applyArticleSeo(post);

  const tagsHtml = post.tags.length
    ? `<div class="article-tags">${post.tags.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}</div>`
    : '';

  body.innerHTML = `
    <p class="article-kicker">${escapeHtml(post.category)} · ${escapeHtml(formatPostDate(post.publishedAtMs))} · ${post.readTimeMinutes} min read</p>
    <h1 class="article-title" id="article-modal-title">${escapeHtml(post.title)}</h1>
    <p class="article-byline">By ${escapeHtml(post.authorName)}</p>
    <div class="article-prose">${renderMarkdown(post.content)}</div>
    ${tagsHtml}
    <div class="article-cta">
      <div>
        <p class="article-cta-title">Working on your own personal statement?</p>
        <p class="article-cta-copy">Get structured, voice-first feedback across three clear tiers — or message me directly in live chat.</p>
      </div>
      <div class="article-cta-actions">
        <a href="#tiers" class="btn btn--solid btn--small" id="article-cta-tiers">Compare tiers</a>
        <button type="button" class="btn btn--quiet btn--small" id="article-copy-link">Copy link</button>
      </div>
    </div>
    <p class="article-copy-status" id="article-copy-status" role="status" aria-live="polite"></p>
  `;

  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');

  document.getElementById('article-cta-tiers')?.addEventListener('click', () => {
    closeReader();
  });

  document.getElementById('article-copy-link')?.addEventListener('click', async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?post=${encodeURIComponent(post.slug)}`;
    const status = document.getElementById('article-copy-status');
    try {
      await navigator.clipboard.writeText(shareUrl);
      if (status) status.textContent = 'Article link copied to clipboard.';
    } catch {
      if (status) status.textContent = shareUrl;
    }
  });
}

function closeReader() {
  const modal = document.getElementById('article-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
  state.activeReaderSlug = null;
  window.history.replaceState({}, '', window.location.pathname);
  restoreDefaultSeo();
}

function clearRealtimeListeners() {
  if (visitorThreadUnsub) {
    visitorThreadUnsub();
    visitorThreadUnsub = null;
  }
  if (visitorMsgsUnsub) {
    visitorMsgsUnsub();
    visitorMsgsUnsub = null;
  }
  if (adminThreadsUnsub) {
    adminThreadsUnsub();
    adminThreadsUnsub = null;
  }
  if (adminMsgsUnsub) {
    adminMsgsUnsub();
    adminMsgsUnsub = null;
  }
  seenAdminUnreadSnapshot = new Set();
  initialAdminThreadsLoad = true;
  visitorSyncInFlight = null;
  adminSyncInFlight = null;
  stopOpenChatSync();
}

function stopOpenChatSync() {
  if (openChatSyncTimer !== null) {
    window.clearTimeout(openChatSyncTimer);
    openChatSyncTimer = null;
  }
  openChatSyncTick = 0;
}

function updateInboxTabLabel() {
  const btn = document.querySelector<HTMLButtonElement>('[data-drawer-tab="inbox"]');
  if (!btn || !state.isAdmin) return;
  const unread = state.adminThreads.filter((t) => t.unreadByAdmin).length;
  btn.textContent = `Inbox${unread > 0 ? ` (${unread})` : ''}`;
}

function shouldRunOpenChatSync(): boolean {
  if (!state.drawerOpen || !state.user || !state.user.emailVerified) return false;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false;
  if (state.isAdmin) return state.drawerTab === 'inbox';
  return state.drawerTab === 'chat';
}

function scheduleOpenChatSync(delayMs = 2500) {
  if (openChatSyncTimer !== null) {
    window.clearTimeout(openChatSyncTimer);
    openChatSyncTimer = null;
  }
  if (!shouldRunOpenChatSync()) return;
  openChatSyncTimer = window.setTimeout(() => {
    openChatSyncTimer = null;
    void runOpenChatSyncTick();
  }, delayMs);
}

function refreshOpenChatSync() {
  if (shouldRunOpenChatSync()) {
    scheduleOpenChatSync(150);
  } else {
    stopOpenChatSync();
  }
}

async function runOpenChatSyncTick() {
  if (!shouldRunOpenChatSync() || openChatSyncRunning) {
    if (shouldRunOpenChatSync()) scheduleOpenChatSync(2500);
    return;
  }
  const user = state.user;
  if (!user) return;

  openChatSyncRunning = true;
  openChatSyncTick += 1;

  try {
    if (!state.isAdmin && state.drawerTab === 'chat') {
      const current = state.visitorThread;
      if (current) {
        const snap = await getDocFromServer(doc(db, 'chatThreads', current.id));
        if (!snap.exists()) {
          state.visitorThread = null;
          state.visitorMessages = [];
          updateLauncherBadge();
          if (state.drawerOpen && state.drawerTab === 'chat') renderChatTab();
        } else {
          const next = mapThreadDoc(
            snap.id,
            snap.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
          );
          const metaChanged =
            next.updatedAtMs !== current.updatedAtMs ||
            next.lastMessagePreview !== current.lastMessagePreview ||
            next.status !== current.status ||
            next.unreadByVisitor !== current.unreadByVisitor;
          state.visitorThread = next;
          if (metaChanged) updateLauncherBadge();
          if (next.unreadByVisitor && state.drawerOpen && state.drawerTab === 'chat') {
            void markVisitorThreadRead(next.id);
          }
          if (
            next.updatedAtMs !== current.updatedAtMs ||
            next.lastMessagePreview !== current.lastMessagePreview ||
            state.visitorMessages.length === 0
          ) {
            await reconcileMessagesFromServer(next.id, 'visitor');
          } else if (next.status !== current.status && state.drawerOpen && state.drawerTab === 'chat') {
            renderChatTab();
          }
        }
      } else {
        const threadsQ = query(
          collection(db, 'chatThreads'),
          where('visitorUid', '==', user.uid),
          limit(10)
        );
        const snap = await getDocsFromServer(threadsQ);
        if (!snap.empty) {
          const sorted = snap.docs
            .map((d) =>
              mapThreadDoc(
                d.id,
                d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
              )
            )
            .sort((a, b) => {
              if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
              return (
                (b.updatedAtMs ?? b.createdAtMs ?? 0) -
                (a.updatedAtMs ?? a.createdAtMs ?? 0)
              );
            });
          state.visitorThread = sorted[0];
          updateLauncherBadge();
          await reconcileMessagesFromServer(sorted[0].id, 'visitor');
          if (state.drawerOpen && state.drawerTab === 'chat') renderChatTab();
        }
      }
    } else if (state.isAdmin && state.drawerTab === 'inbox') {
      const selectedId = state.selectedThreadId;
      if (selectedId) {
        const current = state.adminThreads.find((t) => t.id === selectedId) || null;
        const snap = await getDocFromServer(doc(db, 'chatThreads', selectedId));
        if (snap.exists()) {
          const next = mapThreadDoc(
            snap.id,
            snap.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
          );
          const changed =
            !current ||
            next.updatedAtMs !== current.updatedAtMs ||
            next.lastMessagePreview !== current.lastMessagePreview ||
            next.status !== current.status ||
            next.unreadByAdmin !== current.unreadByAdmin;
          if (changed) {
            state.adminThreads = state.adminThreads
              .map((t) => (t.id === next.id ? next : t))
              .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
            updateLauncherBadge();
            updateInboxTabLabel();
          }
          if (
            !current ||
            next.updatedAtMs !== current.updatedAtMs ||
            next.lastMessagePreview !== current.lastMessagePreview ||
            state.selectedThreadMessages.length === 0
          ) {
            await reconcileMessagesFromServer(selectedId, 'admin');
          } else if (changed && state.drawerOpen && state.drawerTab === 'inbox') {
            renderInboxTab();
          }
        }
      }

      // Periodically refresh the inbox thread list while open so new chats appear live.
      if (openChatSyncTick % 2 === 0 || !selectedId) {
        const snap = await getDocsFromServer(query(collection(db, 'chatThreads'), limit(40)));
        const nextList = snap.docs
          .map((d) =>
            mapThreadDoc(
              d.id,
              d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
            )
          )
          .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));

        const prevSig = state.adminThreads
          .map((t) => `${t.id}:${t.updatedAtMs ?? 0}:${t.unreadByAdmin ? 1 : 0}:${t.status}`)
          .join('|');
        const nextSig = nextList
          .map((t) => `${t.id}:${t.updatedAtMs ?? 0}:${t.unreadByAdmin ? 1 : 0}:${t.status}`)
          .join('|');

        if (nextSig !== prevSig) {
          for (const t of nextList) {
            if (t.unreadByAdmin) {
              const key = `${t.id}:${t.updatedAtMs ?? 0}`;
              if (!initialAdminThreadsLoad && !seenAdminUnreadSnapshot.has(key)) {
                seenAdminUnreadSnapshot.add(key);
                triggerBrowserNotification(
                  `New chat from ${t.visitorName}`,
                  t.lastMessagePreview
                );
                break;
              }
            }
          }
          state.adminThreads = nextList;
          updateLauncherBadge();
          updateInboxTabLabel();
          if (state.drawerOpen && state.drawerTab === 'inbox') renderInboxTab();
        }
      }
    }
  } catch {
    // Non-fatal; retry on the next open-drawer sync cycle.
  } finally {
    openChatSyncRunning = false;
    if (shouldRunOpenChatSync()) scheduleOpenChatSync(2500);
  }
}

function sortMessages(msgs: ChatMessageDoc[]): ChatMessageDoc[] {
  return msgs.slice().sort((a, b) => {
    const at = a.createdAtMs ?? Number.MAX_SAFE_INTEGER;
    const bt = b.createdAtMs ?? Number.MAX_SAFE_INTEGER;
    if (at !== bt) return at - bt;
    return a.id.localeCompare(b.id);
  });
}

function getLatestMessageMs(msgs: ChatMessageDoc[]): number {
  let max = 0;
  for (const m of msgs) {
    if (m.createdAtMs && m.createdAtMs > max) max = m.createdAtMs;
  }
  return max;
}

function isNearBottom(el: HTMLElement): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < 100;
}

async function reconcileMessagesFromServer(
  threadId: string,
  role: 'visitor' | 'admin'
) {
  if (role === 'visitor') {
    if (visitorSyncInFlight === threadId || state.visitorThread?.id !== threadId) return;
    visitorSyncInFlight = threadId;
  } else {
    if (adminSyncInFlight === threadId || state.selectedThreadId !== threadId) return;
    adminSyncInFlight = threadId;
  }

  try {
    const msgsQ = query(
      collection(db, 'chatThreads', threadId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocsFromServer(msgsQ);
    const nextMsgs = sortMessages(
      snap.docs.map((m) =>
        mapMessageDoc(
          m.id,
          m.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
        )
      )
    );

    if (role === 'visitor' && state.visitorThread?.id === threadId) {
      const prevCount = state.visitorMessages.length;
      const prevLastId = state.visitorMessages[prevCount - 1]?.id;
      const nextLastId = nextMsgs[nextMsgs.length - 1]?.id;
      if (nextMsgs.length !== prevCount || nextLastId !== prevLastId) {
        state.visitorMessages = nextMsgs;
        if (state.drawerOpen && state.drawerTab === 'chat') renderChatTab();
      }
    } else if (role === 'admin' && state.selectedThreadId === threadId) {
      const prevCount = state.selectedThreadMessages.length;
      const prevLastId = state.selectedThreadMessages[prevCount - 1]?.id;
      const nextLastId = nextMsgs[nextMsgs.length - 1]?.id;
      if (nextMsgs.length !== prevCount || nextLastId !== prevLastId) {
        state.selectedThreadMessages = nextMsgs;
        if (state.drawerOpen && state.drawerTab === 'inbox') renderInboxTab();
      }
    }
  } catch {
    // Non-fatal fallback; the active onSnapshot listener remains attached.
  } finally {
    if (role === 'visitor' && visitorSyncInFlight === threadId) {
      visitorSyncInFlight = null;
    } else if (role === 'admin' && adminSyncInFlight === threadId) {
      adminSyncInFlight = null;
    }
  }
}

function updateLauncherBadge() {
  const badge = document.getElementById('chat-unread-badge');
  if (!badge) return;
  let count = 0;
  if (state.isAdmin) {
    count = state.adminThreads.filter((t) => t.unreadByAdmin).length;
  } else if (state.visitorThread?.unreadByVisitor) {
    count = 1;
  }
  badge.hidden = count === 0;
  badge.textContent = count > 9 ? '9+' : String(count);
}

function subscribeVisitorChat(user: User) {
  const threadsQ = query(
    collection(db, 'chatThreads'),
    where('visitorUid', '==', user.uid),
    limit(10)
  );
  visitorThreadUnsub = onSnapshot(
    threadsQ,
    (snap) => {
      if (snap.empty) {
        state.visitorThread = null;
        state.visitorMessages = [];
        if (visitorMsgsUnsub) {
          visitorMsgsUnsub();
          visitorMsgsUnsub = null;
        }
        updateLauncherBadge();
        if (state.drawerOpen && state.drawerTab === 'chat') renderChatTab();
        return;
      }

      const sortedThreads = snap.docs
        .map((d) =>
          mapThreadDoc(
            d.id,
            d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
          )
        )
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
          return (
            (b.updatedAtMs ?? b.createdAtMs ?? 0) -
            (a.updatedAtMs ?? a.createdAtMs ?? 0)
          );
        });

      const thread = sortedThreads[0];
      const threadChanged = state.visitorThread?.id !== thread.id;
      const prevUpdatedAt = state.visitorThread?.updatedAtMs ?? 0;
      state.visitorThread = thread;
      updateLauncherBadge();

      if (thread.unreadByVisitor && state.drawerOpen && state.drawerTab === 'chat') {
        void markVisitorThreadRead(thread.id);
      }

      if (threadChanged || !visitorMsgsUnsub) {
        if (visitorMsgsUnsub) visitorMsgsUnsub();
        state.visitorMessages = [];
        const activeThreadId = thread.id;
        const msgsQ = query(
          collection(db, 'chatThreads', activeThreadId, 'messages'),
          orderBy('createdAt', 'asc'),
          limit(100)
        );
        visitorMsgsUnsub = onSnapshot(
          msgsQ,
          (msgSnap) => {
            if (state.visitorThread?.id !== activeThreadId) return;
            state.visitorMessages = sortMessages(
              msgSnap.docs.map((m) =>
                mapMessageDoc(
                  m.id,
                  m.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
                )
              )
            );
            if (state.drawerOpen && state.drawerTab === 'chat') renderChatTab();
          },
          (err) => {
            if (state.drawerOpen && state.drawerTab === 'chat') {
              showInlineToast('chat-feedback', 'Live updates paused — reopen chat to refresh.', true);
            }
            try {
              handleFirestoreError(
                err,
                OperationType.LIST,
                `chatThreads/${activeThreadId}/messages`
              );
            } catch {
              // Structured error logged.
            }
          }
        );
      } else {
        // Reconcile once if thread metadata advanced ahead of the subcollection listener.
        const latestLoadedMs = getLatestMessageMs(state.visitorMessages);
        const nextUpdatedAt = thread.updatedAtMs ?? 0;
        if (
          (nextUpdatedAt > prevUpdatedAt && nextUpdatedAt > latestLoadedMs) ||
          state.visitorMessages.length === 0
        ) {
          void reconcileMessagesFromServer(thread.id, 'visitor');
        }
        if (state.drawerOpen && state.drawerTab === 'chat') {
          renderChatTab();
        }
      }
    },
    (err) => {
      if (state.drawerOpen && state.drawerTab === 'chat') {
        showInlineToast('chat-feedback', 'Could not sync chat. Please reopen in a moment.', true);
      }
      try {
        handleFirestoreError(err, OperationType.LIST, 'chatThreads');
      } catch {
        // Structured error logged.
      }
    }
  );
}

async function markVisitorThreadRead(threadId: string) {
  try {
    await updateDoc(doc(db, 'chatThreads', threadId), {
      unreadByVisitor: false,
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.UPDATE, `chatThreads/${threadId}`);
    } catch {
      // Structured error logged.
    }
  }
}

function subscribeAdminInbox() {
  const q = query(collection(db, 'chatThreads'), limit(40));
  adminThreadsUnsub = onSnapshot(
    q,
    (snap) => {
      const prevSelectedUpdated =
        state.adminThreads.find((t) => t.id === state.selectedThreadId)?.updatedAtMs ?? 0;

      const next = snap.docs
        .map((d) =>
          mapThreadDoc(
            d.id,
            d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
          )
        )
        .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));

      const nextUnreadKeys = new Set<string>();
      let newestUnread: ChatThreadDoc | null = null;
      for (const t of next) {
        if (t.unreadByAdmin) {
          const key = `${t.id}:${t.updatedAtMs ?? 0}`;
          nextUnreadKeys.add(key);
          if (!initialAdminThreadsLoad && !seenAdminUnreadSnapshot.has(key)) {
            newestUnread = t;
          }
        }
      }
      seenAdminUnreadSnapshot = nextUnreadKeys;
      initialAdminThreadsLoad = false;

      state.adminThreads = next;
      updateLauncherBadge();

      if (newestUnread) {
        triggerBrowserNotification(
          `New chat from ${newestUnread.visitorName}`,
          newestUnread.lastMessagePreview
        );
      }

      if (
        state.selectedThreadId &&
        !next.some((t) => t.id === state.selectedThreadId)
      ) {
        state.selectedThreadId = null;
        state.selectedThreadMessages = [];
      } else if (state.selectedThreadId) {
        const currentThread = next.find((t) => t.id === state.selectedThreadId);
        const latestLoadedMs = getLatestMessageMs(state.selectedThreadMessages);
        const nextSelectedUpdated = currentThread?.updatedAtMs ?? 0;
        if (
          nextSelectedUpdated > prevSelectedUpdated &&
          nextSelectedUpdated > latestLoadedMs
        ) {
          void reconcileMessagesFromServer(state.selectedThreadId, 'admin');
        }
      }

      if (state.drawerOpen && state.drawerTab === 'inbox') {
        renderInboxTab();
      }
    },
    (err) => {
      if (state.drawerOpen && state.drawerTab === 'inbox') {
        showInlineToast('inbox-feedback', 'Could not sync inbox. Please reopen in a moment.', true);
      }
      try {
        handleFirestoreError(err, OperationType.LIST, 'chatThreads');
      } catch {
        // Structured error logged.
      }
    }
  );
}

function selectAdminThread(threadId: string) {
  state.selectedThreadId = threadId;
  state.selectedThreadMessages = [];
  forceScrollAdmin = true;
  if (adminMsgsUnsub) {
    adminMsgsUnsub();
    adminMsgsUnsub = null;
  }

  const thread = state.adminThreads.find((t) => t.id === threadId);
  if (thread?.unreadByAdmin) {
    updateDoc(doc(db, 'chatThreads', threadId), {
      unreadByAdmin: false,
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `chatThreads/${threadId}`);
      } catch {
        // Logged.
      }
    });
  }

  const msgsQ = query(
    collection(db, 'chatThreads', threadId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  adminMsgsUnsub = onSnapshot(
    msgsQ,
    (snap) => {
      if (state.selectedThreadId !== threadId) return;
      state.selectedThreadMessages = sortMessages(
        snap.docs.map((m) =>
          mapMessageDoc(
            m.id,
            m.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
          )
        )
      );
      if (state.drawerOpen && state.drawerTab === 'inbox') {
        renderInboxTab();
      }
    },
    (err) => {
      if (state.drawerOpen && state.drawerTab === 'inbox') {
        showInlineToast('inbox-feedback', 'Live updates paused — reselect thread to refresh.', true);
      }
      try {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `chatThreads/${threadId}/messages`
        );
      } catch {
        // Logged.
      }
    }
  );
  renderInboxTab();
}

async function sendVisitorMessage(textRaw: string) {
  const user = state.user;
  if (!user || !user.email || !user.emailVerified) return;
  const text = textRaw.trim().slice(0, 2000);
  if (!text) return;

  const preview = text.slice(0, 160);
  const displayName = (user.displayName || user.email.split('@')[0] || 'Visitor').slice(0, 80);
  const existingThread = state.visitorThread;
  const threadId = existingThread ? existingThread.id : `t_${user.uid.slice(0, 24)}_${Date.now().toString(36)}`;
  const msgId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  const threadRef = doc(db, 'chatThreads', threadId);
  const msgRef = doc(db, 'chatThreads', threadId, 'messages', msgId);
  const batch = writeBatch(db);

  if (!existingThread) {
    batch.set(threadRef, {
      visitorUid: user.uid,
      visitorName: displayName,
      visitorEmail: user.email,
      status: 'open',
      lastMessagePreview: preview,
      lastSenderRole: 'visitor',
      unreadByAdmin: true,
      unreadByVisitor: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(threadRef, {
      lastMessagePreview: preview,
      lastSenderRole: 'visitor',
      unreadByAdmin: true,
      unreadByVisitor: false,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(msgRef, {
    threadId,
    senderUid: user.uid,
    senderName: displayName,
    senderRole: 'visitor',
    text,
    createdAt: serverTimestamp(),
  });

  forceScrollVisitor = true;
  try {
    await batch.commit();
  } catch (err) {
    forceScrollVisitor = false;
    showInlineToast('chat-feedback', 'Could not send message. Please try again.', true);
    handleFirestoreError(err, OperationType.WRITE, `chatThreads/${threadId}`);
  }

  // Relay phone notification via server endpoint (non-blocking).
  try {
    const idToken = await user.getIdToken();
    await fetch('/api/notify-chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        visitorName: displayName,
        messagePreview: preview,
      }),
    });
  } catch {
    // Message is already saved in Firestore; phone relay failure is non-fatal.
  }
}

async function sendAdminReply(threadId: string, textRaw: string) {
  const user = state.user;
  if (!user || !state.isAdmin) return;
  const text = textRaw.trim().slice(0, 2000);
  if (!text) return;

  const preview = text.slice(0, 160);
  const msgId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const threadRef = doc(db, 'chatThreads', threadId);
  const msgRef = doc(db, 'chatThreads', threadId, 'messages', msgId);

  const batch = writeBatch(db);
  batch.update(threadRef, {
    lastMessagePreview: preview,
    lastSenderRole: 'admin',
    unreadByAdmin: false,
    unreadByVisitor: true,
    updatedAt: serverTimestamp(),
  });
  batch.set(msgRef, {
    threadId,
    senderUid: user.uid,
    senderName: 'Aldrich Magpali',
    senderRole: 'admin',
    text,
    createdAt: serverTimestamp(),
  });

  forceScrollAdmin = true;
  try {
    await batch.commit();
  } catch (err) {
    forceScrollAdmin = false;
    showInlineToast('inbox-feedback', 'Could not send reply.', true);
    handleFirestoreError(err, OperationType.WRITE, `chatThreads/${threadId}`);
  }
}

function renderDrawer() {
  const drawer = document.getElementById('workspace-drawer');
  const tabsEl = document.getElementById('drawer-tabs');
  const titleEl = document.getElementById('drawer-title');
  const signOutBtn = document.getElementById('drawer-signout-btn');
  if (!drawer || !tabsEl || !titleEl) return;

  drawer.classList.toggle('is-open', state.drawerOpen);
  drawer.classList.toggle('is-wide', state.drawerTab === 'blog' || state.drawerTab === 'inbox');
  drawer.setAttribute('aria-hidden', String(!state.drawerOpen));

  if (signOutBtn) {
    signOutBtn.hidden = !state.user;
  }

  if (state.isAdmin) {
    titleEl.textContent = 'Owner Studio';
    const unread = state.adminThreads.filter((t) => t.unreadByAdmin).length;
    tabsEl.hidden = false;
    tabsEl.innerHTML = `
      <button type="button" class="drawer-tab${state.drawerTab === 'inbox' ? ' is-active' : ''}" data-drawer-tab="inbox">
        Inbox${unread > 0 ? ` (${unread})` : ''}
      </button>
      <button type="button" class="drawer-tab${state.drawerTab === 'blog' ? ' is-active' : ''}" data-drawer-tab="blog">
        Blog Studio
      </button>
      <button type="button" class="drawer-tab${state.drawerTab === 'status' ? ' is-active' : ''}" data-drawer-tab="status">
        Status
      </button>
      <button type="button" class="drawer-tab${state.drawerTab === 'alerts' ? ' is-active' : ''}" data-drawer-tab="alerts">
        Phone Alerts
      </button>
    `;
    tabsEl.querySelectorAll<HTMLButtonElement>('[data-drawer-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = b.dataset.drawerTab as State['drawerTab'];
        state.drawerTab = t;
        if (t === 'blog') void loadAdminPosts();
        if (t === 'alerts') void fetchNotifyStatus().then(() => renderDrawer());
        renderDrawer();
      });
    });
  } else {
    titleEl.textContent = 'Live Chat';
    tabsEl.hidden = true;
    tabsEl.innerHTML = '';
  }

  if (state.isAdmin && state.drawerTab === 'inbox') {
    renderInboxTab();
  } else if (state.isAdmin && state.drawerTab === 'blog') {
    renderBlogStudioTab();
  } else if (state.isAdmin && state.drawerTab === 'status') {
    renderStatusTab();
  } else if (state.isAdmin && state.drawerTab === 'alerts') {
    renderAlertsTab();
  } else {
    renderChatTab();
  }
  refreshOpenChatSync();
}

function renderVisitorMessagesHtml(msgs: ChatMessageDoc[], closed: boolean): string {
  return `
    <div class="chat-bubble chat-bubble--admin">
      <div class="chat-bubble-meta">Aldrich · Welcome</div>
      <p>Hi! Ask me anything about Common App or QuestBridge personal statement editing, tiers, deadlines, or reduced-rate spots.

I'm a full-time student, so I might not see your message right away — please leave your best email (and phone number if you prefer) so I can reach you if you close this tab. I usually reply within a day.</p>
    </div>
    ${msgs
      .map(
        (m) => `
      <div class="chat-bubble ${m.senderRole === 'visitor' ? 'chat-bubble--visitor' : 'chat-bubble--admin'}">
        <div class="chat-bubble-meta">${escapeHtml(m.senderRole === 'visitor' ? 'You' : 'Aldrich')} · ${escapeHtml(formatChatTime(m.createdAtMs))}</div>
        <p>${escapeHtml(m.text)}</p>
      </div>
    `
      )
      .join('')}
    ${closed ? '<p class="chat-closed-note">This conversation has been marked closed by Aldrich. Feel free to use the contact form for new questions.</p>' : ''}
  `;
}

function renderInboxThreadsHtml(threads: ChatThreadDoc[]): string {
  if (threads.length === 0) {
    return '<p class="inbox-empty">No visitor chats yet. Click <strong>+ Send test chat</strong> above to preview how incoming messages look.</p>';
  }
  return threads
    .map(
      (t) => `
        <button type="button" class="inbox-thread${t.id === state.selectedThreadId ? ' is-selected' : ''}${t.unreadByAdmin ? ' is-unread' : ''}" data-thread-id="${escapeHtml(t.id)}">
          <div class="inbox-thread-top">
            <span class="inbox-thread-name">${escapeHtml(t.visitorName)}</span>
            <span class="inbox-thread-time">${escapeHtml(formatChatTime(t.updatedAtMs))}</span>
          </div>
          <p class="inbox-thread-preview">${escapeHtml(t.lastMessagePreview)}</p>
          <span class="inbox-thread-meta">${t.unreadByAdmin ? 'Unread · ' : ''}${t.status === 'closed' ? 'Closed' : 'Open'}</span>
        </button>
      `
    )
    .join('');
}

function renderAdminMessagesHtml(active: ChatThreadDoc, msgs: ChatMessageDoc[]): string {
  return msgs
    .map(
      (m) => `
        <div class="chat-bubble ${m.senderRole === 'admin' ? 'chat-bubble--visitor' : 'chat-bubble--admin'}">
          <div class="chat-bubble-meta">${escapeHtml(m.senderRole === 'admin' ? 'You' : active.visitorName)} · ${escapeHtml(formatChatTime(m.createdAtMs))}</div>
          <p>${escapeHtml(m.text)}</p>
        </div>
      `
    )
    .join('');
}

function wireInboxThreadButtons(container: HTMLElement) {
  container.querySelectorAll<HTMLButtonElement>('[data-thread-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.threadId) {
        state.pendingDeleteThreadId = null;
        selectAdminThread(btn.dataset.threadId);
      }
    });
  });
}

function renderChatTab() {
  const body = document.getElementById('drawer-body');
  if (!body) return;

  if (!state.user) {
    body.innerHTML = `
      <div class="chat-welcome">
        <p class="chat-welcome-kicker">Direct message</p>
        <h3 class="chat-welcome-title">Hi, I’m Aldrich.</h3>
        <p class="chat-welcome-copy">
          Have a quick question about editing tiers, turnaround, or your personal statement? Sign in with Google, confirm your best contact email or phone number, and start a private real-time chat.
        </p>
        <button type="button" class="btn btn--solid chat-signin-btn" id="chat-google-signin">
          Sign in with Google to chat
        </button>
        <a href="#contact" class="u-link chat-email-fallback" id="chat-email-link">Prefer email? Jump to contact form</a>
        <p class="inline-feedback" id="chat-feedback" role="status" aria-live="polite"></p>
      </div>
    `;
    document.getElementById('chat-google-signin')?.addEventListener('click', async () => {
      try {
        await signInWithGoogle();
      } catch {
        showInlineToast('chat-feedback', 'Sign-in was cancelled or blocked.', true);
      }
    });
    document.getElementById('chat-email-link')?.addEventListener('click', () => {
      state.drawerOpen = false;
      renderDrawer();
    });
    return;
  }

  const msgs = state.visitorMessages;
  const closed = state.visitorThread?.status === 'closed';
  const needsContact = msgs.length === 0 && !closed;
  const currentThreadId = state.visitorThread?.id || '';
  const existingForm = document.getElementById('visitor-chat-form') as HTMLFormElement | null;
  const existingScroll = document.getElementById('chat-messages-scroll');

  // Update only the message list when the same composer is already mounted so drafts/focus persist.
  if (
    existingForm &&
    existingScroll &&
    existingForm.dataset.threadId === currentThreadId &&
    existingForm.dataset.closed === String(closed) &&
    existingForm.dataset.needsContact === String(needsContact)
  ) {
    const shouldScroll = forceScrollVisitor || isNearBottom(existingScroll);
    existingScroll.innerHTML = renderVisitorMessagesHtml(msgs, closed);
    if (shouldScroll) {
      existingScroll.scrollTop = existingScroll.scrollHeight;
      forceScrollVisitor = false;
    }
    return;
  }

  const prevDraft = (document.getElementById('visitor-chat-input') as HTMLTextAreaElement | null)?.value || '';
  const prevEmail = (document.getElementById('visitor-contact-email') as HTMLInputElement | null)?.value;
  const prevPhone = (document.getElementById('visitor-contact-phone') as HTMLInputElement | null)?.value || '';
  const wasFocused = document.activeElement?.id === 'visitor-chat-input';

  body.innerHTML = `
    <div class="chat-pane">
      <div class="chat-signedin-bar">
        <span>Signed in as <strong>${escapeHtml(state.user.displayName || state.user.email || '')}</strong></span>
      </div>
      <div class="chat-messages" id="chat-messages-scroll">
        ${renderVisitorMessagesHtml(msgs, closed)}
      </div>
      <form class="chat-composer" id="visitor-chat-form" data-thread-id="${escapeHtml(currentThreadId)}" data-closed="${String(closed)}" data-needs-contact="${String(needsContact)}">
        ${
          needsContact
            ? `
          <div class="chat-contact-gate">
            <div class="chat-contact-field">
              <label for="visitor-contact-email">Best email to reach you</label>
              <input
                type="email"
                id="visitor-contact-email"
                maxlength="160"
                autocomplete="email"
                placeholder="you@example.com"
                value="${escapeHtml(prevEmail !== undefined ? prevEmail : state.user.email || '')}"
                required
              />
            </div>
            <div class="chat-contact-field">
              <label for="visitor-contact-phone">Phone <span>(optional)</span></label>
              <input
                type="tel"
                id="visitor-contact-phone"
                maxlength="40"
                autocomplete="tel"
                placeholder="(555) 123-4567"
                value="${escapeHtml(prevPhone)}"
              />
            </div>
          </div>
        `
            : ''
        }
        <textarea
          id="visitor-chat-input"
          rows="2"
          maxlength="2000"
          placeholder="${closed ? 'Conversation closed' : 'Write a message…'}"
          ${closed ? 'disabled' : 'required'}
        ></textarea>
        <div class="chat-composer-row">
          <p class="inline-feedback" id="chat-feedback" role="status" aria-live="polite"></p>
          <button type="submit" class="btn btn--solid btn--small" ${closed ? 'disabled' : ''}>Send</button>
        </div>
      </form>
    </div>
  `;

  const inputEl = document.getElementById('visitor-chat-input') as HTMLTextAreaElement | null;
  if (inputEl && prevDraft && !closed) {
    inputEl.value = prevDraft;
    if (wasFocused) inputEl.focus();
  }

  const scroll = document.getElementById('chat-messages-scroll');
  if (scroll) {
    scroll.scrollTop = scroll.scrollHeight;
    forceScrollVisitor = false;
  }

  document.getElementById('visitor-chat-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('visitor-chat-input') as HTMLTextAreaElement | null;
    if (!input || !input.value.trim()) return;

    let finalMessage = input.value.trim();
    if (needsContact) {
      const emailInput = document.getElementById('visitor-contact-email') as HTMLInputElement | null;
      const phoneInput = document.getElementById('visitor-contact-phone') as HTMLInputElement | null;
      const contactEmail = (emailInput?.value || '').trim();
      const contactPhone = (phoneInput?.value || '').trim();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
        showInlineToast('chat-feedback', 'Please enter a valid email address so Aldrich can follow up.', true);
        emailInput?.focus();
        return;
      }

      const contactParts = [contactEmail];
      if (contactPhone) contactParts.push(contactPhone);
      finalMessage = `Contact: ${contactParts.join(' · ')}\n\n${finalMessage}`.slice(0, 2000);
    }

    input.value = '';
    await sendVisitorMessage(finalMessage);
  });
}

function renderInboxTab() {
  const body = document.getElementById('drawer-body');
  if (!body) return;

  const threads = state.adminThreads;
  const active = threads.find((t) => t.id === state.selectedThreadId) || null;
  const existingThreadsWrap = document.getElementById('inbox-threads-container');
  const existingReplyForm = document.getElementById('admin-reply-form') as HTMLFormElement | null;
  const existingScroll = document.getElementById('admin-messages-scroll');

  // Preserve reply textarea draft and keyboard focus on live snapshot updates for the active thread.
  if (
    active &&
    existingThreadsWrap &&
    existingReplyForm &&
    existingScroll &&
    existingReplyForm.dataset.threadId === active.id
  ) {
    existingThreadsWrap.innerHTML = renderInboxThreadsHtml(threads);
    wireInboxThreadButtons(existingThreadsWrap);

    const statusBtn = document.getElementById('toggle-thread-status');
    if (statusBtn) statusBtn.textContent = active.status === 'open' ? 'Close chat' : 'Reopen';
    const delBtn = document.getElementById('delete-thread-btn');
    if (delBtn) delBtn.textContent = state.pendingDeleteThreadId === active.id ? 'Confirm delete' : 'Delete';

    const shouldScroll = forceScrollAdmin || isNearBottom(existingScroll);
    existingScroll.innerHTML = renderAdminMessagesHtml(active, state.selectedThreadMessages);
    if (shouldScroll) {
      existingScroll.scrollTop = existingScroll.scrollHeight;
      forceScrollAdmin = false;
    }
    return;
  }

  body.innerHTML = `
    <div class="inbox-layout" id="inbox-layout">
      <div class="inbox-list">
        <div class="inbox-list-head">
          <button type="button" class="btn btn--quiet btn--small" id="send-test-chat-btn">+ Send test chat</button>
        </div>
        <div id="inbox-threads-container">
          ${renderInboxThreadsHtml(threads)}
        </div>
      </div>

      <div class="inbox-detail">
        ${
          !active
            ? '<p class="inbox-empty">Select a conversation to read and reply in real time.</p>'
            : `
          <div class="inbox-detail-head">
            <div>
              <strong id="admin-detail-name">${escapeHtml(active.visitorName)}</strong>
              <div class="inbox-detail-email" id="admin-detail-email">${escapeHtml(active.visitorEmail)}</div>
            </div>
            <div class="inbox-head-actions">
              <button type="button" class="btn btn--quiet btn--small" id="toggle-thread-status">
                ${active.status === 'open' ? 'Close chat' : 'Reopen'}
              </button>
              <button type="button" class="btn btn--danger btn--small" id="delete-thread-btn">
                ${state.pendingDeleteThreadId === active.id ? 'Confirm delete' : 'Delete'}
              </button>
            </div>
          </div>
          <div class="chat-messages" id="admin-messages-scroll">
            ${renderAdminMessagesHtml(active, state.selectedThreadMessages)}
          </div>
          <form class="chat-composer" id="admin-reply-form" data-thread-id="${escapeHtml(active.id)}">
            <textarea id="admin-reply-input" rows="2" maxlength="2000" placeholder="Reply to ${escapeHtml(active.visitorName)}…" required></textarea>
            <div class="chat-composer-row">
              <p class="inline-feedback" id="inbox-feedback" role="status" aria-live="polite"></p>
              <button type="submit" class="btn btn--solid btn--small">Send reply</button>
            </div>
          </form>
        `
        }
      </div>
    </div>
  `;

  document.getElementById('send-test-chat-btn')?.addEventListener('click', async () => {
    const user = state.user;
    if (!user || !user.email || !state.isAdmin) return;
    const btn = document.getElementById('send-test-chat-btn') as HTMLButtonElement | null;
    if (btn) btn.disabled = true;

    const testThreadId = `test_${Date.now().toString(36)}`;
    const msgId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const testName = 'Sample Student (Test)';
    const testText =
      'Hi Aldrich! I am a senior working on my Common App personal statement and had a quick question about the Revision tier.';
    const preview = testText.slice(0, 160);

    const batch = writeBatch(db);
    batch.set(doc(db, 'chatThreads', testThreadId), {
      visitorUid: user.uid,
      visitorName: testName,
      visitorEmail: user.email,
      status: 'open',
      lastMessagePreview: preview,
      lastSenderRole: 'visitor',
      unreadByAdmin: true,
      unreadByVisitor: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'chatThreads', testThreadId, 'messages', msgId), {
      threadId: testThreadId,
      senderUid: user.uid,
      senderName: testName,
      senderRole: 'visitor',
      text: testText,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      selectAdminThread(testThreadId);
      try {
        const idToken = await user.getIdToken();
        await fetch('/api/notify-chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            visitorName: testName,
            messagePreview: preview,
          }),
        });
      } catch {
        // Non-fatal; thread is already saved in Firestore.
      }
    } catch (err) {
      if (btn) btn.disabled = false;
      handleFirestoreError(err, OperationType.WRITE, `chatThreads/${testThreadId}`);
    }
  });

  const threadsWrap = document.getElementById('inbox-threads-container');
  if (threadsWrap) wireInboxThreadButtons(threadsWrap);

  const scroll = document.getElementById('admin-messages-scroll');
  if (scroll) {
    scroll.scrollTop = scroll.scrollHeight;
    forceScrollAdmin = false;
  }

  document.getElementById('toggle-thread-status')?.addEventListener('click', async () => {
    if (!active) return;
    const nextStatus = active.status === 'open' ? 'closed' : 'open';
    try {
      await updateDoc(doc(db, 'chatThreads', active.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      showInlineToast('inbox-feedback', 'Could not update chat status.', true);
      try {
        handleFirestoreError(err, OperationType.UPDATE, `chatThreads/${active.id}`);
      } catch {
        // Logged.
      }
    }
  });

  document.getElementById('delete-thread-btn')?.addEventListener('click', async () => {
    if (!active || !state.isAdmin) return;
    if (state.pendingDeleteThreadId !== active.id) {
      state.pendingDeleteThreadId = active.id;
      const btn = document.getElementById('delete-thread-btn');
      if (btn) btn.textContent = 'Confirm delete';
      return;
    }
    try {
      const msgsSnap = await getDocs(
        query(collection(db, 'chatThreads', active.id, 'messages'), limit(100))
      );
      const batch = writeBatch(db);
      msgsSnap.docs.forEach((m) => batch.delete(m.ref));
      batch.delete(doc(db, 'chatThreads', active.id));
      await batch.commit();
      state.pendingDeleteThreadId = null;
      state.selectedThreadId = null;
      state.selectedThreadMessages = [];
      if (adminMsgsUnsub) {
        adminMsgsUnsub();
        adminMsgsUnsub = null;
      }
      renderInboxTab();
    } catch (err) {
      showInlineToast('inbox-feedback', 'Could not delete chat.', true);
      try {
        handleFirestoreError(err, OperationType.DELETE, `chatThreads/${active.id}`);
      } catch {
        // Logged.
      }
    }
  });

  document.getElementById('admin-reply-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!active) return;
    const input = document.getElementById('admin-reply-input') as HTMLTextAreaElement | null;
    if (!input || !input.value.trim()) return;
    const text = input.value;
    input.value = '';
    await sendAdminReply(active.id, text);
  });
}

function isAvailabilityStatus(v: unknown): v is AvailabilityStatus {
  return v === 'open' || v === 'limited' || v === 'waitlist' || v === 'closed';
}

function applyAvailabilityToDom() {
  const { status, label, spotsText } = state.availability;
  const heroEl = document.getElementById('hero-availability-status');
  const tiersEl = document.getElementById('tiers-availability-status');
  const ddEl = document.getElementById('hero-availability-dd');

  const applyBadge = (el: HTMLElement | null, text: string) => {
    if (!el) return;
    el.classList.remove('is-open', 'is-limited', 'is-waitlist', 'is-closed');
    el.classList.add(`is-${status}`);
    const span = el.querySelector<HTMLElement>('.availability-status-text');
    if (span) span.textContent = text;
  };

  applyBadge(heroEl, label);
  applyBadge(tiersEl, `${label} · ${spotsText}`);
  if (ddEl) ddEl.textContent = spotsText;
}

async function loadPublicAvailability() {
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'availability'));
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      const status = isAvailabilityStatus(data.status)
        ? data.status
        : DEFAULT_AVAILABILITY.status;
      const label =
        typeof data.label === 'string' && data.label.trim().length >= 2
          ? data.label.trim().slice(0, 80)
          : DEFAULT_AVAILABILITY.label;
      const spotsText =
        typeof data.spotsText === 'string' && data.spotsText.trim().length >= 1
          ? data.spotsText.trim().slice(0, 60)
          : DEFAULT_AVAILABILITY.spotsText;
      state.availability = { status, label, spotsText };
    }
  } catch {
    // Keep clean default status if Firestore doc is not created yet.
  }
  applyAvailabilityToDom();
}

function renderStatusTab() {
  const body = document.getElementById('drawer-body');
  if (!body || !state.isAdmin) return;

  const { status, label, spotsText } = state.availability;
  const options: Array<{ value: AvailabilityStatus; title: string }> = [
    { value: 'open', title: 'Accepting students (green dot)' },
    { value: 'limited', title: 'Limited spots left (amber dot)' },
    { value: 'waitlist', title: 'Waitlist only (slate blue dot)' },
    { value: 'closed', title: 'Full for this cycle (muted dot)' },
  ];

  body.innerHTML = `
    <div class="alerts-panel">
      <form class="alerts-card" id="availability-form" style="display:grid;gap:14px;">
        <div>
          <h3>Student Availability Status</h3>
          <p>Updates the status line shown in the Hero, the Availability strip, and the Editing Tiers header immediately for all visitors.</p>
        </div>

        <div class="status-radio-grid" role="radiogroup" aria-label="Availability state">
          ${options
            .map(
              (opt) => `
              <label class="status-radio-option">
                <input type="radio" name="avail-status" value="${opt.value}" ${status === opt.value ? 'checked' : ''} />
                <span>${escapeHtml(opt.title)}</span>
              </label>
            `
            )
            .join('')}
        </div>

        <div class="field">
          <label for="avail-label">Status headline</label>
          <input type="text" id="avail-label" maxlength="80" value="${escapeHtml(label)}" placeholder="Currently accepting students" required />
        </div>

        <div class="field">
          <label for="avail-spots">Capacity / spot summary</label>
          <input type="text" id="avail-spots" maxlength="60" value="${escapeHtml(spotsText)}" placeholder="3 Spots at a time" required />
        </div>

        <div class="alerts-row">
          <button type="submit" class="btn btn--solid btn--small" id="save-availability-btn">Save status</button>
          <p class="inline-feedback" id="availability-feedback" role="status" aria-live="polite"></p>
        </div>
      </form>
    </div>
  `;

  const form = document.getElementById('availability-form') as HTMLFormElement | null;
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('save-availability-btn') as HTMLButtonElement | null;
    const checked = form.querySelector<HTMLInputElement>('input[name="avail-status"]:checked');
    const nextStatus = isAvailabilityStatus(checked?.value) ? checked.value : 'open';
    const nextLabel = ((document.getElementById('avail-label') as HTMLInputElement | null)?.value || '').trim().slice(0, 80);
    const nextSpots = ((document.getElementById('avail-spots') as HTMLInputElement | null)?.value || '').trim().slice(0, 60);

    if (nextLabel.length < 2 || nextSpots.length < 1) {
      showInlineToast('availability-feedback', 'Please enter both a status headline and spot summary.', true);
      return;
    }

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';
    }

    try {
      await setDoc(doc(db, 'siteSettings', 'availability'), {
        status: nextStatus,
        label: nextLabel,
        spotsText: nextSpots,
        updatedAt: serverTimestamp(),
      });
      state.availability = { status: nextStatus, label: nextLabel, spotsText: nextSpots };
      applyAvailabilityToDom();
      showInlineToast('availability-feedback', 'Availability updated live!');
    } catch (err) {
      showInlineToast('availability-feedback', 'Could not save status. Try again.', true);
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/availability');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save status';
      }
    }
  });
}

function renderAlertsTab() {
  const body = document.getElementById('drawer-body');
  if (!body) return;

  const ntfyOn = state.notifyStatus?.ntfyConfigured ?? false;
  const ntfyIssue = state.notifyStatus?.ntfyIssue ?? null;
  const discOn = state.notifyStatus?.discordConfigured ?? false;
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

  body.innerHTML = `
    <div class="alerts-panel">
      <div class="alerts-card">
        <h3>1. Browser Alerts (While Tab Is Open)</h3>
        <p>Play a soft chime and show a browser notification whenever a new visitor sends a chat message.</p>
        <div class="alerts-row">
          <button type="button" class="btn ${state.browserAlertsEnabled ? 'btn--quiet' : 'btn--solid'} btn--small" id="toggle-browser-alerts">
            ${state.browserAlertsEnabled ? 'Disable browser alerts' : 'Enable browser alerts'}
          </button>
          <span class="alerts-status">${perm === 'granted' && state.browserAlertsEnabled ? 'Active' : perm === 'denied' ? 'Blocked in browser' : 'Off'}</span>
        </div>
      </div>

      <div class="alerts-card">
        <h3>2. Phone Lock-Screen Push (Even When Closed)</h3>
        <p>Connect free instant push alerts via the <strong>ntfy</strong> app (iOS / Android) or a Discord webhook using server environment variables — no secrets stored in the browser.</p>
        <div class="alerts-badges">
          <span class="status-line"><strong>ntfy:</strong> ${ntfyIssue ? 'Invalid topic format' : ntfyOn ? 'Connected' : 'Not configured yet'}</span>
          <span class="status-line"><strong>Discord:</strong> ${discOn ? 'Connected' : 'Not configured yet'}</span>
        </div>
        ${ntfyIssue ? `<p class="inline-feedback is-visible is-error">${escapeHtml(ntfyIssue)}</p>` : ''}
        <ol class="alerts-steps">
          <li>Install the free <strong>ntfy</strong> app on your phone and subscribe to a private hard-to-guess topic name.</li>
          <li>Add <code>NTFY_TOPIC=your-topic</code> (or <code>DISCORD_WEBHOOK_URL=...</code>) in your server environment variables (see <code>.env.example</code>).</li>
          <li>Restart the server and press <strong>Send test alert</strong> below to confirm your phone buzzes.</li>
        </ol>
        <div class="alerts-row">
          <button type="button" class="btn btn--solid btn--small" id="send-test-alert-btn" ${!ntfyOn && !discOn ? 'disabled' : ''}>
            Send test alert
          </button>
          <p class="inline-feedback" id="alerts-feedback" role="status" aria-live="polite"></p>
        </div>
      </div>

      <div class="alerts-card">
        <h3>3. SEO Sitemap Ready</h3>
        <p>Search engines can crawl your published articles via your live sitemap and robots file:</p>
        <div class="alerts-links">
          <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" class="u-link">Open /sitemap.xml &#8599;</a>
          <a href="/robots.txt" target="_blank" rel="noopener noreferrer" class="u-link">Open /robots.txt &#8599;</a>
        </div>
      </div>
    </div>
  `;

  document.getElementById('toggle-browser-alerts')?.addEventListener('click', async () => {
    if (state.browserAlertsEnabled) {
      state.browserAlertsEnabled = false;
      window.localStorage.setItem('am_browser_alerts', '0');
      renderAlertsTab();
      return;
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    state.browserAlertsEnabled = true;
    window.localStorage.setItem('am_browser_alerts', '1');
    playNotificationChime();
    renderAlertsTab();
  });

  document.getElementById('send-test-alert-btn')?.addEventListener('click', async () => {
    if (!state.user) return;
    try {
      const token = await state.user.getIdToken();
      const resp = await fetch('/api/notify-test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await resp.json()) as {
        sent?: boolean;
        configured?: boolean;
        channels?: string[];
        details?: {
          ntfy?: { configured?: boolean; ok?: boolean; error?: string };
          discord?: { configured?: boolean; ok?: boolean; error?: string };
        };
      };
      if (data.sent) {
        const via = data.channels?.length ? ` via ${data.channels.join(' & ')}` : '';
        const warnings: string[] = [];
        if (data.details?.ntfy?.configured && !data.details.ntfy.ok && data.details.ntfy.error) {
          warnings.push(`ntfy: ${data.details.ntfy.error}`);
        }
        if (data.details?.discord?.configured && !data.details.discord.ok && data.details.discord.error) {
          warnings.push(`discord: ${data.details.discord.error}`);
        }
        showInlineToast(
          'alerts-feedback',
          warnings.length
            ? `Test alert sent${via}. (${warnings.join(' · ')})`
            : `Test alert sent${via}! Check your phone.`
        );
      } else {
        const errs: string[] = [];
        if (data.details?.ntfy?.configured && data.details.ntfy.error) {
          errs.push(`ntfy: ${data.details.ntfy.error}`);
        }
        if (data.details?.discord?.configured && data.details.discord.error) {
          errs.push(`discord: ${data.details.discord.error}`);
        }
        showInlineToast(
          'alerts-feedback',
          data.configured
            ? errs.length
              ? `Delivery failed — ${errs.join(' · ')}`
              : 'Could not deliver alert. Double-check your topic or webhook.'
            : 'Set NTFY_TOPIC or DISCORD_WEBHOOK_URL first.',
          true
        );
      }
    } catch {
      showInlineToast('alerts-feedback', 'Network error sending test alert.', true);
    }
  });
}

function renderBlogStudioTab() {
  const body = document.getElementById('drawer-body');
  if (!body) return;

  const editing = state.adminPosts.find((p) => p.id === state.editingPostId) || null;
  const draftTitle = editing?.title || '';
  const draftSlug = editing?.slug || '';
  const draftCategory = editing?.category || 'Essay Tips';
  const draftExcerpt = editing?.excerpt || '';
  const draftTags = editing ? editing.tags.join(', ') : '';
  const draftSeoTitle = editing?.seoTitle || '';
  const draftSeoDesc = editing?.seoDescription || '';
  const draftContent = editing?.content || '';
  const draftStatus = editing?.status || 'draft';

  body.innerHTML = `
    <div class="studio-layout">
      <div class="studio-sidebar">
        <div class="studio-sidebar-head">
          <button type="button" class="btn btn--solid btn--small" id="studio-new-btn">+ New post</button>
          ${
            state.adminPosts.length === 0
              ? '<button type="button" class="btn btn--quiet btn--small" id="studio-import-btn">Import 3 starter posts</button>'
              : ''
          }
        </div>
        <div class="studio-post-list">
          ${
            state.adminPosts.length === 0
              ? '<p class="inbox-empty">No posts yet. Start writing or import 3 starter articles.</p>'
              : state.adminPosts
                  .map(
                    (p) => `
                <button type="button" class="studio-post-item${p.id === state.editingPostId ? ' is-selected' : ''}" data-edit-post="${escapeHtml(p.id)}">
                  <span class="studio-post-title">${escapeHtml(p.title)}</span>
                  <span class="studio-post-meta">${p.status === 'published' ? 'Published' : 'Draft'} · ${escapeHtml(p.category)}</span>
                </button>
              `
                  )
                  .join('')
          }
        </div>
      </div>

      <form class="studio-editor" id="studio-form" novalidate>
        <div class="studio-editor-head">
          <strong>${editing ? 'Edit article' : 'New article'}</strong>
          <div class="studio-head-actions">
            <button type="button" class="btn btn--quiet btn--small" id="studio-preview-toggle">
              ${state.editorPreview ? 'Back to editor' : 'Preview'}
            </button>
            ${
              editing
                ? `<button type="button" class="btn btn--danger btn--small" id="studio-delete-btn">${state.pendingDeletePostId === editing.id ? 'Confirm delete' : 'Delete'}</button>`
                : ''
            }
          </div>
        </div>

        <div id="studio-fields-wrap"${state.editorPreview ? ' hidden' : ''}>
          <div class="field">
            <label for="st-title">Title</label>
            <input type="text" id="st-title" maxlength="160" value="${escapeHtml(draftTitle)}" placeholder="e.g., How to Keep Your Own Voice in Your Common App Essay" required />
          </div>

          <div class="studio-two">
            <div class="field">
              <label for="st-slug">URL slug</label>
              <input type="text" id="st-slug" maxlength="120" value="${escapeHtml(draftSlug)}" placeholder="keep-your-voice-common-app" required />
            </div>
            <div class="field">
              <label for="st-category">Category</label>
              <select id="st-category">
                ${CATEGORIES.map((c) => `<option value="${escapeHtml(c)}"${c === draftCategory ? ' selected' : ''}>${escapeHtml(c)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="field">
            <label for="st-excerpt">Excerpt (shown on blog cards)</label>
            <textarea id="st-excerpt" rows="2" maxlength="320" placeholder="1–2 clear sentences summarizing what students will learn.">${escapeHtml(draftExcerpt)}</textarea>
          </div>

          <div class="field">
            <label for="st-content">Article body (Markdown: ## headings, **bold**, *italic*, - lists, &gt; quotes)</label>
            <textarea id="st-content" rows="9" maxlength="40000" placeholder="Write your article here…">${escapeHtml(draftContent)}</textarea>
          </div>

          <div class="studio-two">
            <div class="field">
              <label for="st-tags">Tags (comma-separated, max 8)</label>
              <input type="text" id="st-tags" value="${escapeHtml(draftTags)}" placeholder="personal statement, first-gen" />
            </div>
            <div class="field">
              <label for="st-status">Visibility</label>
              <select id="st-status">
                <option value="draft"${draftStatus === 'draft' ? ' selected' : ''}>Draft (only you)</option>
                <option value="published"${draftStatus === 'published' ? ' selected' : ''}>Published (public + SEO)</option>
              </select>
            </div>
          </div>

          <div class="studio-seo-box">
            <p class="studio-seo-heading">Search Engine (SEO) Preview</p>
            <div class="field">
              <label for="st-seo-title">SEO Title <span class="char-count" id="st-seo-title-count">${draftSeoTitle.length}/60</span></label>
              <input type="text" id="st-seo-title" maxlength="100" value="${escapeHtml(draftSeoTitle)}" placeholder="Optional custom title tag for Google" />
            </div>
            <div class="field">
              <label for="st-seo-desc">Meta Description <span class="char-count" id="st-seo-desc-count">${draftSeoDesc.length}/160</span></label>
              <textarea id="st-seo-desc" rows="2" maxlength="180" placeholder="Optional custom snippet shown in Google search results">${escapeHtml(draftSeoDesc)}</textarea>
            </div>
          </div>
        </div>

        <div id="studio-preview-wrap" class="studio-preview"${state.editorPreview ? '' : ' hidden'}>
          <div class="article-prose" id="studio-preview-html"></div>
        </div>

        <div class="studio-submit-row">
          <p class="inline-feedback" id="studio-feedback" role="status" aria-live="polite"></p>
          <button type="submit" class="btn btn--solid btn--small" id="studio-save-btn">Save post</button>
        </div>
      </form>
    </div>
  `;

  const titleInput = document.getElementById('st-title') as HTMLInputElement | null;
  const slugInput = document.getElementById('st-slug') as HTMLInputElement | null;
  const seoTitleInput = document.getElementById('st-seo-title') as HTMLInputElement | null;
  const seoDescInput = document.getElementById('st-seo-desc') as HTMLTextAreaElement | null;
  const contentInput = document.getElementById('st-content') as HTMLTextAreaElement | null;

  if (titleInput && slugInput && !editing) {
    titleInput.addEventListener('input', () => {
      if (!slugInput.dataset.touched) {
        slugInput.value = slugify(titleInput.value);
      }
    });
    slugInput.addEventListener('input', () => {
      slugInput.dataset.touched = '1';
    });
  }

  seoTitleInput?.addEventListener('input', () => {
    const c = document.getElementById('st-seo-title-count');
    if (c) c.textContent = `${seoTitleInput.value.length}/60`;
  });
  seoDescInput?.addEventListener('input', () => {
    const c = document.getElementById('st-seo-desc-count');
    if (c) c.textContent = `${seoDescInput.value.length}/160`;
  });

  if (state.editorPreview && contentInput) {
    const previewHtml = document.getElementById('studio-preview-html');
    if (previewHtml) {
      previewHtml.innerHTML = `<h2>${escapeHtml(titleInput?.value || 'Untitled')}</h2>${renderMarkdown(contentInput.value)}`;
    }
  }

  document.getElementById('studio-new-btn')?.addEventListener('click', () => {
    state.editingPostId = null;
    state.editorPreview = false;
    state.pendingDeletePostId = null;
    renderBlogStudioTab();
  });

  document.getElementById('studio-preview-toggle')?.addEventListener('click', () => {
    state.editorPreview = !state.editorPreview;
    const fieldsWrap = document.getElementById('studio-fields-wrap');
    const previewWrap = document.getElementById('studio-preview-wrap');
    const previewHtml = document.getElementById('studio-preview-html');
    const toggleBtn = document.getElementById('studio-preview-toggle');
    if (fieldsWrap && previewWrap && previewHtml && toggleBtn) {
      fieldsWrap.hidden = state.editorPreview;
      previewWrap.hidden = !state.editorPreview;
      toggleBtn.textContent = state.editorPreview ? 'Back to editor' : 'Preview';
      if (state.editorPreview) {
        previewHtml.innerHTML = `<h2>${escapeHtml(titleInput?.value || 'Untitled')}</h2>${renderMarkdown(contentInput?.value || '')}`;
      }
    }
  });

  body.querySelectorAll<HTMLButtonElement>('[data-edit-post]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editingPostId = btn.dataset.editPost || null;
      state.editorPreview = false;
      state.pendingDeletePostId = null;
      renderBlogStudioTab();
    });
  });

  document.getElementById('studio-import-btn')?.addEventListener('click', async () => {
    if (!state.user || !state.isAdmin) return;
    const batch = writeBatch(db);
    for (const seed of STARTER_POSTS) {
      const ref = doc(db, 'posts', seed.slug);
      batch.set(ref, {
        title: seed.title,
        slug: seed.slug,
        excerpt: seed.excerpt,
        content: seed.content,
        category: seed.category,
        tags: seed.tags.slice(0, 8),
        seoTitle: seed.seoTitle,
        seoDescription: seed.seoDescription,
        readTimeMinutes: estimateReadTime(seed.content),
        status: 'published',
        authorId: state.user.uid,
        authorName: 'Aldrich Magpali',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        publishedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      await Promise.all([loadAdminPosts(), loadPublicPosts()]);
      showInlineToast('studio-feedback', 'Imported 3 starter articles.');
    } catch (err) {
      showInlineToast('studio-feedback', 'Could not import starter posts.', true);
      handleFirestoreError(err, OperationType.WRITE, 'posts');
    }
  });

  document.getElementById('studio-delete-btn')?.addEventListener('click', async () => {
    if (!editing || !state.isAdmin) return;
    if (state.pendingDeletePostId !== editing.id) {
      state.pendingDeletePostId = editing.id;
      const btn = document.getElementById('studio-delete-btn');
      if (btn) btn.textContent = 'Confirm delete';
      return;
    }
    try {
      await deleteDoc(doc(db, 'posts', editing.id));
      state.editingPostId = null;
      state.pendingDeletePostId = null;
      await Promise.all([loadAdminPosts(), loadPublicPosts()]);
    } catch (err) {
      showInlineToast('studio-feedback', 'Could not delete article.', true);
      handleFirestoreError(err, OperationType.DELETE, `posts/${editing.id}`);
    }
  });

  document.getElementById('studio-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.user || !state.isAdmin) return;

    const title = (document.getElementById('st-title') as HTMLInputElement).value.trim();
    const rawSlug = (document.getElementById('st-slug') as HTMLInputElement).value.trim();
    const slug = slugify(rawSlug || title);
    const category = (document.getElementById('st-category') as HTMLSelectElement)
      .value as PostCategory;
    const excerpt = (document.getElementById('st-excerpt') as HTMLTextAreaElement).value.trim();
    const content = (document.getElementById('st-content') as HTMLTextAreaElement).value.trim();
    const tagsRaw = (document.getElementById('st-tags') as HTMLInputElement).value;
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 8);
    const status = (document.getElementById('st-status') as HTMLSelectElement).value as
      | 'draft'
      | 'published';
    const seoTitle = (document.getElementById('st-seo-title') as HTMLInputElement).value.trim().slice(0, 100);
    const seoDescription = (document.getElementById('st-seo-desc') as HTMLTextAreaElement).value.trim().slice(0, 180);

    if (title.length < 3 || title.length > 160) {
      showInlineToast('studio-feedback', 'Title must be 3 to 160 characters.', true);
      return;
    }
    if (slug.length < 3 || !SLUG_REGEX.test(slug)) {
      showInlineToast('studio-feedback', 'Slug must use lowercase letters, numbers, and hyphens.', true);
      return;
    }
    if (excerpt.length < 10 || excerpt.length > 320) {
      showInlineToast('studio-feedback', 'Excerpt must be 10 to 320 characters.', true);
      return;
    }
    if (content.length < 10 || content.length > 40000) {
      showInlineToast('studio-feedback', 'Article body must be at least 10 characters.', true);
      return;
    }

    const postId = editing ? editing.id : `post_${slug.slice(0, 60)}_${Date.now().toString(36)}`;
    const readTimeMinutes = estimateReadTime(content);

    try {
      const ref = doc(db, 'posts', postId);
      if (editing) {
        const nextPublishedAt =
          status === 'published'
            ? editing.rawPublishedAt || serverTimestamp()
            : null;
        await updateDoc(ref, {
          title,
          slug,
          excerpt,
          content,
          category,
          tags,
          seoTitle,
          seoDescription,
          readTimeMinutes,
          status,
          authorName: 'Aldrich Magpali',
          updatedAt: serverTimestamp(),
          publishedAt: nextPublishedAt,
        });
      } else {
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          showInlineToast('studio-feedback', 'A post with that ID already exists.', true);
          return;
        }
        await setDoc(ref, {
          title,
          slug,
          excerpt,
          content,
          category,
          tags,
          seoTitle,
          seoDescription,
          readTimeMinutes,
          status,
          authorId: state.user.uid,
          authorName: 'Aldrich Magpali',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          publishedAt: status === 'published' ? serverTimestamp() : null,
        });
      }

      state.editingPostId = postId;
      await Promise.all([loadAdminPosts(), loadPublicPosts()]);
      showInlineToast(
        'studio-feedback',
        status === 'published' ? 'Published and live on your blog!' : 'Draft saved.'
      );
    } catch (err) {
      showInlineToast('studio-feedback', 'Could not save post. Check fields and try again.', true);
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        `posts/${postId}`
      );
    }
  });
}

function wireStaticControls() {
  const launcher = document.getElementById('chat-launcher');
  const closeDrawerBtn = document.getElementById('drawer-close-btn');
  const signOutBtn = document.getElementById('drawer-signout-btn');
  const closeArticleBtn = document.getElementById('article-modal-close');
  const articleBackdrop = document.getElementById('article-modal');
  const blogStudioBtn = document.getElementById('open-blog-studio-btn');
  const ownerLoginLink = document.getElementById('owner-signin-link');

  launcher?.addEventListener('click', () => {
    state.drawerOpen = !state.drawerOpen;
    if (state.drawerOpen) {
      if (state.isAdmin && state.drawerTab === 'chat') {
        state.drawerTab = 'inbox';
      }
      if (!state.isAdmin && state.visitorThread) {
        if (state.visitorThread.unreadByVisitor) {
          void markVisitorThreadRead(state.visitorThread.id);
        }
        void reconcileMessagesFromServer(state.visitorThread.id, 'visitor');
      }
      if (state.isAdmin && state.drawerTab === 'inbox' && state.selectedThreadId) {
        void reconcileMessagesFromServer(state.selectedThreadId, 'admin');
      }
      if (state.isAdmin && state.drawerTab === 'alerts') {
        void fetchNotifyStatus().then(() => renderDrawer());
      }
    }
    renderDrawer();
  });

  closeDrawerBtn?.addEventListener('click', () => {
    state.drawerOpen = false;
    renderDrawer();
  });

  signOutBtn?.addEventListener('click', async () => {
    await logOut();
  });

  closeArticleBtn?.addEventListener('click', closeReader);
  articleBackdrop?.addEventListener('click', (e) => {
    if (e.target === articleBackdrop) closeReader();
  });

  blogStudioBtn?.addEventListener('click', () => {
    if (!state.isAdmin) return;
    state.drawerOpen = true;
    state.drawerTab = 'blog';
    void loadAdminPosts();
    renderDrawer();
  });

  ownerLoginLink?.addEventListener('click', async (e) => {
    e.preventDefault();
    if (state.user) {
      state.drawerOpen = true;
      state.drawerTab = state.isAdmin ? 'inbox' : 'chat';
      renderDrawer();
      return;
    }
    try {
      await signInWithGoogle();
      state.drawerOpen = true;
      renderDrawer();
    } catch {
      // Cancelled popup.
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.activeReaderSlug) {
        closeReader();
      } else if (state.drawerOpen) {
        state.drawerOpen = false;
        renderDrawer();
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    refreshOpenChatSync();
  });
}

function init() {
  initAnalytics();

  const params = new URLSearchParams(window.location.search);
  const initialSlug = params.get('post');
  const adminShortcut = params.get('admin');
  if (initialSlug) state.activeReaderSlug = initialSlug;

  wireStaticControls();
  applyAvailabilityToDom();
  void loadPublicAvailability();
  void loadPublicPosts();

  onAuthStateChanged(auth, (user) => {
    clearRealtimeListeners();
    state.authReady = true;
    state.user = user;
    state.isAdmin = isAdminUser(user);

    const ownerLink = document.getElementById('owner-signin-link');
    if (ownerLink) {
      ownerLink.textContent = state.isAdmin ? 'Owner Studio' : user ? 'Open chat' : 'Owner sign in';
    }

    if (state.isAdmin) {
      state.drawerTab = adminShortcut === 'blog' ? 'blog' : adminShortcut === 'alerts' ? 'alerts' : 'inbox';
      subscribeAdminInbox();
      void loadAdminPosts();
      void fetchNotifyStatus();
      if (adminShortcut) state.drawerOpen = true;
    } else if (user && user.emailVerified) {
      state.drawerTab = 'chat';
      subscribeVisitorChat(user);
    } else {
      state.visitorThread = null;
      state.visitorMessages = [];
      state.adminThreads = [];
      state.drawerTab = 'chat';
      if (adminShortcut) state.drawerOpen = true;
    }

    updateLauncherBadge();
    renderBlogSection();
    renderDrawer();
  });
}

init();
