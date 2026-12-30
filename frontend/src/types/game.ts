export type QuestionType =
  | "standard"
  | "no_risk"
  | "stake_self"
  | "cat_in_bag"
  | "secret_public"
  | "secret_bonus"
  | "auction"
  | "for_all";

export type MediaKind = "none" | "image" | "audio_clip" | "muted_video";

export type MediaEffect =
  | "normal"
  | "audio_reversed"
  | "audio_fast"
  | "audio_slow"
  | "image_blur_reveal"
  | "video_bw";

export type HostMode = "ai" | "human";

export type FalsestartMode = "balanced" | "strict" | "off";

export type BuzzerMode = "any_member" | "captain_only";

export type KeyMode = "server" | "byok";

export type GamePhase =
  | "LOBBY"
  | "PACK_GENERATION"
  | "ROUND_INTRO"
  | "BOARD_SELECT"
  | "SPECIAL_CAT_ASSIGN"
  | "SPECIAL_CAT_PRICE"
  | "SPECIAL_AUCTION_BID"
  | "QUESTION_READING"
  | "BUZZ_WINDOW"
  | "TEAM_ANSWER_INPUT"
  | "SOLO_ANSWER_INPUT"
  | "FOR_ALL_INPUT"
  | "JUDGEMENT"
  | "QUESTION_REVEAL"
  | "FINAL_ELIMINATION"
  | "FINAL_WAGER"
  | "FINAL_ANSWER"
  | "FINAL_REVEAL"
  | "MATCH_SUMMARY";

export interface QuestionItem {
  id: string;
  base_price: number;
  price: number;
  type: QuestionType;
  cat_topic: string | null;
  media_kind: MediaKind;
  media_effect: MediaEffect;
  media_query_en: string | null;
  media_query_ru: string | null;
  media_token: string | null;
  clip_duration_sec: number;
  question_text: string;
  fallback_text: string | null;
  answer: string;
  accepted_answers: string[];
  rejected_answers: string[];
  comment: string;
  played: boolean;
}

export interface ThemeItem {
  title: string;
  description: string;
  questions: QuestionItem[];
}

export interface RoundData {
  round_number: number;
  multiplier: number;
  themes: ThemeItem[];
}

export interface FinalThemeItem {
  id: string;
  title: string;
  question_text: string;
  answer: string;
  accepted_answers: string[];
  comment: string;
  eliminated: boolean;
}

export interface GamePack {
  pack_id: string;
  title: string;
  language: string;
  rounds: RoundData[];
  final_themes: FinalThemeItem[];
}

export interface AuthUser {
  user_id: string;
  username: string;
}

export interface CustomThemeSpec {
  title: string;
  format: string;
}

export interface PackGenerateRequest {
  topic_prompt: string;
  difficulty: "easy" | "medium" | "hard";
  rounds_count: number;
  themes_per_round: number;
  model_id: string;
  judge_model_id?: string;
  key_mode: KeyMode;
  server_pin: string;
  include_multimedia: boolean;
  sigame_fun_mode: boolean;
  media_per_round: number;
  custom_themes: CustomThemeSpec[];
}

export interface GenerationProgress {
  status:
    | "idle"
    | "planning"
    | "generating"
    | "resolving_media"
    | "ready"
    | "failed";
  percent: number;
  message: string;
  completed_topics: number;
  total_topics: number;
  theme_titles: string[];
  error: string | null;
}

export interface RoomSettings {
  host_mode: HostMode;
  falsestart_mode: FalsestartMode;
  buzzer_mode: BuzzerMode;
  turn_mode: "by_turns" | "classic";
  reading_wpm: number;
  buzz_window_sec: number;
  answer_time_sec: number;
  reveal_time_sec: number;
  allow_appeals: boolean;
}

export interface TeamChatMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  text: string;
  is_suggestion: boolean;
  timestamp: number;
}

export interface PlayerPublic {
  player_id: string;
  name: string;
  role: "host" | "player" | "spectator";
  team_id: string | null;
  is_captain: boolean;
  connected: boolean;
  falsestart_locked: boolean;
  fast_buzzes: number;
  correct_answers: number;
}

export interface TeamPublic {
  team_id: string;
  name: string;
  color: string;
  score: number;
  ready: boolean;
  blocked_for_question: boolean;
  cooldown_until: number;
  suggested_cells: string[];
  has_submitted_all: boolean;
  final_wager_submitted: boolean;
  final_answer_submitted: boolean;
}

export interface BoardCellPublic {
  cell_id: string;
  price: number;
  played: boolean;
}

export interface BoardThemePublic {
  title: string;
  cells: BoardCellPublic[];
}

export interface ActiveQuestionPublic {
  cell_id: string;
  theme_title: string;
  display_topic: string;
  price: number;
  type: QuestionType;
  media_kind: MediaKind;
  media_effect: MediaEffect;
  media_url: string | null;
  clip_duration_sec: number;
  unmute_media: boolean;
  visible_text: string;
  reading_duration_sec: number;
  total_words: number;
  revealed_words: number;
  answering_team_id: string | null;
  answering_player_id: string | null;
  submitted_answer: string | null;
  last_verdict: "correct" | "incorrect" | null;
  verdict_reason: string | null;
  revealed_answer: string | null;
  revealed_comment: string | null;
  can_appeal: boolean;
}

export interface AuctionStatePublic {
  current_bid: number;
  highest_bidder_team_id: string | null;
  turn_team_id: string | null;
  passed_team_ids: string[];
  min_next_bid: number;
  is_all_in: boolean;
}

export interface CatStatePublic {
  giver_team_id: string;
  target_team_id: string | null;
  secret_topic: string | null;
  can_keep_self: boolean;
  price_options: number[];
}

export interface FinalRevealItem {
  team_id: string;
  team_name: string;
  answer: string;
  wager: number;
  is_correct: boolean;
  reason: string;
  new_score: number;
}

export interface FinalThemePublic {
  id: string;
  title: string;
  eliminated: boolean;
}

export interface FinalStatePublic {
  themes: FinalThemePublic[];
  active_theme_title: string | null;
  question_text: string | null;
  eliminating_team_id: string | null;
  reveals: FinalRevealItem[];
  revealed_count: number;
  correct_answer: string | null;
  comment: string | null;
}

export interface HostSpoilerPayload {
  answer: string;
  accepted_answers: string[];
  rejected_answers: string[];
  comment: string;
  full_question_text: string;
  type: QuestionType;
  cat_topic: string | null;
  for_all_submissions: Record<string, string>;
  final_wagers: Record<string, number>;
  final_answers: Record<string, string>;
}

export interface PublicRoomSnapshot {
  room_code: string;
  host_player_id: string;
  phase: GamePhase;
  round_number: number;
  selecting_team_id: string | null;
  settings: RoomSettings;
  generation: GenerationProgress;
  pack_title: string | null;
  teams: TeamPublic[];
  players: PlayerPublic[];
  board: BoardThemePublic[];
  active_question: ActiveQuestionPublic | null;
  auction: AuctionStatePublic | null;
  cat: CatStatePublic | null;
  final_state: FinalStatePublic | null;
  phase_ends_at: number | null;
  server_now: number;
  paused: boolean;
  you_player_id: string | null;
  your_team_chat: TeamChatMessage[];
  host_spoiler: HostSpoilerPayload | null;
  server_has_ai_key: boolean;
  room_has_byok_key: boolean;
  has_password: boolean;
  qr_join_url: string;
  can_select_cell?: boolean;
  can_submit_answer?: boolean;
}

export interface SavedThemeEntry {
  theme_key: string;
  pack_id: string;
  pack_title: string;
  title: string;
  questions_count: number;
  has_multimedia: boolean;
  created_at: number;
  owner_id?: string;
  owner_name?: string;
}

export interface SavedPackSummary {
  pack_id: string;
  title: string;
  model_id: string;
  created_at: number;
  rounds_count: number;
  themes_count: number;
  questions_count: number;
  theme_titles: string[];
  owner_id?: string;
  owner_name?: string;
}

export interface SiBrowserPackSummary {
  package_id: number;
  id?: number;
  title: string;
  authors?: string[] | string;
  tags?: string[] | string;
  date?: string;
  logo_url?: string;
  direct_download_url?: string;
}

export interface SiBrowserThemePreview {
  theme_key: string;
  title: string;
  questions_count: number;
  has_multimedia: boolean;
  round_index?: number;
}

export interface SiBrowserRoundPreview {
  round_number: number;
  name?: string;
  title?: string;
  themes: SiBrowserThemePreview[];
}

export interface SiBrowserPackPreview {
  package_id: number;
  title: string;
  authors?: string[] | string;
  tags?: string[] | string;
  rounds: SiBrowserRoundPreview[];
  final_count?: number;
  total_themes?: number;
  total_questions?: number;
}

export interface SiBrowserImportRequest {
  package_id: number;
  selected_theme_keys?: string[];
  split_size?: number;
  title?: string;
}

export interface AssemblePackRequest {
  title: string;
  theme_keys: string[];
  themes_per_round: number;
}

export interface ModelInfo {
  id: string;
  label: string;
  tier: string;
  supports_strict_json: boolean;
}

export type SfxName =
  | "round_start"
  | "cell_open"
  | "cat_in_bag"
  | "auction"
  | "no_risk"
  | "for_all"
  | "secret_bonus"
  | "buzz_ready"
  | "buzz_win"
  | "falsestart"
  | "correct"
  | "wrong"
  | "tick"
  | "final_reveal"
  | "victory";

export type ClientWsAction =
  | { type: "ping" }
  | { type: "update_settings"; settings: Partial<RoomSettings> }
  | { type: "create_team"; name: string; color?: string }
  | { type: "delete_team"; team_id: string }
  | { type: "join_team"; team_id: string }
  | { type: "leave_team" }
  | { type: "set_captain"; player_id: string }
  | { type: "set_ready"; ready: boolean }
  | { type: "start_game" }
  | { type: "select_cell"; cell_id: string }
  | { type: "suggest_cell"; cell_id: string }
  | { type: "cat_assign_target"; target_team_id: string }
  | { type: "cat_choose_price"; price: number }
  | { type: "auction_bid"; amount: number; is_all_in?: boolean }
  | { type: "auction_pass" }
  | { type: "buzz" }
  | { type: "submit_answer"; answer: string }
  | { type: "submit_for_all"; answer: string }
  | { type: "judge_answer"; is_correct: boolean; reason?: string }
  | { type: "appeal_verdict" }
  | { type: "final_eliminate_theme"; theme_id: string }
  | { type: "final_submit_wager"; wager: number }
  | { type: "final_submit_answer"; answer: string }
  | { type: "team_chat"; text: string; is_suggestion?: boolean }
  | { type: "toggle_pause" }
  | { type: "next_phase" }
  | { type: "return_to_lobby" }
  | { type: "host_skip_question" }
  | { type: "host_override_score"; team_id: string; score: number }
  | { type: "host_move_player"; player_id: string; team_id: string | null }
  | { type: "host_transfer"; new_host_id: string };

export type ServerWsMessage =
  | { type: "snapshot"; data: PublicRoomSnapshot }
  | {
      type: "toast";
      level: "info" | "success" | "warning" | "error";
      message: string;
    }
  | { type: "sfx"; sound: SfxName }
  | { type: "pong"; server_now: number };
