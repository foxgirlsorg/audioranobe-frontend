
/** A role slug. Built-in roles are user/moderator/admin; admins can add more. */
export type Role = string;
export type ModStatus = 'pending' | 'approved' | 'rejected';
export type ReleaseStatus = 'ongoing' | 'completed' | 'abandoned' | 'frozen';
export type NarrationStatus = ReleaseStatus;

export const RELEASE_STATUS_LABELS: Record<ReleaseStatus, string> = {
  ongoing: 'Продолжается',
  completed: 'Завершён',
  abandoned: 'Заброшен',
  frozen: 'Заморожен',
};

export const NARRATION_STATUS_LABELS: Record<NarrationStatus, string> = {
  ongoing: 'Продолжается',
  completed: 'Завершена',
  abandoned: 'Заброшена',
  frozen: 'Заморожена',
};

export const STATUS_VALUES: ReleaseStatus[] = ['ongoing', 'completed', 'abandoned', 'frozen'];

export type Country = 'china' | 'korea' | 'japan' | 'other';

export const COUNTRY_LABELS: Record<Country, string> = {
  china: 'Китай',
  korea: 'Корея',
  japan: 'Япония',
  other: 'Другое',
};

export const COUNTRY_VALUES: Country[] = ['china', 'korea', 'japan', 'other'];
export type AudioStatus = 'none' | 'queued' | 'processing' | 'ready' | 'error' | 'moderation';
export type LibraryStatus = 'planning' | 'in_progress' | 'completed' | 'dropped';

export const LIBRARY_STATUS_LABELS: Record<LibraryStatus, string> = {
  planning: 'В планах',
  in_progress: 'Слушаю',
  completed: 'Прослушано',
  dropped: 'Брошено',
};

export const LIBRARY_STATUS_VALUES: LibraryStatus[] = [
  'planning',
  'in_progress',
  'completed',
  'dropped',
];
export type CommentTargetType = 'title' | 'narrator' | 'post' | 'announcement';
export type NotificationType =
  | 'new_chapter'
  | 'narrator_release'
  | 'comment_reply'
  | 'narrator_comment'
  | 'mention'
  | 'system'
  | 'request_reviewed'
  // Retired in favour of request_reviewed, but rows already in the table keep
  // their original type and still have to render.
  | 'request_approved'
  | 'request_rejected'
  | 'entity_modified'
  | 'entity_deleted'
  | 'narrator_post'
  | 'friend_request'
  | 'friend_accept'
  | 'narration_ready'
  | 'badge_earned';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type ReportTargetType = 'title' | 'narrator' | 'chapter' | 'comment' | 'user' | 'collection';
export type JobStatus = 'queued' | 'processing' | 'done' | 'error';
export type ModRequestAction = 'create' | 'update' | 'delete' | 'transfer';
export type ModRequestStatus = 'pending' | 'approved' | 'rejected';
export type ModRequestEntityType = 'narrator' | 'title' | 'chapter' | 'author';

export type PresenceStatus = 'online' | 'offline';

export interface Badge {
  id: number;
  slug: string;
  name: string;
  svg: string;
}

export interface UserBrief {
  username: string;
  display_name: string;
  id: number;
  avatar_url: string | null;
  role: Role;
  /** Russian display name of the role. */
  role_name: string;
  badges: Badge[];
  is_banned: boolean;
  /** Derived server-side; 'offline' on briefs whose query omits presence cols. */
  presence: PresenceStatus;
  last_seen_at: string | null;
}

/** `system` has no key: hand-written announcements are not opt-out. */
export interface NotificationPrefs {
  new_chapter: boolean;
  narrator_release: boolean;
  narrator_post: boolean;
  comment_reply: boolean;
  narrator_comment: boolean;
  mention: boolean;
  friend_request: boolean;
  request_reviewed: boolean;
  entity_modified: boolean;
  entity_deleted: boolean;
  narration_ready: boolean;
  dm: boolean;
}

export interface UserPublic {
  id: number;
  username: string;
  display_name: string;
  bio: string;
  socials: string[];
  avatar_url: string | null;
  avatar_thumb_url?: string | null;
  cover_url: string | null;
  role: Role;
  role_name: string;
  badges: Badge[];
  is_banned: boolean;
  created_at: string;
  presence: PresenceStatus;
  last_seen_at: string | null;
}

// A provider id — a built-in ('google'|'discord'|'telegram') or a custom slug.
export type AuthProvider = string;

/** What the login/signup modal needs to render a provider button. */
export interface ProviderInfo {
  id: string;
  name: string;
  icon_svg: string;
  reveal_key?: string;
}

export type AuthProviderType = 'google' | 'discord' | 'telegram' | 'oauth2';

/** Full provider config as the mod panel sees it (secret masked). */
export interface AuthProviderConfig {
  id: string;
  type: AuthProviderType;
  name: string;
  enabled: boolean;
  builtin: boolean;
  redirect_uri: string;
  icon_svg: string;
  client_id: string;
  has_secret: boolean;
  user_agent: string;
  reveal_key: string;
  authorize_url: string;
  token_url: string;
  userinfo_url: string;
  scope: string;
  trust_email: boolean;
  map: Record<string, string>;
}

export interface UserSession {
  id: string;
  created_at: number;
  device: string;
  last_seen_at: number;
  ip: string;
  current: boolean;
}

export interface SessionList {
  sessions: UserSession[];
  can_revoke: boolean;
  revoke_after: number;
}

export interface Identity {
  provider: AuthProvider;
  email: string | null;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
}

// Viewer = the slim identity/flags the backend ships in the X-Me header on every
// response, and what the auth context carries. Deliberately excludes the big
// fields (bio, socials, identities, prefs) — a large bio would overflow the
// proxy's response-header buffer. Those live only on Me (fetched from GET /me).
export interface Viewer {
  id: number;
  username: string;
  /** Raw value (may be empty); callers fall back to username themselves. */
  display_name: string;
  avatar_url: string | null;
  avatar_thumb_url?: string | null;
  cover_url: string | null;
  role: Role;
  role_name: string;
  /** Permission slugs the role grants; ['*'] for admin. */
  permissions: string[];
  badges: Badge[];
  created_at: string;
  email: string | null;
  has_password: boolean;
  needs_setup: boolean;
  is_banned: boolean;
  ban_reason: string | null;
  accepted_cookies: boolean;
  email_verified: boolean;
  /** Who may DM the user: everyone, or accepted friends only (staff bypass). */
  dm_privacy: DmPrivacy;
}

// Me = Viewer + the heavy profile fields, returned by GET /me (never in a header).
export interface Me extends Viewer {
  bio: string;
  socials: string[];
  identities: Identity[];
  notification_prefs: NotificationPrefs;
  content_prefs: ContentPrefs;
  narrators_count: number;
  // Included on GET /me so the settings page needs no separate /config call.
  email_verification?: boolean;
  auth_providers?: ProviderInfo[];
  totp_enabled: boolean;
  /** Blur illustration thumbnails for chapters not yet listened past the midpoint. Off by default. */
  blur_unlistened_illustrations: boolean;
  /** Auto-add a title to the library once the user finishes a chapter. Off by default. */
  auto_add_to_library: boolean;
}

export type DmPrivacy = 'all' | 'friends';

export interface ChatReplyPreview {
  id: number;
  author: string;
  excerpt: string;
  is_deleted: boolean;
  mine: boolean;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  sender_id: number | null;
  mine: boolean;
  body: string;
  image_url: string;
  /** 'plain' = escaped text; 'rich' = markdown (mods) / raw HTML (admins). */
  format: 'plain' | 'rich';
  /** Whether the sender's role allows toggling this message off rich rendering. */
  can_toggle_format: boolean;
  plain_text: boolean;
  is_deleted: boolean;
  edited: boolean;
  reply_to: ChatReplyPreview | null;
  created_at: string;
}

export interface ChatConversation {
  user: UserBrief;
  last_message: {
    body: string;
    image_url: string;
    mine: boolean;
    is_deleted: boolean;
    created_at: string;
  } | null;
  last_message_at: string | null;
  unread: number;
}

export interface ChatThread {
  user: UserBrief;
  me_id: number;
  can_send: boolean;
  block_reason: string;
  their_last_read_id: number;
  messages: ChatMessage[];
  has_more: boolean;
}

export interface ContentPrefs {
  hide_nsfw: boolean;
  hidden_genres: number[];
}

export interface Notification {
  id: number;
  type: NotificationType;
  body: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

export interface Genre {
  id: number;
  slug: string;
  name: string;
  titles_count: number;
  is_sensitive: boolean;
}

export interface GenreTag {
  id: number;
  slug: string;
  name: string;
  is_sensitive: boolean;
}

export type TrashKind = 'title' | 'narrator' | 'author' | 'chapter' | 'comment';

export interface TrashEntry {
  kind: TrashKind;
  id: number;
  name: string;
  context: string;
  link: string;
  deleted_at: string | null;
}

export interface BannedWord {
  id: number;
  word: string;
  match_mode: 'substring' | 'word';
  note: string;
  created_by: string | null;
  created_at: string;
}

export interface AuthorBrief {
  id: number;
  slug: string;
  name: string;
}

export interface TitleCard {
  id: number;
  slug: string;
  name: string;
  author: AuthorBrief | null;
  year: number | null;
  cover_url: string | null;
  cover_thumb_url: string | null;
  release_status: ReleaseStatus;
  country: Country;
  avg_rating: number | null;
  rating_count: number;
  listens: number;
  updated_at: string | null;
  chapters_count: number;
  genres: GenreTag[];
  age_rating: string | null;
  my_favorite: boolean;
  is_deleted: boolean;
  is_hidden: boolean;
  is_nsfw: boolean;
  is_ai: boolean;
  has_sensitive_genre: boolean;
  is_restricted: boolean;
}

export interface ChapterRow {
  id: number;
  volume_id: number;
  number: number;
  number_end: number | null;
  name: string;
  duration_seconds: number;
  audio_status: AudioStatus;
  /** The chapter has stored text, so it can be read aloud in the browser even without audio. */
  has_text?: boolean;
  mod_status: ModStatus;
  my_position: number | null;
  narrators: { id: number; slug: string; name: string }[];
  is_deleted: boolean;
}

export interface Volume {
  id: number;
  number: number;
  name: string;
  cover_url: string | null;
  cover_thumb_url: string | null;
  chapters: ChapterRow[];
}

/** An alternative narration version. Main version is id 0 (name in TitleFull.version_name). */
export interface TitleVersion {
  /** 'ai' is the AudioRanobe AI branch: chapter texts read aloud in the browser. */
  kind?: 'audio' | 'ai';
  id: number;
  name: string;
  sort: number;
  /** Volumes this version narrates on its own — own chapter split, no main fallback. */
  standalone_volume_ids: number[];
}

export interface NarratorCard {
  id: number;
  slug: string;
  name: string;
  avatar_url: string | null;
  avatar_thumb_url: string | null;
  titles_count: number;
  is_ai: boolean;
  is_verified: boolean;
  is_deleted: boolean;
}

export interface NarratorFull extends NarratorCard {
  bio: string;
  socials: string[];
  cover_url: string | null;
  /** Social-preview banner; page metadata only. */
  og_image_url: string | null;
  cover_thumb_url: string | null;
  mod_status: ModStatus;
  created_at: string;
  titles: TitleCard[];
  subscribers_count: number;
  seconds_narrated: number;
  my_subscription: boolean;
  is_self: boolean;
  admin_contact: string | null;
  can_edit: boolean;
  my_role: 'owner' | 'editor' | null;
  /** First page of comments, embedded to save a separate request on load. */
  comments?: Paginated<Comment>;
}

/**
 * An illustration on a title — bound to the whole title (chapter_id null) or to
 * one chapter. Any aspect ratio; width/height are the stored image's pixels,
 * so layouts can reserve the right box before it loads.
 */
export interface Illustration {
  id: number;
  title_id: number;
  chapter_id: number | null;
  chapter: {
    id: number;
    number: number;
    number_end: number | null;
    name: string;
    volume_number: number;
  } | null;
  url: string;
  thumb_url: string;
  width: number;
  height: number;
  /** Optional heading; empty string when unset. */
  caption: string;
  position: number;
  /** True when blur_unlistened_illustrations is on and the viewer hasn't reached this chapter's midpoint. Always false for title-wide illustrations and for editors/mods who can edit it. */
  blurred: boolean;
}

export interface TitleInfoBanner {
  enabled: boolean;
  title: string;
  text: string;
  url: string;
}

export interface TitleFull extends TitleCard {
  alt_names: string[];
  description: string;
  bg_url: string | null;
  /** Social-preview banner; page metadata only. */
  og_image_url: string | null;
  views_count: number;
  translator: string;
  mod_status: ModStatus;
  created_at: string;
  updated_at: string;
  favorites_count: number;
  my_favorite: boolean;
  narrators: (NarratorCard & { narration_status: NarrationStatus })[];
  my_rating: number | null;
  my_library: { status: LibraryStatus; note: string } | null;
  rating_distribution: Record<string, number>;
  similar: TitleCard[];
  volumes: Volume[];
  source_url: string | null;
  age_rating: string | null;
  author: AuthorBrief | null;
  can_edit: boolean;
  nsfw_restricted?: boolean;
  /** True for an imported title still narrating — drives the "in progress" banner. */
  narration_pending?: boolean;
  /** True for an imported (AI-narrated) title — enables mod re-narrate controls. */
  is_imported?: boolean;
  /**
   * Staff-authored notice shown above the title. Null when there is nothing to
   * show; users with titles.info_banner also get it back while disabled, so the
   * edit form can prefill a banner that is currently switched off.
   */
  info_banner: TitleInfoBanner | null;
  /** Word used instead of "Том" for this title's volumes (e.g. "Арка"). */
  volume_label: string;
  /** Plural of volume_label, e.g. "Тома" or "Арки". */
  volume_label_plural: string;
  /**
   * Gallery, in editor order. Empty for signed-out visitors on an 18+ or
   * sensitive title; chapter-bound ones for hidden chapters only reach editors.
   */
  illustrations?: Illustration[];
  /** Viewer opted into a notification for every new comment on this title. */
  comment_subscribed: boolean;
  /** First page of comments, embedded to save a separate request on load. */
  comments?: Paginated<Comment>;
  /** Display name of the main narration version (version 0). */
  version_name: string;
  /** Alternative narration versions, ordered. Empty when there are none. */
  versions: TitleVersion[];
  /** Viewer's chosen version for this title; 0 = main. */
  selected_version_id: number;
  /** Alt-version chapters keyed by version id — overlaid on the main skeleton. */
  alt_chapters: Record<string, ChapterRow[]>;
  /** The AudioRanobe AI branch (chapter texts narrated in the listener's browser); null when the title has no texts. */
  text_branch?: TextBranch | null;
}

export interface TextBranch {
  enabled: boolean;
  /** Stored texts, switched-off and removed ones included (what editors manage). */
  total: number;
  /** Texts a listener can narrate. */
  active: number;
}

export interface TextChapter {
  id: number;
  volume_id: number;
  volume_number: number;
  volume_name: string;
  number: number;
  number_end: number | null;
  name: string;
  chars: number;
  edited: boolean;
  enabled: boolean;
  removed: boolean;
  updated_at: number;
}

export interface ChapterPlay {
  id: number;
  number: number;
  number_end: number | null;
  name: string;
  duration_seconds: number;
  audio_url: string;
  my_position: number | null;
  /** 'tts': the browser reads the stored text aloud (AI branch selected, or the chapter has no audio). */
  narration?: 'audio' | 'tts';
  volume: { id: number; number: number; name: string; count?: number; cover_url: string | null; cover_thumb_url: string | null };
  title: { id: number; slug: string; name: string; cover_url: string | null; volume_label: string };
  prev_id: number | null;
  next_id: number | null;
  narrator: { id: number; slug: string; name: string } | null;
  /** Bound to this chapter — the full-screen player shows these instead of the cover. */
  illustrations?: Illustration[];
}

export interface Comment {
  id: number;
  user: UserBrief & { role?: Role } | null;
  /** Set when posted under a narrator persona; shown instead of the user. */
  narrator?: { id: number; slug: string; name: string; avatar_url: string | null; is_verified: boolean } | null;
  target_type: CommentTargetType;
  target_id: number;
  parent_id: number | null;
  body: string;
  score: number;
  my_vote: -1 | 0 | 1;
  is_deleted: boolean;
  edited_by_staff: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface UserComment extends Comment {
  target: { type: CommentTargetType; id: number; name: string; link: string };
}

/** GET /mod/comments item — every comment site-wide, for the global
 * moderation audit list. `target` is null when the target vanished. */
export interface ModComment extends Comment {
  mod_reviewed: boolean;
  target: { type: CommentTargetType; id: number; name: string; link: string } | null;
}

export type NodeType = 'converter' | 'narrator';
export type NodeState = 'offline' | 'idle' | 'working';

/** GET /mod/nodes item — a worker node authorized in the mod panel. */
export interface WorkerNode {
  id: number;
  name: string;
  type: NodeType;
  rmq_username: string;
  enabled: boolean;
  online: boolean;
  state: NodeState;
  current_job: number | null;
  /** Seconds allowed per minute of estimated audio before a job is requeued. 0 = disabled. */
  job_timeout_seconds_per_minute: number;
  /** narrator nodes only: reading speed used to estimate a narration job's length. 0 = disabled. */
  narration_words_per_minute: number;
  version: string;
  jobs_done: number;
  last_error: string;
  last_error_at: string | null;
  last_seen_at: string | null;
  created_at: string | null;
}

/** One-time credentials returned when a node is created. */
export interface NodeCredentials {
  rmq_username: string;
  secret: string;
  queue: string;
  vhost: string;
  amqp_url: string;
}

export interface LibraryEntry {
  title: TitleCard;
  status: LibraryStatus;
  note: string;
  rating: number | null;
  is_favorite: boolean;
  updated_at: string;
}

export interface ContinueItem {
  title: { id: number; slug: string; name: string; cover_url: string | null };
  chapter: { id: number; name: string; number: number; duration_seconds: number };
  position_seconds: number;
  updated_at: string;
}

export interface HistoryItem {
  chapter: { id: number; name: string; number: number; duration_seconds: number };
  title: { id: number; slug: string; name: string; cover_url: string | null };
  position_seconds: number;
  updated_at: string;
}

export interface CollectionCard {
  id: number;
  name: string;
  description: string;
  is_public: boolean;
  user: UserBrief;
  items_count: number;
  likes_count: number;
  cover_urls: string[];
  created_at: string;
  updated_at: string;
}

export interface CollectionFull extends CollectionCard {
  my_like: boolean;
  items: { position: number; note: string; title: TitleCard }[];
}

export interface PollOption {
  id: number;
  text: string;
  percent: number | null;
}

export interface Poll {
  id: number;
  title: string;
  options: PollOption[];
  total_votes: number | null;
  my_vote: number | null;
  closes_at: number | null;
  closed_at: number | null;
  is_closed: boolean;
  can_vote: boolean;
  can_retract: boolean;
  can_manage: boolean;
  can_view_voters: boolean;
  can_edit: boolean;
}

export interface PollVoters {
  options: { option_id: number; users: { id: number; username: string; display_name: string }[] }[];
}

export interface Announcement {
  id: number;
  slug: string;
  title: string;
  body: string;
  author: { id: number; username: string } | null;
  is_published: boolean;
  is_hidden: boolean;
  created_at: string;
  poll?: Poll | null;
  /** First page of comments, embedded to save a separate request on load. */
  comments?: Paginated<Comment>;
}

export interface NarratorPost {
  id: number;
  narrator: { id: number; slug: string; name: string; avatar_url: string | null } | null;
  title: string;
  body: string;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
  can_edit: boolean;
  poll?: Poll | null;
  /** Only present on the list endpoint. */
  comments_count?: number;
  /** First page of comments, embedded to save a separate request on load. */
  comments?: Paginated<Comment>;
}

export interface Report {
  id: number;
  target_type: ReportTargetType;
  target_id: number;
  reason: string;
  status: ReportStatus;
  resolution_note: string;
  reporter: UserBrief | null;
  target_preview: string;
  target_link: string;
  created_at: string;
  resolved_at: string | null;
}

export interface AuditEntry {
  id: number;
  actor: UserBrief | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, unknown>;
  target: UserBrief | null;
  source: { label: string; href: string } | null;
  created_at: string;
}

export interface ModRequest {
  id: number;
  entity_type: ModRequestEntityType;
  entity_id: number | null;
  action: ModRequestAction;
  payload: Record<string, unknown>;
  status: ModRequestStatus;
  review_note: string;
  submitted_by: UserBrief | null;
  entity: Record<string, unknown> | null;
  /**
   * Both sides of a handover (action 'transfer'), as they stand now; null for
   * every other action. `to` is null when the recipient no longer exists.
   */
  transfer?: ModRequestTransfer | null;
  created_at: string;
  reviewed_at: string | null;
  retry_count: number;
  can_retry: boolean;
}

/** A narrator is handed between users; a title between narrators. */
export type ModRequestTransfer =
  | { from: UserBrief[]; to: UserBrief | null }
  | { from: NarratorRefBrief[]; to: NarratorRefBrief | null };

export interface NarratorRefBrief {
  id: number;
  slug: string;
  name: string;
}

/** GET /mod/queue — the tab counts ignore the page's filters. */
export interface ModQueuePage extends Paginated<ModRequest> {
  counts: {
    all: number;
    transfer: number;
    narrator: number;
    title: number;
    chapter: number;
    author: number;
  };
}

/** GET /users/search — slim account row for pickers. */
export interface UserSearchHit {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  avatar_thumb_url: string | null;
}

export interface Job {
  id: number;
  chapter_id: number;
  chapter_name: string;
  title_name: string;
  status: JobStatus;
  attempts: number;
  error: string;
  created_at: string;
  finished_at: string | null;
}

/** GET /panel/titles/{id}/jobs — `active` counts the whole title, not the page. */
export interface JobsPage extends Paginated<Job> {
  active: number;
}

export interface ReservedUsername {
  id: number;
  username: string;
  note: string;
  created_by_username: string | null;
  created_at: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  per_page: number;
  total: number;
}

export interface ModNarrator {
  id: number;
  slug: string;
  name: string;
  avatar_url: string | null;
  mod_status: ModStatus;
  is_self: boolean;
  titles_count: number;
  subscribers_count: number;
  created_at: string;
  deleted_at: string | null;
  owner: { id: number; username: string; role: Role; badges: Badge[] } | null;
  admin_contact: string | null;
}

export interface ModNarratorList extends Paginated<ModNarrator> {
  counts: { pending: number; approved: number; rejected: number; deleted: number };
}

export interface HomeData {
  announcements: Announcement[];
  continue: ContinueItem[];
  new_titles: TitleCard[];
  banners: Banner[];
  catalog: { items: TitleCard[]; total: number };
}

/** A title not in the catalog yet — AI narration can be requested. */
export interface RequestableTitle {
  ref: string;
  name: string;
  cover_url: string | null;
  year: number | null;
  status: string;
}

export interface SearchSuggest {
  titles: { id: number; slug: string; name: string; author: AuthorBrief | null; cover_url: string | null; cover_thumb_url?: string | null }[];
  narrators: { id: number; slug: string; name: string; avatar_url: string | null }[];
  authors: { id: number; slug: string; name: string; titles_count: number }[];
  collections: { id: number; name: string; items_count: number }[];
  external?: RequestableTitle[];
}

/** Whether the viewer can order a narration now (GET /titles/request-narration). */
export interface OrderStatus {
  authenticated: boolean;
  enabled?: boolean;
  can_order: boolean;
  next_at: string | null;
}

/** A task of the mod queue (GET /mod/narration-jobs). For kind 'stress' the id is the chapter id. */
export interface NarrationJob {
  kind: 'narration' | 'convert' | 'import' | 'stress';
  id: number;
  title: { id: number; slug: string; name: string };
  volume: string;
  number: number;
  name: string;
  status: JobStatus;
  attempts: number;
  error: string;
  chapter_id: number | null;
  created_at: string;
  /** When a node picked the job up; null while it is still queued. */
  claimed_at: string | null;
  finished_at: string | null;
  /** Import jobs: chapters whose text is stored out of all the source has. */
  progress?: { done: number; total: number };
  /** Import jobs: unix time of the next automatic attempt while the source is unreachable. */
  retry_at?: number | null;
  /** Stress jobs: corrections of the last finished run. */
  fixes?: number;
}

export interface NarrationJobList extends Paginated<NarrationJob> {
  counts: { queued: number; processing: number; done: number; error: number };
}

/** Admin narration settings (GET/PUT /admin/narration-settings). */
export interface NarrationSettings {
  enabled: boolean;
  narrator_id: number | null;
  speaker: string;
  pause: number;
  announce: boolean;
  engine: 'silero' | 'device';
  poll_interval_minutes: number;
  has_token: boolean;
}

/** AI stress settings (GET/PUT /admin/stress-settings). The key itself is never returned. */
export interface StressSettings {
  base_url: string;
  model: string;
  temperature: number | null;
  top_p: number | null;
  frequency_penalty: number | null;
  presence_penalty: number | null;
  seed: number | null;
  reasoning_effort: string | null;
  /** JSON object merged into the request body, '' = none. */
  extra: string;
  timeout_seconds: number;
  chunk_chars: number;
  /** '' = the default prompt. */
  system_prompt: string;
  /** 'all' = every word; 'homographs' = only the homodict words (v1). */
  scope: 'all' | 'homographs';
  /** 'all' = pin a stress mark on every word of 2+ vowels; 'changed' = only homographs and corrected words. */
  pin: 'all' | 'changed';
  passes: number;
  english: boolean;
  names: boolean;
  context_chars: number;
  include_title: boolean;
  hint_homographs: boolean;
  include_readings: boolean;
  /** '' = the default English prompt. */
  english_prompt: string;
  overrides: { from: string; to: string }[];
  has_key: boolean;
  default_prompt: string;
  default_prompt_all: string;
  default_prompt_homographs: string;
  default_english_prompt: string;
  usage: { tokens_in: number; tokens_out: number; chapters_done: number };
}

export interface StressTestResult {
  text: string;
  fixes: number;
  /** English word (lowercase) -> Russian transcription found by the model. */
  lexicon: Record<string, string>;
  /** Stress marks written into the text (pin mode). */
  pinned: number;
  tokens_in: number;
  tokens_out: number;
  raw: string[];
}

export type StressJobStatus = 'queued' | 'running' | 'done' | 'error';

/** Per-title AI stress status (GET /panel/titles/{id}/stress). */
export interface TitleStress {
  configured: boolean;
  jobs: {
    chapter_id: number;
    status: StressJobStatus;
    fixes: number;
    error: string | null;
    updated_at: number;
    checked_at: number | null;
  }[];
}

/** What the AI is doing with a chapter (GET /panel/stress/{id}/live). */
export interface StressLive {
  status: StressJobStatus;
  error: string | null;
  fixes: number;
  now: number;
  live: {
    phase: 'engine' | 'waiting' | 'thinking' | 'writing' | 'done' | 'error';
    model: string;
    chunk: number;
    chunks: number;
    pass: number;
    passes: number;
    started_at: number;
    updated_at: number;
    /** The last part of the model's thinking in the current call. */
    reasoning: string;
    reasoning_chars: number;
    answer: string;
    /** Answers of the finished calls. */
    done: string;
  } | null;
}

export interface BackupSchedule {
  enabled: boolean;
  frequency: 'daily' | 'weekly' | 'interval';
  hour: number;
  minute: number;
  weekday: number;
  interval_days: number;
  last_run_at: string | null;
}

export type BackupDestType = 's3' | 'r2' | 'webdav' | 'local';

export interface BackupDestination {
  id: string;
  label: string;
  type: BackupDestType;
  path: string;
  bucket?: string;
  region?: string;
  endpoint?: string;
  account_id?: string;
  access_key_id?: string;
  secret_access_key?: string;
  url?: string;
  username?: string;
  password?: string;
  headers?: { key: string; value: string }[];
  /** Files backups only: mirror the media tree file-by-file instead of uploading a .tar.gz, skipping files already there. */
  mirror?: boolean;
  /** How many DB backups to keep at this destination before pruning the oldest. */
  db_keep: number;
  /** How many file backups to keep here. Only applies when mirror is off (a mirror has no versions to prune). */
  files_keep?: number;
  /** Subfolder under `path` for DB backups, on top of it regardless of type/mirror mode. */
  db_path?: string;
  /** Subfolder under `path` for file backups, on top of it regardless of type/mirror mode. */
  files_path?: string;
}

export interface BackupSettings {
  db: BackupSchedule;
  files: BackupSchedule;
  destinations: BackupDestination[];
  notify_on_success: boolean;
  retention: number;
}

export interface BackupRunItem {
  id: number;
  type: 'db' | 'files';
  status: 'running' | 'success' | 'failed';
  destination: string;
  error: string | null;
  size_bytes: number | null;
  started_at: number | null;
  finished_at: number | null;
}

export interface BackupRestorePoint {
  name: string;
  at: string;
}

export interface StorageSettings {
  driver: '' | 'local' | 's3';
  effective_driver: 'local' | 's3';
  env_driver: string;
  s3_account_id: string;
  s3_bucket: string;
  s3_access_key_id: string;
  s3_public_url: string;
  s3_endpoint: string;
  s3_region: string;
  has_secret: boolean;
}

export interface Banner {
  id: number;
  image_url: string;
  url: string;
  is_enabled?: boolean;
  is_public?: boolean;
  placement?: 'both' | 'site' | 'app';
  group?: string;
  group_id?: number | null;
  modal_title?: string;
  modal_html?: string;
  sort_order?: number;
}

export type FriendStatus = 'self' | 'none' | 'friends' | 'outgoing' | 'incoming';

export interface Friendship {
  status: FriendStatus;
  friends_count: number;
}

export interface FriendRequestItem {
  user: UserBrief;
  created_at: string;
}

export interface FriendsData {
  friends: UserBrief[];
  incoming: FriendRequestItem[];
  outgoing: FriendRequestItem[];
}

export interface UserProfile {
  user: UserPublic;
  stats: {
    planning: number;
    in_progress: number;
    completed: number;
    dropped: number;
    comments: number;
    favorites: number;
    seconds_listened: number;
  };
  score_stats: ScoreStats;
  activity: ListeningHeatmapData;
  friendship: Friendship;
  can_message: boolean;
  /** The viewer has blocked this user (no DMs either way). */
  is_blocked: boolean;
  /** The viewer may block this user (false for themselves and users with users.unblockable). */
  can_block: boolean;
  listening_now: ListeningNow | null;
}

/** GET /me/blocks */
export interface BlockedUser {
  user: UserBrief;
  blocked_at: number;
}

export interface ListeningNow {
  title: { id: number; slug: string; name: string; cover_thumb_url: string | null; volume_label: string };
  volume: { number: number; name: string };
  chapter: { id: number; name: string; number: number; number_end: number | null };
}

export interface ListeningHeatmapData {
  year: number;
  years: number[];
  days: Record<string, number>;
}

export interface ScoreStats {
  scores: { score: number; titles: number; hours: number }[];
  countries: { country: string; count: number }[];
}

export interface StatsBreakdown {
  lists: Record<LibraryStatus, number>;
  /** New library entries (any list) in the last 30 days. */
  lists_30d: number;
  favorites_30d: number;
  rating_distribution: Record<string, number>;
}

/** GET /panel/titles/{id}/stats — private per-title stats. */
export interface TitleStats extends StatsBreakdown {
  id: number;
  slug: string;
  name: string;
  listens: number;
  avg_rating: number | null;
  rating_count: number;
  favorites_count: number;
  chapters_count: number;
  views_count: number;
  /** Distinct users with progress on any chapter. */
  listeners: number;
  comments_count: number;
  /** All-time plays started in the embeddable widget. */
  embed_plays: number;
}

/** One day of a stats window (title or narrator). */
export interface StatsDay {
  day: string;
  listen_seconds: number;
  listeners: number;
  /** First-time viewers of the title page that day. */
  views: number;
  ratings: number;
  favorites: number;
  library_adds: number;
  comments: number;
  /** Plays started in the embeddable widget that day. */
  embed_plays: number;
  /** Narrator stats only: new subscribers that day. */
  subscribers?: number;
}

export interface TitleStatsChapter {
  id: number;
  number: number;
  number_end: number | null;
  name: string;
  volume_number: number;
  duration_seconds: number;
  listeners: number;
  /** Listeners who reached 95% of the chapter. */
  finished: number;
}

/** GET /panel/titles/{id}/stats?days= */
export interface TitleStatsFull extends TitleStats {
  days: number;
  /** Sites embedding the widget (top 20 by plays). */
  embed_sites: { host: string; plays: number; first_seen: number; last_seen: number }[];
  listen_seconds: number;
  series: StatsDay[];
  chapters: TitleStatsChapter[];
}

export interface NarratorStats {
  subscribers_count: number;
  subscribers_30d: number;
  totals: StatsBreakdown & {
    listens: number;
    favorites: number;
    ratings: number;
    views: number;
    comments: number;
    /** Distinct users with progress on any of the narrator's titles. */
    listeners: number;
    avg_rating: number | null;
    /** All-time listening seconds across the titles. */
    listen_seconds: number;
    embed_plays: number;
  };
  titles: TitleStats[];
  days: number;
  series: StatsDay[];
}

export interface Author {
  id: number;
  name: string;
  slug: string;
  titles_count: number;
}

export interface AuthorFull extends Author {
  bio: string;
  links: string[];
  titles: TitleCard[];
  created_at: string;
  can_edit: boolean;
}

export interface DmcaRequest {
  id: number;
  name: string;
  email: string;
  country: string;
  content_url: string;
  content_urls: string[];
  original_urls: string[];
  proof_url: string;
  description: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolution_note: string;
  reporter: { id: number; username: string } | null;
  created_at: string;
  resolved_at: string | null;
}

export interface DashboardStats {
  users: number;
  new_users_7d: number;
  titles_total: number;
  titles_pending: number;
  chapters_total: number;
  narrators_total: number;
  comments_total: number;
  collections_total: number;
  listens_total: number;
  pending_requests: number;
  open_reports: number;
  mods_online: number;
  jobs_queued: number;
  jobs_processing: number;
  jobs_error: number;
  review_queue: number;
  comments_unchecked: number;
  push_subscribers: number;
  app_users: number;
}

/** GET /mod/review-queue item — a title that bypassed the normal pending
 * queue (bypass.moderation user or ranobelib/panel import) and hasn't had a
 * mod's eyes on it yet. */
export interface ReviewQueueItem {
  id: number;
  slug: string;
  name: string;
  is_imported: boolean;
  created_by: string | null;
  created_at: string;
}

/** One entry of the permission catalog (GET /mod/roles). */
export interface ModPermission {
  slug: string;
  name: string;
  category: string;
  description: string;
}

/** A role with its permissions, as returned by /mod/roles. */
export interface ModRole {
  id: number;
  slug: string;
  /** The role's name, shown in mod menus. */
  name: string;
  /** Optional label shown on profiles (may be empty / shared). */
  public_name: string;
  is_system: boolean;
  priority: number;
  badge_id: number | null;
  badge: Badge | null;
  permissions: string[];
  is_wildcard: boolean;
  member_count: number;
}

/** {slug, name, priority} for the user-editor role dropdown (GET /mod/role-options). */
export interface RoleOption {
  slug: string;
  name: string;
  priority: number;
}

export interface RecapTitle {
  slug: string;
  name: string;
  cover_url: string | null;
  seconds: number;
}

export interface RecapNarrator {
  id: number;
  slug: string;
  name: string;
  seconds: number;
}

/** Admin-authored yearly recap card: raw HTML template + scoped CSS. */
export interface RecapDesign {
  html: string;
  css: string;
}

/** GET /me/recap (month) or /me/recap/{year} (year). */
export interface Recap {
  scope: 'month' | 'year';
  period_label: string;
  username: string;
  display_name: string;
  total_seconds: number;
  files_count: number;
  titles_count: number;
  books_finished: number;
  active_days: number;
  top_titles: RecapTitle[];
  top_narrators: RecapNarrator[];
  /** Present only on yearly recaps. */
  design?: RecapDesign;
  year?: number;
}

/** GET /mod/recap/design — admin editor state for a year's card. */
export interface RecapDesignState {
  year: number;
  design: RecapDesign;
  notify_text: string;
  generated: number;
}
