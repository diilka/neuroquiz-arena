"""Frozen Pydantic v2 data contracts for the Svoya Igra backend."""

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

QuestionType = Literal[
    "standard",
    "no_risk",
    "stake_self",
    "cat_in_bag",
    "secret_public",
    "secret_bonus",
    "auction",
    "for_all",
]
MediaKind = Literal["none", "image", "audio_clip", "muted_video"]
MediaEffect = Literal[
    "normal",
    "audio_reversed",
    "audio_fast",
    "audio_slow",
    "image_blur_reveal",
    "video_bw",
]
HostMode = Literal["ai", "human"]
FalsestartMode = Literal["balanced", "strict", "off"]
BuzzerMode = Literal["any_member", "captain_only"]
KeyMode = Literal["server", "byok"]

GamePhase = Literal[
    "LOBBY",
    "PACK_GENERATION",
    "ROUND_INTRO",
    "BOARD_SELECT",
    "SPECIAL_CAT_ASSIGN",
    "SPECIAL_CAT_PRICE",
    "SPECIAL_AUCTION_BID",
    "QUESTION_READING",
    "BUZZ_WINDOW",
    "TEAM_ANSWER_INPUT",
    "SOLO_ANSWER_INPUT",
    "FOR_ALL_INPUT",
    "JUDGEMENT",
    "QUESTION_REVEAL",
    "FINAL_ELIMINATION",
    "FINAL_WAGER",
    "FINAL_ANSWER",
    "FINAL_REVEAL",
    "MATCH_SUMMARY",
]


class QuestionItem(BaseModel):
    """Single question inside a theme."""

    id: str
    base_price: int
    price: int
    type: QuestionType = "standard"
    cat_topic: str | None = None
    media_kind: MediaKind = "none"
    media_effect: MediaEffect = "normal"
    media_query_en: str | None = None
    media_query_ru: str | None = None
    media_token: str | None = None
    clip_duration_sec: int = 8
    question_text: str
    fallback_text: str | None = None
    answer: str
    accepted_answers: list[str] = Field(default_factory=list)
    rejected_answers: list[str] = Field(default_factory=list)
    comment: str = ""
    played: bool = False


class ThemeItem(BaseModel):
    """Theme containing questions for a round."""

    title: str
    description: str = ""
    questions: list[QuestionItem]


class RoundData(BaseModel):
    """Single round with multiplier and themes."""

    round_number: int
    multiplier: int
    themes: list[ThemeItem]


class FinalThemeItem(BaseModel):
    """Theme candidate for the final round."""

    id: str
    title: str
    question_text: str
    answer: str
    accepted_answers: list[str] = Field(default_factory=list)
    comment: str = ""
    eliminated: bool = False


class GamePack(BaseModel):
    """Complete generated or loaded game pack."""

    pack_id: str
    title: str
    language: str = "ru"
    rounds: list[RoundData]
    final_themes: list[FinalThemeItem]


class CustomThemeSpec(BaseModel):
    """User-specified theme slot for 1-by-1 pack builder."""

    title: str
    format: str = "auto"


class PackGenerateRequest(BaseModel):
    """Request payload for AI game pack generation."""

    topic_prompt: str = (
        "Разнообразные интересные темы, поп-культура, музыка, кино, наука и история"
    )
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    rounds_count: int = 3
    themes_per_round: int = 5
    model_id: str = "deepseek/deepseek-v4.1-flash-1214"
    judge_model_id: str = ""
    key_mode: KeyMode = "server"
    server_pin: str = ""
    include_multimedia: bool = True
    sigame_fun_mode: bool = True
    media_per_round: int = 3
    custom_themes: list[CustomThemeSpec] = Field(default_factory=list)

    @field_validator("media_per_round", mode="before")
    @classmethod
    def _clamp_media_per_round(cls, v: Any) -> int:
        try:
            val = int(v)
        except (TypeError, ValueError):
            val = 3
        return max(0, min(30, val))


class GenerationProgress(BaseModel):
    """Live progress of pack generation."""

    status: Literal[
        "idle", "planning", "generating", "resolving_media", "ready", "failed"
    ] = "idle"
    percent: int = 0
    message: str = ""
    completed_topics: int = 0
    total_topics: int = 0
    theme_titles: list[str] = Field(default_factory=list)
    error: str | None = None


class RoomSettings(BaseModel):
    """Configurable rules and timings for a game room."""

    host_mode: HostMode = "ai"
    falsestart_mode: FalsestartMode = "balanced"
    buzzer_mode: BuzzerMode = "any_member"
    turn_mode: Literal["by_turns", "classic"] = "by_turns"
    reading_wpm: int = 105
    buzz_window_sec: int = 8
    answer_time_sec: int = 25
    reveal_time_sec: int = 8
    allow_appeals: bool = True


class TeamChatMessage(BaseModel):
    """Message in private team chat."""

    id: str
    sender_id: str
    sender_name: str
    text: str
    is_suggestion: bool = False
    timestamp: float


class PlayerPublic(BaseModel):
    """Publicly visible player state."""

    player_id: str
    name: str
    role: Literal["host", "player", "spectator"]
    team_id: str | None = None
    is_captain: bool = False
    connected: bool = True
    falsestart_locked: bool = False
    fast_buzzes: int = 0
    correct_answers: int = 0


class TeamPublic(BaseModel):
    """Publicly visible team state."""

    team_id: str
    name: str
    color: str
    score: int = 0
    ready: bool = False
    blocked_for_question: bool = False
    cooldown_until: float = 0.0
    suggested_cells: list[str] = Field(default_factory=list)
    has_submitted_all: bool = False
    final_wager_submitted: bool = False
    final_answer_submitted: bool = False


class BoardCellPublic(BaseModel):
    """Public board cell without question type or answer."""

    cell_id: str
    price: int
    played: bool


class BoardThemePublic(BaseModel):
    """Public board row for a theme."""

    title: str
    cells: list[BoardCellPublic]


class ActiveQuestionPublic(BaseModel):
    """Public state of the currently active question."""

    cell_id: str
    theme_title: str
    display_topic: str
    price: int
    type: QuestionType
    media_kind: MediaKind
    media_effect: MediaEffect = "normal"
    media_url: str | None = None
    clip_duration_sec: int = 8
    unmute_media: bool = False
    visible_text: str
    reading_duration_sec: float = 4.0
    total_words: int = 0
    revealed_words: int = 0
    answering_team_id: str | None = None
    answering_player_id: str | None = None
    submitted_answer: str | None = None
    last_verdict: Literal["correct", "incorrect"] | None = None
    verdict_reason: str | None = None
    revealed_answer: str | None = None
    revealed_comment: str | None = None
    can_appeal: bool = False


class AuctionStatePublic(BaseModel):
    """Public state for an auction special question."""

    current_bid: int
    highest_bidder_team_id: str | None = None
    turn_team_id: str | None = None
    passed_team_ids: list[str] = Field(default_factory=list)
    min_next_bid: int
    is_all_in: bool = False


class CatStatePublic(BaseModel):
    """Public state for a cat-in-bag special question."""

    giver_team_id: str
    target_team_id: str | None = None
    secret_topic: str | None = None
    can_keep_self: bool = False
    price_options: list[int] = Field(default_factory=list)


class FinalRevealItem(BaseModel):
    """Single team's revealed result in the final round."""

    team_id: str
    team_name: str
    answer: str
    wager: int
    is_correct: bool
    reason: str = ""
    new_score: int


class FinalStatePublic(BaseModel):
    """Public state of the final round."""

    themes: list[dict[str, Any]]
    active_theme_title: str | None = None
    question_text: str | None = None
    eliminating_team_id: str | None = None
    reveals: list[FinalRevealItem] = Field(default_factory=list)
    revealed_count: int = 0
    correct_answer: str | None = None
    comment: str | None = None


class HostSpoilerPayload(BaseModel):
    """Spoiler payload sent only to the human host."""

    answer: str
    accepted_answers: list[str]
    rejected_answers: list[str]
    comment: str
    full_question_text: str
    type: QuestionType
    cat_topic: str | None = None
    for_all_submissions: dict[str, str] = Field(default_factory=dict)
    final_wagers: dict[str, int] = Field(default_factory=dict)
    final_answers: dict[str, str] = Field(default_factory=dict)


class PublicRoomSnapshot(BaseModel):
    """Complete public (and per-recipient) room state snapshot."""

    room_code: str
    host_player_id: str
    phase: GamePhase
    round_number: int = 1
    selecting_team_id: str | None = None
    settings: RoomSettings
    generation: GenerationProgress
    pack_title: str | None = None
    teams: list[TeamPublic]
    players: list[PlayerPublic]
    board: list[BoardThemePublic] = Field(default_factory=list)
    active_question: ActiveQuestionPublic | None = None
    auction: AuctionStatePublic | None = None
    cat: CatStatePublic | None = None
    final_state: FinalStatePublic | None = None
    phase_ends_at: float | None = None
    server_now: float
    paused: bool = False
    you_player_id: str | None = None
    your_team_chat: list[TeamChatMessage] = Field(default_factory=list)
    host_spoiler: HostSpoilerPayload | None = None
    server_has_ai_key: bool = False
    room_has_byok_key: bool = False
    has_password: bool = False
    qr_join_url: str = ""
    can_select_cell: bool = False
    can_submit_answer: bool = False


class SavedThemeEntry(BaseModel):
    """Metadata of a single generated theme stored in pack history."""

    theme_key: str
    pack_id: str
    pack_title: str
    title: str
    questions_count: int
    has_multimedia: bool = False
    created_at: float
    owner_id: str = ""
    owner_name: str = ""


class SavedPackSummary(BaseModel):
    """Summary of a persisted GamePack in local server history."""

    pack_id: str
    title: str
    model_id: str = ""
    created_at: float
    rounds_count: int
    themes_count: int
    questions_count: int
    theme_titles: list[str] = Field(default_factory=list)
    owner_id: str = ""
    owner_name: str = ""


class AssemblePackRequest(BaseModel):
    """Request to assemble a fresh GamePack out of existing saved themes."""

    title: str = "Сборный микс из готовых тем"
    theme_keys: list[str]
    themes_per_round: int = 5
