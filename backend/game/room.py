"""Server-authoritative multiplayer game room engine for Svoya Igra (SIGame)."""

from __future__ import annotations

import asyncio
import logging
import secrets
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Literal

from fastapi import WebSocket

from backend.config import SecretKey, settings
from backend.schemas import (
    ActiveQuestionPublic,
    AuctionStatePublic,
    BoardCellPublic,
    BoardThemePublic,
    CatStatePublic,
    FinalRevealItem,
    FinalStatePublic,
    FinalThemeItem,
    GamePack,
    GamePhase,
    GenerationProgress,
    HostSpoilerPayload,
    PackGenerateRequest,
    PlayerPublic,
    PublicRoomSnapshot,
    QuestionItem,
    RoomSettings,
    RoundData,
    TeamChatMessage,
    TeamPublic,
    ThemeItem,
)

logger = logging.getLogger(__name__)

TEAM_PALETTE = [
    "#3b82f6",  # Blue
    "#f59e0b",  # Amber
    "#10b981",  # Emerald
    "#ef4444",  # Red
    "#8b5cf6",  # Violet
    "#ec4899",  # Pink
]


@dataclass
class PlayerInternal:
    """Internal server representation of a connected or offline player."""

    player_id: str
    session_token: str
    name: str
    role: Literal["host", "player", "spectator"] = "player"
    team_id: str | None = None
    is_captain: bool = False
    connected: bool = False
    falsestart_locked: bool = False
    fast_buzzes: int = 0
    correct_answers: int = 0

    def to_public(self) -> PlayerPublic:
        return PlayerPublic(
            player_id=self.player_id,
            name=self.name,
            role=self.role,
            team_id=self.team_id,
            is_captain=self.is_captain,
            connected=self.connected,
            falsestart_locked=self.falsestart_locked,
            fast_buzzes=self.fast_buzzes,
            correct_answers=self.correct_answers,
        )


@dataclass
class TeamInternal:
    """Internal server representation of a team."""

    team_id: str
    name: str
    color: str
    score: int = 0
    ready: bool = False
    blocked_for_question: bool = False
    cooldown_until: float = 0.0
    suggested_cells: list[str] = field(default_factory=list)
    has_submitted_all: bool = False
    final_wager: int | None = None
    final_answer: str | None = None
    final_wager_submitted: bool = False
    final_answer_submitted: bool = False

    def to_public(self) -> TeamPublic:
        return TeamPublic(
            team_id=self.team_id,
            name=self.name,
            color=self.color,
            score=self.score,
            ready=self.ready,
            blocked_for_question=self.blocked_for_question,
            cooldown_until=self.cooldown_until,
            suggested_cells=list(self.suggested_cells),
            has_submitted_all=self.has_submitted_all,
            final_wager_submitted=self.final_wager_submitted,
            final_answer_submitted=self.final_answer_submitted,
        )


@dataclass
class ActiveQuestionInternal:
    """Internal state for the currently active question."""

    cell_id: str
    theme_idx: int
    question_idx: int
    question: QuestionItem
    theme_title: str
    display_topic: str
    price: int
    words: list[str]
    total_words: int
    revealed_words: int = 0
    answering_team_id: str | None = None
    answering_player_id: str | None = None
    submitted_answer: str | None = None
    last_verdict: Literal["correct", "incorrect"] | None = None
    verdict_reason: str | None = None
    can_appeal: bool = False
    appealed: bool = False
    for_all_submissions: dict[str, tuple[str, str]] = field(default_factory=dict)
    question_started_at: float = 0.0
    reading_duration_sec: float = 4.0


@dataclass
class AuctionInternal:
    """Internal state for an auction question."""

    current_bid: int
    highest_bidder_team_id: str | None
    turn_team_id: str | None
    passed_team_ids: list[str] = field(default_factory=list)
    min_next_bid: int = 100
    is_all_in: bool = False
    eligible_team_ids: list[str] = field(default_factory=list)


@dataclass
class CatInternal:
    """Internal state for a cat-in-bag or secret_public question."""

    giver_team_id: str
    target_team_id: str | None = None
    secret_topic: str | None = None
    can_keep_self: bool = False
    price_options: list[int] = field(default_factory=list)


@dataclass
class FinalInternal:
    """Internal state for the final round."""

    participating_team_ids: list[str] = field(default_factory=list)
    elimination_order: list[str] = field(default_factory=list)
    eliminating_team_id: str | None = None
    active_theme: FinalThemeItem | None = None
    reveals: list[FinalRevealItem] = field(default_factory=list)
    revealed_count: int = 0


def create_demo_pack() -> GamePack:
    """Create a built-in demonstration pack covering all SIGame question types."""
    round1_themes = [
        ThemeItem(
            title="Кино и Мультфильмы",
            description="Культовые фильмы, анимация и саундтреки",
            questions=[
                QuestionItem(
                    id="r1_t1_q1",
                    base_price=100,
                    price=100,
                    type="standard",
                    question_text="Какой зелёный огр живёт на болоте и дружит с болтливым Ослом?",
                    answer="Шрек",
                    accepted_answers=["Shrek", "Шрэк"],
                    comment="Первый мультфильм «Шрек» вышел в 2001 году и получил первый в истории «Оскар» за лучший анимационный фильм.",
                ),
                QuestionItem(
                    id="r1_t1_q2",
                    base_price=200,
                    price=200,
                    type="no_risk",
                    question_text="В каком фильме Кристофера Нолана команда проникает в сны людей с помощью специального устройства?",
                    answer="Начало",
                    accepted_answers=["Inception"],
                    comment="Вопрос без риска: даже при ошибке баллы не списываются.",
                ),
                QuestionItem(
                    id="r1_t1_q3",
                    base_price=300,
                    price=300,
                    type="cat_in_bag",
                    cat_topic="Неожиданный кроссовер",
                    question_text="Какой актёр озвучил Железного Дровосека... шутка! Кто сыграл Тони Старка в киновселенной Marvel?",
                    answer="Роберт Дауни-младший",
                    accepted_answers=["Robert Downey Jr", "Роберт Дауни младший", "Дауни младший"],
                    comment="С фильма «Железный человек» (2008) началась киновселенная Marvel.",
                ),
                QuestionItem(
                    id="r1_t1_q4",
                    base_price=400,
                    price=400,
                    type="for_all",
                    question_text="Назовите фамилию режиссёра фильмов «Криминальное чтиво» и «Убить Билла».",
                    answer="Тарантино",
                    accepted_answers=["Квентин Тарантино", "Quentin Tarantino", "Tarantino"],
                    comment="Всеобщий квиз: каждая команда отвечает одновременно!",
                ),
            ],
        ),
        ThemeItem(
            title="Наука и Космос",
            description="Планеты, открытия и физика",
            questions=[
                QuestionItem(
                    id="r1_t2_q1",
                    base_price=100,
                    price=100,
                    type="secret_bonus",
                    question_text="Подарок от жюри! Команда получает бонусные очки без вопроса — просто за смелость!",
                    answer="Бонус",
                    accepted_answers=[],
                    comment="Счастливая ячейка: +100 очков вашей команде!",
                ),
                QuestionItem(
                    id="r1_t2_q2",
                    base_price=200,
                    price=200,
                    type="standard",
                    question_text="Какая планета Солнечной системы известна своими гигантскими кольцами изо льда и пыли?",
                    answer="Сатурн",
                    accepted_answers=["Saturn"],
                    comment="Кольца Сатурна можно увидеть даже в небольшой любительский телескоп.",
                ),
                QuestionItem(
                    id="r1_t2_q3",
                    base_price=300,
                    price=300,
                    type="auction",
                    question_text="Какой химический элемент обозначается символом Au в периодической таблице?",
                    answer="Золото",
                    accepted_answers=["Aurum", "Gold"],
                    comment="От латинского названия Aurum — «утренняя заря».",
                ),
                QuestionItem(
                    id="r1_t2_q4",
                    base_price=400,
                    price=400,
                    type="stake_self",
                    question_text="Как называется ближайшая к Солнцу звезда после самого Солнца?",
                    answer="Проксима Центавра",
                    accepted_answers=["Proxima Centauri", "Альфа Центавра"],
                    comment="Расстояние до Проксимы Центавра составляет около 4,24 световых лет.",
                ),
            ],
        ),
        ThemeItem(
            title="Игры и Технологии",
            description="Видеоигры, интернет и гаджеты",
            questions=[
                QuestionItem(
                    id="r1_t3_q1",
                    base_price=100,
                    price=100,
                    type="standard",
                    question_text="В какой кубической игре-песочнице игроки добывают ресурсы, строят дома и сражаются с криперами?",
                    answer="Minecraft",
                    accepted_answers=["Майнкрафт"],
                    comment="Самая продаваемая видеоигра в истории.",
                ),
                QuestionItem(
                    id="r1_t3_q2",
                    base_price=200,
                    price=200,
                    type="secret_public",
                    cat_topic="Языки программирования",
                    question_text="Какой язык программирования назван в честь британской комик-труппы «Монти Пайтон»?",
                    answer="Python",
                    accepted_answers=["Питон"],
                    comment="Гвидо ван Россум был большим поклонником шоу «Летающий цирк Монти Пайтона».",
                ),
                QuestionItem(
                    id="r1_t3_q3",
                    base_price=300,
                    price=300,
                    type="standard",
                    question_text="Как зовут главного героя серии игр The Legend of Zelda, которого часто путают с самой принцессой Зельдой?",
                    answer="Линк",
                    accepted_answers=["Link"],
                    comment="Линк — неизменный герой Хайрула в зелёной тунике.",
                ),
                QuestionItem(
                    id="r1_t3_q4",
                    base_price=400,
                    price=400,
                    type="standard",
                    question_text="Какая компания разработала игровой движок Unreal Engine и игру Fortnite?",
                    answer="Epic Games",
                    accepted_answers=["Эпик Геймс", "Epic"],
                    comment="Unreal Engine используется не только в играх, но и в кинопроизводстве.",
                ),
            ],
        ),
    ]

    round2_themes = [
        ThemeItem(
            title="Мировая История",
            description="События, личности и древние цивилизации",
            questions=[
                QuestionItem(
                    id="r2_t1_q1",
                    base_price=200,
                    price=200,
                    type="standard",
                    question_text="В каком городе находятся знаменитые пирамиды Хеопса, Хефрена и Микерина?",
                    answer="Гиза",
                    accepted_answers=["Каир", "Giza"],
                    comment="Некрополь Гизы расположен на окраине современного Каира.",
                ),
                QuestionItem(
                    id="r2_t1_q2",
                    base_price=400,
                    price=400,
                    type="no_risk",
                    question_text="Кто из мореплавателей возглавил первую в истории кругосветную экспедицию в 1519 году?",
                    answer="Фернан Магеллан",
                    accepted_answers=["Магеллан", "Magellan"],
                    comment="Сам Магеллан погиб на Филиппинах, но его корабль «Виктория» завершил плавание.",
                ),
                QuestionItem(
                    id="r2_t1_q3",
                    base_price=600,
                    price=600,
                    type="auction",
                    question_text="Какое изобретение XV века Иоганна Гутенберга произвело революцию в распространении знаний?",
                    answer="Печатный станок",
                    accepted_answers=["Книгопечатание", "Типографский станок"],
                    comment="Подвижные металлические литеры Гутенберга изменили историю Европы.",
                ),
                QuestionItem(
                    id="r2_t1_q4",
                    base_price=800,
                    price=800,
                    type="for_all",
                    question_text="В каком году Юрий Гагарин совершил первый полёт человека в космос?",
                    answer="1961",
                    accepted_answers=["1961 год", "12 апреля 1961"],
                    comment="Полёт продолжался 108 минут на корабле «Восток-1».",
                ),
            ],
        ),
        ThemeItem(
            title="Музыка и Хиты",
            description="Группы, инструменты и жанры",
            questions=[
                QuestionItem(
                    id="r2_t2_q1",
                    base_price=200,
                    price=200,
                    type="standard",
                    question_text="Сколько струн у классической шестиструнной гитары? (Назовите число)",
                    answer="6",
                    accepted_answers=["Шесть", "6 струн"],
                    comment="Стандартный строй: ми, си, соль, ре, ля, ми.",
                ),
                QuestionItem(
                    id="r2_t2_q2",
                    base_price=400,
                    price=400,
                    type="cat_in_bag",
                    cat_topic="Рок-легенды",
                    question_text="Какая британская рок-группа исполнила легендарную песню Bohemian Rhapsody?",
                    answer="Queen",
                    accepted_answers=["Квин"],
                    comment="Песня вышла в 1975 году на альбоме A Night at the Opera.",
                ),
                QuestionItem(
                    id="r2_t2_q3",
                    base_price=600,
                    price=600,
                    type="standard",
                    question_text="Какой композитор написал знаменитый балет «Щелкунчик» и «Лебединое озеро»?",
                    answer="Пётр Чайковский",
                    accepted_answers=["Чайковский", "Петр Ильич Чайковский"],
                    comment="Премьера «Щелкунчика» состоялась в Мариинском театре в 1892 году.",
                ),
                QuestionItem(
                    id="r2_t2_q4",
                    base_price=800,
                    price=800,
                    type="stake_self",
                    question_text="Как называется японское искусство пения под фонограмму с текстом на экране?",
                    answer="Караоке",
                    accepted_answers=["Karaoke"],
                    comment="Дословно с японского означает «пустой оркестр».",
                ),
            ],
        ),
    ]

    final_themes = [
        FinalThemeItem(
            id="ft_1",
            title="География и Чудеса",
            question_text="Какая река является самой полноводной в мире, протекая преимущественно по территории Бразилии?",
            answer="Амазонка",
            accepted_answers=["Amazon", "Река Амазонка"],
            comment="На Амазонку приходится около пятой части всего речного стока планеты.",
        ),
        FinalThemeItem(
            id="ft_2",
            title="Литература",
            question_text="Кто написал роман-эпопею «Война и мир»?",
            answer="Лев Толстой",
            accepted_answers=["Толстой", "Лев Николаевич Толстой", "Л.Н. Толстой"],
            comment="Работа над романом заняла у Толстого около шести лет.",
        ),
        FinalThemeItem(
            id="ft_3",
            title="Логика и Загадки",
            question_text="Что можно увидеть с закрытыми глазами?",
            answer="Сон",
            accepted_answers=["Сны", "Сновидение", "Сновидения"],
            comment="Классическая загадка для финального раунда.",
        ),
    ]

    return GamePack(
        pack_id=f"demo-{uuid.uuid4().hex[:8]}",
        title="Демо-пак: Классика Своей Игры",
        language="ru",
        rounds=[
            RoundData(round_number=1, multiplier=1, themes=round1_themes),
            RoundData(round_number=2, multiplier=2, themes=round2_themes),
        ],
        final_themes=final_themes,
    )


class GameRoom:
    """Server-authoritative multiplayer room for Svoya Igra."""

    def __init__(
        self,
        room_code: str,
        host_player_id: str,
        password: str = "",
        invite_token: str | None = None,
    ) -> None:
        self.room_code = room_code.upper()
        self.password = password
        self.invite_token = invite_token or secrets.token_urlsafe(12)
        self.host_player_id = host_player_id
        self.byok_key: SecretKey | None = None
        self.pack: GamePack | None = None
        self.settings = RoomSettings()
        self.generation = GenerationProgress()

        self.phase: GamePhase = "LOBBY"
        self.round_number: int = 1
        self.selecting_team_id: str | None = None

        self.teams: dict[str, TeamInternal] = {}
        self._init_default_teams()

        self.players: dict[str, PlayerInternal] = {}  # session_token -> PlayerInternal
        self.team_chats: dict[str, list[TeamChatMessage]] = {
            tid: [] for tid in self.teams
        }
        self.connections: dict[str, WebSocket] = {}  # player_id -> WebSocket

        self.active_question: ActiveQuestionInternal | None = None
        self.auction: AuctionInternal | None = None
        self.cat: CatInternal | None = None
        self.final_state: FinalInternal | None = None

        self.phase_ends_at: float | None = None
        self.paused: bool = False
        self._pause_remaining_sec: float | None = None
        self._last_word_count_sent: int = 0
        self._last_final_reveal_at: float = 0.0

        self.judge_model_id: str = settings.default_openrouter_model
        self.pack_owner_id: str = ""
        self.pack_owner_name: str = ""
        self.created_at: float = time.time()
        self.last_activity_at: float = time.time()

        self._ticker_task: asyncio.Task[None] | None = None
        self._generation_task: asyncio.Task[None] | None = None
        self._lock = asyncio.Lock()

    def _init_default_teams(self) -> None:
        """Create 2 starter teams so players can join in 1 click."""
        t1_id = "team-blue"
        t2_id = "team-gold"
        self.teams[t1_id] = TeamInternal(
            team_id=t1_id, name="Синие Знатоки", color="#3b82f6"
        )
        self.teams[t2_id] = TeamInternal(
            team_id=t2_id, name="Золотые Магистры", color="#f59e0b"
        )

    def ensure_ticker_running(self) -> None:
        """Start the background timer ticker if not already running."""
        if self._ticker_task is None or self._ticker_task.done():
            self._ticker_task = asyncio.create_task(self._ticker_loop())

    async def shutdown(self) -> None:
        """Cancel background tasks and wipe secrets."""
        if self._ticker_task and not self._ticker_task.done():
            self._ticker_task.cancel()
        if self._generation_task and not self._generation_task.done():
            self._generation_task.cancel()
        self.byok_key = None

    def get_player_by_id(self, player_id: str) -> PlayerInternal | None:
        for p in self.players.values():
            if p.player_id == player_id:
                return p
        return None

    def get_player_by_token(self, session_token: str) -> PlayerInternal | None:
        return self.players.get(session_token)

    def get_team_members(self, team_id: str) -> list[PlayerInternal]:
        return [p for p in self.players.values() if p.team_id == team_id]

    def _can_act_for_team(self, player: PlayerInternal, team_id: str, require_captain: bool = True) -> bool:
        """Check if player can perform team-level actions (captain, or solo/captain offline)."""
        if player.team_id != team_id:
            return False
        if not require_captain or player.is_captain:
            return True
        members = self.get_team_members(team_id)
        if len(members) <= 1:
            return True
        captains = [m for m in members if m.is_captain]
        if not captains or not any(c.connected for c in captains):
            return True
        return False

    def _can_select_cell(self, player: PlayerInternal | None, is_host: bool) -> bool:
        if self.phase != "BOARD_SELECT" or player is None:
            return False
        if self.settings.host_mode == "human" and is_host:
            return True
        if self.selecting_team_id is not None and player.team_id == self.selecting_team_id:
            return True
        # Fallback so the game never stalls if no connected players remain in selecting_team_id
        if not self.selecting_team_id or not any(
            m.connected for m in self.get_team_members(self.selecting_team_id)
        ):
            return is_host
        return False

    def _can_submit_answer(self, player: PlayerInternal | None) -> bool:
        aq = self.active_question
        if player is None or aq is None or not aq.answering_team_id:
            return False
        if self.phase not in ("TEAM_ANSWER_INPUT", "SOLO_ANSWER_INPUT"):
            return False
        return player.team_id == aq.answering_team_id

    def _active_teams(self) -> list[TeamInternal]:
        """Return teams that have at least one player, or all teams if none have players."""
        non_empty = [t for t in self.teams.values() if self.get_team_members(t.team_id)]
        return non_empty if non_empty else list(self.teams.values())

    def _rotate_selecting_team(self) -> None:
        """Advance selecting_team_id to the next active team in round-robin order."""
        teams = self._active_teams()
        if not teams:
            self.selecting_team_id = None
            return
        team_ids = [t.team_id for t in teams]
        if self.selecting_team_id in team_ids:
            idx = team_ids.index(self.selecting_team_id)
            self.selecting_team_id = team_ids[(idx + 1) % len(team_ids)]
        else:
            self.selecting_team_id = team_ids[0]

    def _get_effective_ai_key(self) -> SecretKey | None:
        """Return BYOK key if present, else server secret if available."""
        if self.byok_key:
            return self.byok_key
        server_key = settings.get_server_secret()
        return server_key if server_key else None

    def _current_round(self) -> RoundData | None:
        if not self.pack:
            return None
        for r in self.pack.rounds:
            if r.round_number == self.round_number:
                return r
        return None

    def _find_question(self, cell_id: str) -> tuple[int, int, ThemeItem, QuestionItem] | None:
        rnd = self._current_round()
        if not rnd:
            return None
        for t_idx, theme in enumerate(rnd.themes):
            for q_idx, q in enumerate(theme.questions):
                if q.id == cell_id:
                    return t_idx, q_idx, theme, q
        return None

    def _media_url_for(self, q: QuestionItem) -> str | None:
        if not q.media_token:
            return None
        if q.media_token.startswith(("http://", "https://", "/")):
            return q.media_token
        return f"/api/media/{q.media_token}"

    # ------------------------------------------------------------------
    # Snapshot & Broadcasting (Strict Anti-Spoiler Filtering)
    # ------------------------------------------------------------------

    def build_snapshot_for(self, viewer_player_id: str | None) -> PublicRoomSnapshot:
        """Build a filtered PublicRoomSnapshot for a specific viewer."""
        now = time.time()
        viewer = self.get_player_by_id(viewer_player_id) if viewer_player_id else None

        # Board
        board: list[BoardThemePublic] = []
        rnd = self._current_round()
        if rnd and self.phase not in ("LOBBY", "PACK_GENERATION", "MATCH_SUMMARY"):
            for theme in rnd.themes:
                cells = [
                    BoardCellPublic(cell_id=q.id, price=q.price, played=q.played)
                    for q in theme.questions
                ]
                board.append(BoardThemePublic(title=theme.title, cells=cells))

        # Active question (anti-spoiler)
        aq_pub: ActiveQuestionPublic | None = None
        if self.active_question is not None:
            aq = self.active_question
            is_reveal = self.phase == "QUESTION_REVEAL"
            visible_text = aq.question.question_text
            if is_reveal or self.phase in (
                "BUZZ_WINDOW",
                "TEAM_ANSWER_INPUT",
                "SOLO_ANSWER_INPUT",
                "FOR_ALL_INPUT",
                "JUDGEMENT",
            ):
                revealed_words = aq.total_words
            else:
                revealed_words = min(aq.revealed_words, aq.total_words)

            aq_pub = ActiveQuestionPublic(
                cell_id=aq.cell_id,
                theme_title=aq.theme_title,
                display_topic=aq.display_topic,
                price=aq.price,
                type=aq.question.type,
                media_kind=aq.question.media_kind,
                media_effect=aq.question.media_effect,
                media_url=self._media_url_for(aq.question),
                clip_duration_sec=aq.question.clip_duration_sec,
                unmute_media=is_reveal,
                visible_text=visible_text,
                reading_duration_sec=aq.reading_duration_sec,
                total_words=aq.total_words,
                revealed_words=revealed_words,
                answering_team_id=aq.answering_team_id,
                answering_player_id=aq.answering_player_id,
                submitted_answer=aq.submitted_answer,
                last_verdict=aq.last_verdict,
                verdict_reason=aq.verdict_reason,
                revealed_answer=aq.question.answer if is_reveal else None,
                revealed_comment=aq.question.comment if is_reveal else None,
                can_appeal=aq.can_appeal if is_reveal else False,
            )

        # Auction
        auc_pub: AuctionStatePublic | None = None
        if self.auction is not None and self.phase == "SPECIAL_AUCTION_BID":
            auc_pub = AuctionStatePublic(
                current_bid=self.auction.current_bid,
                highest_bidder_team_id=self.auction.highest_bidder_team_id,
                turn_team_id=self.auction.turn_team_id,
                passed_team_ids=list(self.auction.passed_team_ids),
                min_next_bid=self.auction.min_next_bid,
                is_all_in=self.auction.is_all_in,
            )

        # Cat
        cat_pub: CatStatePublic | None = None
        if self.cat is not None and self.phase in (
            "SPECIAL_CAT_ASSIGN",
            "SPECIAL_CAT_PRICE",
        ):
            cat_pub = CatStatePublic(
                giver_team_id=self.cat.giver_team_id,
                target_team_id=self.cat.target_team_id,
                secret_topic=self.cat.secret_topic,
                can_keep_self=self.cat.can_keep_self,
                price_options=list(self.cat.price_options),
            )

        # Final state
        final_pub: FinalStatePublic | None = None
        if self.final_state is not None and self.pack is not None:
            fs = self.final_state
            themes_pub = [
                {"id": t.id, "title": t.title, "eliminated": t.eliminated}
                for t in self.pack.final_themes
            ]
            show_q = self.phase in ("FINAL_ANSWER", "FINAL_REVEAL", "MATCH_SUMMARY")
            all_revealed = (
                self.phase == "FINAL_REVEAL" and fs.revealed_count >= len(fs.reveals)
            ) or self.phase == "MATCH_SUMMARY"
            final_pub = FinalStatePublic(
                themes=themes_pub,
                active_theme_title=fs.active_theme.title if fs.active_theme else None,
                question_text=(
                    fs.active_theme.question_text
                    if (fs.active_theme and show_q)
                    else None
                ),
                eliminating_team_id=fs.eliminating_team_id,
                reveals=fs.reveals[: fs.revealed_count]
                if self.phase in ("FINAL_REVEAL", "MATCH_SUMMARY")
                else [],
                revealed_count=fs.revealed_count,
                correct_answer=(
                    fs.active_theme.answer
                    if (fs.active_theme and all_revealed)
                    else None
                ),
                comment=(
                    fs.active_theme.comment
                    if (fs.active_theme and all_revealed)
                    else None
                ),
            )

        # Private team chat (ONLY for viewer's own team)
        team_chat: list[TeamChatMessage] = []
        if viewer and viewer.team_id and viewer.team_id in self.team_chats:
            team_chat = list(self.team_chats[viewer.team_id])

        # Host spoiler (ONLY if host_mode == "human" and viewer.role == "host")
        host_spoiler: HostSpoilerPayload | None = None
        if (
            self.settings.host_mode == "human"
            and viewer is not None
            and viewer.role == "host"
        ):
            if self.active_question is not None:
                q = self.active_question.question
                host_spoiler = HostSpoilerPayload(
                    answer=q.answer,
                    accepted_answers=list(q.accepted_answers),
                    rejected_answers=list(q.rejected_answers),
                    comment=q.comment,
                    full_question_text=q.question_text,
                    type=q.type,
                    cat_topic=q.cat_topic,
                    for_all_submissions={
                        tid: sub[0]
                        for tid, sub in self.active_question.for_all_submissions.items()
                    },
                )
            elif self.final_state is not None and self.final_state.active_theme:
                ft = self.final_state.active_theme
                host_spoiler = HostSpoilerPayload(
                    answer=ft.answer,
                    accepted_answers=list(ft.accepted_answers),
                    rejected_answers=[],
                    comment=ft.comment,
                    full_question_text=ft.question_text,
                    type="standard",
                    final_wagers={
                        tid: t.final_wager
                        for tid, t in self.teams.items()
                        if t.final_wager is not None
                    },
                    final_answers={
                        tid: t.final_answer
                        for tid, t in self.teams.items()
                        if t.final_answer is not None
                    },
                )

        qr_url = (
            f"{settings.app_public_url.rstrip('/')}/?room={self.room_code}&inv={self.invite_token}"
        )

        return PublicRoomSnapshot(
            room_code=self.room_code,
            host_player_id=self.host_player_id,
            phase=self.phase,
            round_number=self.round_number,
            selecting_team_id=self.selecting_team_id,
            settings=self.settings,
            generation=self.generation,
            pack_title=self.pack.title if self.pack else None,
            teams=[t.to_public() for t in self.teams.values()],
            players=[p.to_public() for p in self.players.values()],
            board=board,
            active_question=aq_pub,
            auction=auc_pub,
            cat=cat_pub,
            final_state=final_pub,
            phase_ends_at=self.phase_ends_at,
            server_now=now,
            paused=self.paused,
            you_player_id=viewer_player_id,
            your_team_chat=team_chat,
            host_spoiler=host_spoiler,
            server_has_ai_key=bool(settings.openrouter_api_key),
            room_has_byok_key=bool(self.byok_key),
            has_password=bool(self.password),
            qr_join_url=qr_url,
            can_select_cell=self._can_select_cell(
                viewer, bool(viewer and viewer.player_id == self.host_player_id)
            ),
            can_submit_answer=self._can_submit_answer(viewer),
        )

    async def _send_to_player(self, player_id: str, payload: dict[str, Any]) -> None:
        ws = self.connections.get(player_id)
        if not ws:
            return
        try:
            await ws.send_json(payload)
        except Exception:
            self.connections.pop(player_id, None)
            p = self.get_player_by_id(player_id)
            if p:
                p.connected = False

    async def broadcast_snapshot(self, only_team_id: str | None = None) -> None:
        """Broadcast personalized snapshots to connected players."""
        targets = list(self.connections.keys())
        for pid in targets:
            if only_team_id is not None:
                p = self.get_player_by_id(pid)
                if not p or p.team_id != only_team_id:
                    continue
            snap = self.build_snapshot_for(pid)
            await self._send_to_player(
                pid, {"type": "snapshot", "data": snap.model_dump(mode="json")}
            )

    async def broadcast_toast(
        self,
        message: str,
        level: Literal["info", "success", "warning", "error"] = "info",
        only_player_id: str | None = None,
    ) -> None:
        payload = {"type": "toast", "level": level, "message": message}
        if only_player_id:
            await self._send_to_player(only_player_id, payload)
        else:
            for pid in list(self.connections.keys()):
                await self._send_to_player(pid, payload)

    async def broadcast_sfx(self, sound: str) -> None:
        payload = {"type": "sfx", "sound": sound}
        for pid in list(self.connections.keys()):
            await self._send_to_player(pid, payload)

    # ------------------------------------------------------------------
    # Pack Loading & AI Generation
    # ------------------------------------------------------------------

    def load_pack(self, pack: GamePack) -> None:
        """Load a GamePack into the room and reset board state."""
        self.pack = pack
        self.generation = GenerationProgress(
            status="ready",
            percent=100,
            message="Пак готов к игре!",
            completed_topics=sum(len(r.themes) for r in pack.rounds),
            total_topics=sum(len(r.themes) for r in pack.rounds),
            theme_titles=[t.title for r in pack.rounds for t in r.themes],
        )
        if self.phase == "PACK_GENERATION":
            self.phase = "LOBBY"

    async def ensure_pack_media_resolved(self, pack: GamePack) -> None:
        """Re-resolve media into MEDIA_CACHE for questions whose tokens are missing or evicted."""
        from backend.media.resolver import MEDIA_CACHE, resolve_question_media

        to_resolve: list[QuestionItem] = []
        for rnd in pack.rounds:
            for theme in rnd.themes:
                for q in theme.questions:
                    if q.media_kind != "none" and (
                        not q.media_token or MEDIA_CACHE.get(q.media_token) is None
                    ):
                        to_resolve.append(q)
        if not to_resolve:
            return

        sem = asyncio.Semaphore(6)

        async def _resolve_one(q: QuestionItem) -> None:
            async with sem:
                await resolve_question_media(q)

        await asyncio.gather(*(_resolve_one(q) for q in to_resolve), return_exceptions=True)

    def start_generation(
        self,
        req: PackGenerateRequest,
        override_key: SecretKey | None = None,
        owner_id: str = "",
        owner_name: str = "",
    ) -> None:
        """Start background AI pack generation."""
        if self._generation_task and not self._generation_task.done():
            self._generation_task.cancel()
        if req.judge_model_id:
            self.judge_model_id = req.judge_model_id
        elif req.model_id:
            self.judge_model_id = req.model_id
        self.pack_owner_id = owner_id
        self.pack_owner_name = owner_name
        self.phase = "PACK_GENERATION"
        self.generation = GenerationProgress(
            status="planning",
            percent=5,
            message="Планирование тем и структуры пака...",
        )
        self._generation_task = asyncio.create_task(
            self._run_generation(req, override_key)
        )

    async def _run_generation(
        self, req: PackGenerateRequest, override_key: SecretKey | None
    ) -> None:
        try:
            from backend.ai.pack_generator import generate_sigame_pack
            from backend.media.resolver import resolve_question_media

            api_key = override_key or self._get_effective_ai_key()
            if not api_key:
                raise RuntimeError(
                    "Не задан OpenRouter API ключ. Укажите BYOK ключ или используйте серверный."
                )

            async def on_progress(prog: GenerationProgress) -> None:
                self.generation = prog
                await self.broadcast_snapshot()

            pack = await generate_sigame_pack(
                req=req,
                api_key=api_key,
                on_progress=on_progress,
            )

            if req.include_multimedia:
                self.generation = GenerationProgress(
                    status="resolving_media",
                    percent=85,
                    message="Подбор картинок, аудио и видео для вопросов...",
                    completed_topics=self.generation.completed_topics,
                    total_topics=self.generation.total_topics,
                    theme_titles=self.generation.theme_titles,
                )
                await self.broadcast_snapshot()

                media_tasks = []
                for rnd in pack.rounds:
                    for theme in rnd.themes:
                        for q in theme.questions:
                            if q.media_kind != "none":
                                media_tasks.append(resolve_question_media(q))
                if media_tasks:
                    await asyncio.gather(*media_tasks, return_exceptions=True)

            self.load_pack(pack)
            try:
                from backend.packs_store import save_pack_to_history

                save_pack_to_history(
                    pack,
                    model_id=req.model_id,
                    owner_id=self.pack_owner_id,
                    owner_name=self.pack_owner_name,
                )
            except Exception:
                logger.exception("Failed to save generated pack %s to history", pack.pack_id)
            await self.broadcast_snapshot()
            await self.broadcast_toast("ИИ-пак успешно сгенерирован!", "success")
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.exception("Pack generation failed in room %s", self.room_code)
            self.generation = GenerationProgress(
                status="failed",
                percent=0,
                message="Ошибка генерации пака",
                error=str(exc),
            )
            self.phase = "LOBBY"
            await self.broadcast_snapshot()
            await self.broadcast_toast(f"Ошибка генерации: {exc}", "error")

    # ------------------------------------------------------------------
    # Player Connection Lifecycle
    # ------------------------------------------------------------------

    def _auto_assign_team(self, player: PlayerInternal) -> None:
        """Assign a player without a team to the existing team with the fewest members."""
        if player.role != "player" or player.team_id is not None or not self.teams:
            return
        target_team = min(
            self.teams.values(),
            key=lambda t: len(self.get_team_members(t.team_id)),
        )
        player.team_id = target_team.team_id
        self._ensure_team_captain(target_team.team_id)

    def add_or_reconnect_player(
        self,
        player_name: str,
        as_spectator: bool = False,
        as_human_host: bool = False,
        existing_session_token: str = "",
    ) -> PlayerInternal:
        """Create a new player or reconnect an existing session."""
        self.last_activity_at = time.time()
        if existing_session_token and existing_session_token in self.players:
            p = self.players[existing_session_token]
            if player_name.strip():
                p.name = player_name.strip()[:32]
            self._auto_assign_team(p)
            return p

        pid = f"p_{uuid.uuid4().hex[:8]}"
        token = secrets.token_urlsafe(24)
        role: Literal["host", "player", "spectator"] = "player"
        if as_human_host:
            role = "host"
            self.settings.host_mode = "human"
        elif as_spectator:
            role = "spectator"

        player = PlayerInternal(
            player_id=pid,
            session_token=token,
            name=player_name.strip()[:32] or "Игрок",
            role=role,
            connected=False,
        )
        self.players[token] = player
        self._auto_assign_team(player)
        return player

    async def connect_ws(self, player: PlayerInternal, ws: WebSocket) -> None:
        """Attach an active WebSocket to a player and send initial snapshot."""
        self.ensure_ticker_running()
        self.last_activity_at = time.time()
        self.connections[player.player_id] = ws
        player.connected = True
        await self.broadcast_snapshot()

    async def disconnect_ws(self, player: PlayerInternal) -> None:
        """Mark player as disconnected without removing them from their team."""
        self.connections.pop(player.player_id, None)
        player.connected = False
        await self.broadcast_snapshot()

    # ------------------------------------------------------------------
    # Background Ticker & Phase Transitions
    # ------------------------------------------------------------------

    async def _ticker_loop(self) -> None:
        """Background 120ms loop driving word reveal, timers, and final reveals."""
        try:
            while True:
                await asyncio.sleep(0.12)
                async with self._lock:
                    if self.paused:
                        continue
                    now = time.time()

                    # Step-by-step reveal in FINAL_REVEAL (every 4.5 sec)
                    if (
                        self.phase == "FINAL_REVEAL"
                        and self.final_state is not None
                    ):
                        fs = self.final_state
                        if (
                            fs.revealed_count < len(fs.reveals)
                            and now - self._last_final_reveal_at >= 4.5
                        ):
                            fs.revealed_count += 1
                            self._last_final_reveal_at = now
                            item = fs.reveals[fs.revealed_count - 1]
                            if item.team_id in self.teams:
                                self.teams[item.team_id].score = item.new_score
                            await self.broadcast_sfx("final_reveal")
                            await self.broadcast_snapshot()
                        elif (
                            fs.revealed_count >= len(fs.reveals)
                            and self.phase_ends_at is None
                        ):
                            self.phase_ends_at = now + 5.0
                            await self.broadcast_snapshot()

                    # Phase timeout handling
                    if self.phase_ends_at is not None and now >= self.phase_ends_at:
                        await self._on_phase_timeout()
        except asyncio.CancelledError:
            return
        except Exception:
            logger.exception("Ticker error in room %s", self.room_code)

    async def _on_phase_timeout(self) -> None:
        """Handle automatic phase transitions when phase_ends_at expires."""
        self.phase_ends_at = None

        if self.phase == "ROUND_INTRO":
            self.phase = "BOARD_SELECT"
            await self.broadcast_snapshot()
            return

        if self.phase == "SPECIAL_CAT_ASSIGN":
            # Auto-pick first valid target
            if self.cat:
                candidates = [
                    t.team_id
                    for t in self._active_teams()
                    if self.cat.can_keep_self or t.team_id != self.cat.giver_team_id
                ]
                target = candidates[0] if candidates else self.cat.giver_team_id
                await self._set_cat_target(target)
            return

        if self.phase == "SPECIAL_CAT_PRICE":
            if self.cat and self.cat.price_options:
                await self._set_cat_price(self.cat.price_options[0])
            return

        if self.phase == "SPECIAL_AUCTION_BID":
            if self.auction:
                winner = self.auction.highest_bidder_team_id or self.selecting_team_id
                await self._finish_auction(winner, self.auction.current_bid)
            return

        if self.phase == "QUESTION_READING":
            await self._finish_reading_phase()
            return

        if self.phase == "BUZZ_WINDOW":
            # Nobody buzzed in time
            if self.active_question:
                self.active_question.verdict_reason = "Время вышло — никто не нажал кнопку."
            await self._enter_question_reveal()
            return

        if self.phase in ("TEAM_ANSWER_INPUT", "SOLO_ANSWER_INPUT"):
            # Timed out answering -> incorrect
            await self._apply_verdict(False, "Время на ответ вышло.")
            return

        if self.phase == "FOR_ALL_INPUT":
            await self._resolve_for_all()
            return

        if self.phase == "QUESTION_REVEAL":
            await self._advance_after_question()
            return

        if self.phase == "FINAL_ELIMINATION":
            if self.final_state and self.pack:
                remaining = [t for t in self.pack.final_themes if not t.eliminated]
                if remaining:
                    await self._eliminate_final_theme(remaining[0].id)
            return

        if self.phase == "FINAL_WAGER":
            if self.final_state:
                for tid in self.final_state.participating_team_ids:
                    t = self.teams.get(tid)
                    if t and not t.final_wager_submitted:
                        t.final_wager = 1
                        t.final_wager_submitted = True
                await self._start_final_answer()
            return

        if self.phase == "FINAL_ANSWER":
            if self.final_state:
                for tid in self.final_state.participating_team_ids:
                    t = self.teams.get(tid)
                    if t and not t.final_answer_submitted:
                        t.final_answer = ""
                        t.final_answer_submitted = True
                await self._resolve_final_answers()
            return

        if self.phase == "FINAL_REVEAL":
            self.phase = "MATCH_SUMMARY"
            self.phase_ends_at = None
            await self.broadcast_sfx("victory")
            await self.broadcast_snapshot()
            return

        if self.phase == "MATCH_SUMMARY":
            await self._return_to_lobby()
            return

    async def _return_to_lobby(self) -> None:
        """Reset match state back to LOBBY while preserving teams, players, and settings."""
        self.phase = "LOBBY"
        self.round_number = 1
        self.selecting_team_id = None
        self.active_question = None
        self.auction = None
        self.cat = None
        self.final_state = None
        self.phase_ends_at = None
        self.paused = False
        self._pause_remaining_sec = None

        for team in self.teams.values():
            team.score = 0
            team.ready = False
            team.blocked_for_question = False
            team.cooldown_until = 0.0
            team.suggested_cells = []
            team.has_submitted_all = False
            team.final_wager = None
            team.final_answer = None
            team.final_wager_submitted = False
            team.final_answer_submitted = False

        for player in self.players.values():
            player.falsestart_locked = False
            player.fast_buzzes = 0
            player.correct_answers = 0

        if self.pack:
            for rnd in self.pack.rounds:
                for theme in rnd.themes:
                    for q in theme.questions:
                        q.played = False
            for ft in self.pack.final_themes:
                ft.eliminated = False

        await self.broadcast_snapshot()
        await self.broadcast_toast(
            "Возврат в лобби — можно менять настройки и пак!", "info"
        )

    # ------------------------------------------------------------------
    # Client Action Dispatcher
    # ------------------------------------------------------------------

    async def handle_action(self, player_id: str, action: dict[str, Any]) -> None:
        """Process a ClientWsAction from a connected player."""
        self.last_activity_at = time.time()
        action_type = action.get("type")

        if action_type == "ping":
            await self._send_to_player(
                player_id, {"type": "pong", "server_now": time.time()}
            )
            return

        async with self._lock:
            player = self.get_player_by_id(player_id)
            if not player:
                return

            is_host = player.player_id == self.host_player_id

            if action_type == "update_settings":
                if not is_host:
                    return
                raw = dict(action.get("settings") or {})
                if "reading_wpm" in raw:
                    raw["reading_wpm"] = max(50, min(600, int(raw["reading_wpm"])))
                if "buzz_window_sec" in raw:
                    raw["buzz_window_sec"] = max(3, min(30, int(raw["buzz_window_sec"])))
                if "answer_time_sec" in raw:
                    raw["answer_time_sec"] = max(5, min(90, int(raw["answer_time_sec"])))
                if "reveal_time_sec" in raw:
                    raw["reveal_time_sec"] = max(3, min(25, int(raw["reveal_time_sec"])))
                updated = self.settings.model_copy(update=raw)
                old_mode = self.settings.host_mode
                self.settings = updated
                if old_mode != updated.host_mode:
                    if updated.host_mode == "human":
                        player.role = "host"
                        player.team_id = None
                        player.is_captain = False
                    else:
                        player.role = "player"
                await self.broadcast_snapshot()
                return

            if action_type == "create_team":
                if len(self.teams) >= 6:
                    await self.broadcast_toast("Максимум 6 команд в комнате.", "warning", player_id)
                    return
                name = str(action.get("name", "")).strip()[:24]
                if not name:
                    return
                color = str(action.get("color") or TEAM_PALETTE[len(self.teams) % len(TEAM_PALETTE)])
                tid = f"team-{uuid.uuid4().hex[:6]}"
                self.teams[tid] = TeamInternal(team_id=tid, name=name, color=color)
                self.team_chats[tid] = []
                await self.broadcast_snapshot()
                return

            if action_type == "delete_team":
                if self.phase != "LOBBY":
                    await self.broadcast_toast("Удалять команды можно только в лобби.", "warning", player_id)
                    return
                if not is_host:
                    await self.broadcast_toast("Только хост комнаты может удалять команды.", "warning", player_id)
                    return
                if len(self.teams) <= 1:
                    await self.broadcast_toast("В комнате должна остаться хотя бы одна команда.", "warning", player_id)
                    return
                tid = str(action.get("team_id", ""))
                if tid not in self.teams:
                    return
                self.teams.pop(tid, None)
                self.team_chats.pop(tid, None)
                for p in self.players.values():
                    if p.team_id == tid:
                        p.team_id = None
                        p.is_captain = False
                if self.selecting_team_id == tid:
                    self.selecting_team_id = next(iter(self.teams), None)
                await self.broadcast_snapshot()
                return

            if action_type == "join_team":
                tid = str(action.get("team_id", ""))
                if tid not in self.teams:
                    return
                if player.role == "host" and self.settings.host_mode == "human":
                    await self.broadcast_toast("Живой ведущий не может вступать в команду.", "warning", player_id)
                    return
                old_tid = player.team_id
                player.role = "player"
                player.team_id = tid
                player.is_captain = False
                if old_tid and old_tid != tid:
                    self._ensure_team_captain(old_tid)
                self._ensure_team_captain(tid)
                await self.broadcast_snapshot()
                return

            if action_type == "leave_team":
                old_tid = player.team_id
                player.team_id = None
                player.is_captain = False
                if old_tid:
                    self._ensure_team_captain(old_tid)
                await self.broadcast_snapshot()
                return

            if action_type == "set_captain":
                target_pid = str(action.get("player_id", ""))
                target = self.get_player_by_id(target_pid)
                if not target or not target.team_id:
                    return
                if not (is_host or (player.team_id == target.team_id and player.is_captain)):
                    return
                for m in self.get_team_members(target.team_id):
                    m.is_captain = m.player_id == target_pid
                await self.broadcast_snapshot()
                return

            if action_type == "set_ready":
                if player.team_id and player.team_id in self.teams:
                    self.teams[player.team_id].ready = bool(action.get("ready", False))
                    await self.broadcast_snapshot()
                return

            if action_type == "team_chat":
                if not player.team_id or player.team_id not in self.team_chats:
                    return
                text = str(action.get("text", "")).strip()[:400]
                if not text:
                    return
                msg = TeamChatMessage(
                    id=uuid.uuid4().hex[:8],
                    sender_id=player.player_id,
                    sender_name=player.name,
                    text=text,
                    is_suggestion=bool(action.get("is_suggestion", False)),
                    timestamp=time.time(),
                )
                chat = self.team_chats[player.team_id]
                chat.append(msg)
                if len(chat) > 100:
                    del chat[: len(chat) - 100]
                await self.broadcast_snapshot(only_team_id=player.team_id)
                return

            if action_type == "start_game":
                if not is_host or self.phase != "LOBBY":
                    return
                if not self.pack:
                    await self.broadcast_toast("Сначала загрузите или сгенерируйте пак!", "warning", player_id)
                    return
                if not self.teams or all(not self.get_team_members(t.team_id) for t in self.teams.values()):
                    await self.broadcast_toast("Для старта нужна хотя бы одна команда с игроками!", "warning", player_id)
                    return
                empty_teams = [t for t in self.teams.values() if not self.get_team_members(t.team_id)]
                if empty_teams:
                    empty_names = ", ".join(f"«{t.name}»" for t in empty_teams)
                    await self.broadcast_toast(
                        f"Нельзя начать игру с пустой командой ({empty_names}). Удалите пустые команды или дождитесь игроков!",
                        "warning",
                        player_id,
                    )
                    return
                await self._start_game()
                return

            if action_type == "suggest_cell":
                if self.phase != "BOARD_SELECT" or not player.team_id:
                    return
                if player.team_id != self.selecting_team_id:
                    return
                cell_id = str(action.get("cell_id", ""))
                team = self.teams[player.team_id]
                if cell_id in team.suggested_cells:
                    team.suggested_cells.remove(cell_id)
                else:
                    team.suggested_cells.append(cell_id)
                await self.broadcast_snapshot()
                return

            if action_type == "select_cell":
                if self.phase != "BOARD_SELECT":
                    return
                cell_id = str(action.get("cell_id", ""))
                if not self._can_select_cell(player, is_host):
                    return
                await self._select_cell(cell_id)
                return

            if action_type == "cat_assign_target":
                if self.phase != "SPECIAL_CAT_ASSIGN" or not self.cat:
                    return
                if not (is_host or self._can_act_for_team(player, self.cat.giver_team_id, require_captain=True)):
                    return
                target_tid = str(action.get("target_team_id", ""))
                if target_tid not in self.teams:
                    return
                if not self.cat.can_keep_self and target_tid == self.cat.giver_team_id:
                    await self.broadcast_toast("Кота в мешке нельзя оставить себе!", "warning", player_id)
                    return
                await self._set_cat_target(target_tid)
                return

            if action_type == "cat_choose_price":
                if self.phase != "SPECIAL_CAT_PRICE" or not self.cat or not self.cat.target_team_id:
                    return
                if not (is_host or self._can_act_for_team(player, self.cat.target_team_id, require_captain=True)):
                    return
                price = int(action.get("price", 0))
                if price not in self.cat.price_options:
                    return
                await self._set_cat_price(price)
                return

            if action_type == "auction_bid":
                if self.phase != "SPECIAL_AUCTION_BID" or not self.auction:
                    return
                if not self.auction.turn_team_id:
                    return
                if not self._can_act_for_team(player, self.auction.turn_team_id, require_captain=True):
                    return
                amount = int(action.get("amount", 0))
                is_all_in = bool(action.get("is_all_in", False))
                await self._handle_auction_bid(self.auction.turn_team_id, amount, is_all_in)
                return

            if action_type == "auction_pass":
                if self.phase != "SPECIAL_AUCTION_BID" or not self.auction:
                    return
                if not self.auction.turn_team_id:
                    return
                if not self._can_act_for_team(player, self.auction.turn_team_id, require_captain=True):
                    return
                await self._handle_auction_pass(self.auction.turn_team_id)
                return

            if action_type == "buzz":
                await self._handle_buzz(player)
                return

            if action_type == "submit_answer":
                if not self._can_submit_answer(player):
                    return
                aq = self.active_question
                assert aq is not None
                answer_text = str(action.get("answer", "")).strip()
                aq.submitted_answer = answer_text
                aq.answering_player_id = aq.answering_player_id or player.player_id
                await self._enter_judgement()
                return

            if action_type == "submit_for_all":
                if self.phase != "FOR_ALL_INPUT" or not self.active_question:
                    return
                if not player.team_id or player.team_id not in self.teams:
                    return
                answer_text = str(action.get("answer", "")).strip()
                self.active_question.for_all_submissions[player.team_id] = (
                    answer_text,
                    player.player_id,
                )
                self.teams[player.team_id].has_submitted_all = True
                await self.broadcast_snapshot()
                active_ids = {t.team_id for t in self._active_teams()}
                if active_ids.issubset(self.active_question.for_all_submissions.keys()):
                    await self._resolve_for_all()
                return

            if action_type == "judge_answer":
                if not is_host or self.phase != "JUDGEMENT":
                    return
                is_correct = bool(action.get("is_correct", False))
                reason = str(action.get("reason", "")).strip() or (
                    "Верный ответ (решение ведущего)."
                    if is_correct
                    else "Неверный ответ (решение ведущего)."
                )
                if self.active_question and self.active_question.question.type == "for_all":
                    await self._enter_question_reveal()
                else:
                    await self._apply_verdict(is_correct, reason)
                return

            if action_type == "appeal_verdict":
                await self._handle_appeal(player)
                return

            if action_type == "final_eliminate_theme":
                if self.phase != "FINAL_ELIMINATION" or not self.final_state:
                    return
                elim_tid = self.final_state.eliminating_team_id
                if not (is_host or (elim_tid and self._can_act_for_team(player, elim_tid, require_captain=True))):
                    return
                theme_id = str(action.get("theme_id", ""))
                await self._eliminate_final_theme(theme_id)
                return

            if action_type == "final_submit_wager":
                if self.phase != "FINAL_WAGER" or not self.final_state:
                    return
                if not player.team_id or player.team_id not in self.final_state.participating_team_ids:
                    return
                team = self.teams[player.team_id]
                max_wager = max(1, team.score)
                wager = max(1, min(max_wager, int(action.get("wager", 1))))
                team.final_wager = wager
                team.final_wager_submitted = True
                await self.broadcast_snapshot()
                if all(
                    self.teams[tid].final_wager_submitted
                    for tid in self.final_state.participating_team_ids
                ):
                    await self._start_final_answer()
                return

            if action_type == "final_submit_answer":
                if self.phase != "FINAL_ANSWER" or not self.final_state:
                    return
                if not player.team_id or player.team_id not in self.final_state.participating_team_ids:
                    return
                team = self.teams[player.team_id]
                team.final_answer = str(action.get("answer", "")).strip()
                team.final_answer_submitted = True
                await self.broadcast_snapshot()
                if all(
                    self.teams[tid].final_answer_submitted
                    for tid in self.final_state.participating_team_ids
                ):
                    await self._resolve_final_answers()
                return

            # Host tools
            if action_type == "toggle_pause" and is_host:
                now = time.time()
                if not self.paused:
                    self.paused = True
                    self._pause_remaining_sec = (
                        max(0.0, self.phase_ends_at - now)
                        if self.phase_ends_at is not None
                        else None
                    )
                    self.phase_ends_at = None
                else:
                    self.paused = False
                    if self._pause_remaining_sec is not None:
                        self.phase_ends_at = now + self._pause_remaining_sec
                    self._pause_remaining_sec = None
                await self.broadcast_snapshot()
                return

            if action_type == "next_phase" and is_host:
                await self._on_phase_timeout()
                return

            if action_type == "return_to_lobby" and is_host:
                await self._return_to_lobby()
                return

            if action_type == "host_skip_question" and is_host:
                if self.active_question:
                    self.active_question.verdict_reason = "Вопрос пропущен ведущим."
                    await self._enter_question_reveal()
                return

            if action_type == "host_override_score" and is_host:
                tid = str(action.get("team_id", ""))
                if tid in self.teams:
                    self.teams[tid].score = int(action.get("score", 0))
                    await self.broadcast_snapshot()
                return

            if action_type == "host_move_player" and is_host:
                target_pid = str(action.get("player_id", ""))
                new_tid = action.get("team_id")
                target = self.get_player_by_id(target_pid)
                if not target:
                    return
                old_tid = target.team_id
                target.team_id = new_tid if (new_tid and new_tid in self.teams) else None
                target.is_captain = False
                if target.team_id:
                    target.role = "player"
                    self._ensure_team_captain(target.team_id)
                if old_tid:
                    self._ensure_team_captain(old_tid)
                await self.broadcast_snapshot()
                return

            if action_type == "host_transfer" and is_host:
                new_hid = str(action.get("new_host_id", ""))
                if self.get_player_by_id(new_hid):
                    self.host_player_id = new_hid
                    await self.broadcast_toast("Права ведущего переданы.", "info")
                    await self.broadcast_snapshot()
                return

    def _ensure_team_captain(self, team_id: str) -> None:
        members = self.get_team_members(team_id)
        if not members:
            return
        if not any(m.is_captain for m in members):
            members[0].is_captain = True

    # ------------------------------------------------------------------
    # Game Flow Helpers
    # ------------------------------------------------------------------

    async def _start_game(self) -> None:
        assert self.pack is not None
        for t in self.teams.values():
            t.score = 0
            t.ready = False
            t.blocked_for_question = False
            t.cooldown_until = 0.0
            t.suggested_cells = []
            t.has_submitted_all = False
            t.final_wager = None
            t.final_answer = None
            t.final_wager_submitted = False
            t.final_answer_submitted = False
        for p in self.players.values():
            p.falsestart_locked = False
            p.fast_buzzes = 0
            p.correct_answers = 0
            if p.role == "player" and p.team_id is None:
                self._auto_assign_team(p)
        for rnd in self.pack.rounds:
            for theme in rnd.themes:
                for q in theme.questions:
                    q.played = False
        for ft in self.pack.final_themes:
            ft.eliminated = False

        self.round_number = self.pack.rounds[0].round_number if self.pack.rounds else 1
        active = self._active_teams()
        self.selecting_team_id = active[0].team_id if active else None
        self.active_question = None
        self.auction = None
        self.cat = None
        self.final_state = None
        self.phase = "ROUND_INTRO"
        self.phase_ends_at = time.time() + 3.5
        await self.broadcast_sfx("round_start")
        await self.broadcast_snapshot()

    async def _select_cell(self, cell_id: str) -> None:
        found = self._find_question(cell_id)
        if not found:
            return
        t_idx, q_idx, theme, q = found
        if q.played:
            return
        q.played = True

        for t in self.teams.values():
            t.suggested_cells = []
            t.blocked_for_question = False
            t.cooldown_until = 0.0
            t.has_submitted_all = False
        for p in self.players.values():
            p.falsestart_locked = False

        words = q.question_text.split()
        wps = max(0.8, self.settings.reading_wpm / 60.0)
        word_duration = max(3.8, (len(words) / wps) + 1.6)
        if q.media_kind in ("audio_clip", "muted_video"):
            reading_dur = max(word_duration, float(q.clip_duration_sec))
        else:
            reading_dur = word_duration

        self.active_question = ActiveQuestionInternal(
            cell_id=cell_id,
            theme_idx=t_idx,
            question_idx=q_idx,
            question=q,
            theme_title=theme.title,
            display_topic=theme.title,
            price=q.price,
            words=words,
            total_words=len(words),
            revealed_words=0,
            reading_duration_sec=reading_dur,
        )
        self.auction = None
        self.cat = None
        self._last_word_count_sent = 0

        rnd = self._current_round()
        mult = rnd.multiplier if rnd else 1

        if q.type == "secret_bonus":
            if self.selecting_team_id and self.selecting_team_id in self.teams:
                self.teams[self.selecting_team_id].score += q.price
            self.active_question.answering_team_id = self.selecting_team_id
            self.active_question.last_verdict = "correct"
            self.active_question.verdict_reason = (
                f"Секрет-подарок! +{q.price} очков без вопроса!"
            )
            await self.broadcast_sfx("secret_bonus")
            await self.broadcast_toast(f"Секрет-подарок: +{q.price} очков!", "success")
            await self._enter_question_reveal()
            return

        if q.type in ("cat_in_bag", "secret_public"):
            is_public = q.type == "secret_public"
            giver = self.selecting_team_id or self._active_teams()[0].team_id
            self.cat = CatInternal(
                giver_team_id=giver,
                secret_topic=(q.cat_topic or theme.title) if is_public else None,
                can_keep_self=is_public,
                price_options=[100 * mult, 500 * mult],
            )
            self.phase = "SPECIAL_CAT_ASSIGN"
            self.phase_ends_at = time.time() + 20.0
            await self.broadcast_sfx("cat_in_bag")
            await self.broadcast_snapshot()
            return

        if q.type == "auction":
            opener = self.selecting_team_id or self._active_teams()[0].team_id
            opponents_can_outbid = [
                t for t in self._active_teams()
                if t.team_id != opener and max(t.score, 500 * mult) > q.price
            ]
            if not opponents_can_outbid:
                # Opponents have <= nominal score -> opener plays for nominal
                self.active_question.answering_team_id = opener
                await self.broadcast_sfx("auction")
                await self._start_reading_phase()
                return

            eligible = [
                t.team_id
                for t in self._active_teams()
                if max(t.score, 500 * mult) >= q.price or t.team_id == opener
            ]
            next_turn = next((tid for tid in eligible if tid != opener), opener)
            self.auction = AuctionInternal(
                current_bid=q.price,
                highest_bidder_team_id=opener,
                turn_team_id=next_turn,
                passed_team_ids=[],
                min_next_bid=q.price + 100,
                eligible_team_ids=eligible,
            )
            self.phase = "SPECIAL_AUCTION_BID"
            self.phase_ends_at = time.time() + 20.0
            await self.broadcast_sfx("auction")
            await self.broadcast_snapshot()
            return

        if q.type == "stake_self":
            self.active_question.answering_team_id = self.selecting_team_id
            await self.broadcast_sfx("cell_open")
            await self._start_reading_phase()
            return

        if q.type == "for_all":
            await self.broadcast_sfx("for_all")
            await self._start_reading_phase()
            return

        if q.type == "no_risk":
            await self.broadcast_sfx("no_risk")
            await self._start_reading_phase()
            return

        # standard
        await self.broadcast_sfx("cell_open")
        await self._start_reading_phase()

    async def _set_cat_target(self, target_team_id: str) -> None:
        if not self.cat or not self.active_question:
            return
        self.cat.target_team_id = target_team_id
        self.selecting_team_id = target_team_id
        self.active_question.answering_team_id = target_team_id
        if self.active_question.question.cat_topic:
            self.active_question.display_topic = self.active_question.question.cat_topic
        self.phase = "SPECIAL_CAT_PRICE"
        self.phase_ends_at = time.time() + 15.0
        await self.broadcast_snapshot()

    async def _set_cat_price(self, price: int) -> None:
        if not self.cat or not self.active_question:
            return
        self.active_question.price = price
        self.cat = None
        await self._start_reading_phase()

    async def _handle_auction_bid(
        self, team_id: str, amount: int, is_all_in: bool
    ) -> None:
        if not self.auction:
            return
        team = self.teams[team_id]
        rnd = self._current_round()
        mult = rnd.multiplier if rnd else 1
        max_bid = max(team.score, 500 * mult)
        bid = max_bid if is_all_in else amount
        if bid < self.auction.min_next_bid and not is_all_in:
            return
        if bid > max_bid:
            bid = max_bid
            is_all_in = True

        self.auction.current_bid = bid
        self.auction.highest_bidder_team_id = team_id
        self.auction.is_all_in = is_all_in
        self.auction.min_next_bid = bid + 100
        self._advance_auction_turn(team_id)

    async def _handle_auction_pass(self, team_id: str) -> None:
        if not self.auction:
            return
        if team_id not in self.auction.passed_team_ids:
            self.auction.passed_team_ids.append(team_id)
        remaining = [
            tid
            for tid in self.auction.eligible_team_ids
            if tid not in self.auction.passed_team_ids
        ]
        if len(remaining) <= 1:
            winner = (
                self.auction.highest_bidder_team_id
                or (remaining[0] if remaining else self.selecting_team_id)
            )
            await self._finish_auction(winner, self.auction.current_bid)
            return
        self._advance_auction_turn(team_id)

    def _advance_auction_turn(self, current_tid: str) -> None:
        if not self.auction:
            return
        eligible = [
            tid
            for tid in self.auction.eligible_team_ids
            if tid not in self.auction.passed_team_ids
        ]
        if len(eligible) <= 1:
            return
        idx = eligible.index(current_tid) if current_tid in eligible else 0
        next_tid = eligible[(idx + 1) % len(eligible)]
        self.auction.turn_team_id = next_tid
        self.phase_ends_at = time.time() + 18.0
        asyncio.create_task(self.broadcast_snapshot())

    async def _finish_auction(self, winner_tid: str | None, final_bid: int) -> None:
        if self.active_question:
            self.active_question.price = final_bid
            self.active_question.answering_team_id = winner_tid
        self.auction = None
        await self._start_reading_phase()

    async def _start_reading_phase(self) -> None:
        if not self.active_question:
            return
        aq = self.active_question
        now = time.time()
        self.phase = "QUESTION_READING"
        aq.question_started_at = now
        if self.settings.reading_wpm >= 500:
            aq.revealed_words = aq.total_words
            self._last_word_count_sent = aq.total_words
            if aq.question.media_kind in ("audio_clip", "muted_video"):
                aq.reading_duration_sec = max(3.5, float(aq.question.clip_duration_sec))
            else:
                aq.reading_duration_sec = 3.5
        else:
            aq.revealed_words = 1 if aq.total_words > 0 else 0
            self._last_word_count_sent = aq.revealed_words
        self.phase_ends_at = now + aq.reading_duration_sec
        await self.broadcast_snapshot()

    async def _finish_reading_phase(self) -> None:
        if not self.active_question:
            return
        aq = self.active_question
        aq.revealed_words = aq.total_words
        qtype = aq.question.type
        now = time.time()

        if qtype in ("stake_self", "cat_in_bag", "secret_public", "auction"):
            self.phase = "SOLO_ANSWER_INPUT"
            self.phase_ends_at = now + float(max(10, self.settings.answer_time_sec))
            await self.broadcast_snapshot()
        elif qtype == "for_all":
            self.phase = "FOR_ALL_INPUT"
            self.phase_ends_at = now + float(max(15, self.settings.answer_time_sec))
            await self.broadcast_snapshot()
        else:
            self.phase = "BUZZ_WINDOW"
            self.phase_ends_at = now + float(self.settings.buzz_window_sec)
            await self.broadcast_sfx("buzz_ready")
            await self.broadcast_snapshot()

    async def _handle_buzz(self, player: PlayerInternal) -> None:
        if not self.active_question:
            return
        if self.active_question.question.type not in ("standard", "no_risk"):
            return
        if self.phase not in ("QUESTION_READING", "BUZZ_WINDOW"):
            return
        if not player.team_id or player.team_id not in self.teams:
            return

        team = self.teams[player.team_id]
        now = time.time()

        if self.settings.buzzer_mode == "captain_only":
            if not self._can_act_for_team(player, team.team_id, require_captain=True):
                return

        if player.falsestart_locked or team.blocked_for_question or team.cooldown_until > now:
            return

        if self.phase == "QUESTION_READING":
            if self.settings.falsestart_mode != "off":
                player.falsestart_locked = True
                penalty = 1.5 if self.settings.falsestart_mode == "balanced" else 3.0
                team.cooldown_until = now + penalty
                await self.broadcast_sfx("falsestart")
                await self.broadcast_snapshot()
                return

        # Capture answer
        self.active_question.answering_team_id = team.team_id
        self.active_question.answering_player_id = player.player_id
        self.active_question.revealed_words = self.active_question.total_words
        player.fast_buzzes += 1
        self.phase = "TEAM_ANSWER_INPUT"
        self.phase_ends_at = now + float(max(5, self.settings.answer_time_sec))
        await self.broadcast_sfx("buzz_win")
        await self.broadcast_snapshot()

    async def _judge_single_with_ai(
        self,
        question_text: str,
        correct_answer: str,
        accepted_answers: list[str],
        rejected_answers: list[str],
        player_answer: str,
        is_appeal: bool = False,
    ) -> tuple[bool, str]:
        """Call backend.ai.judge.judge_player_answer with safe fallback."""
        if not player_answer.strip():
            return False, "Пустой ответ."

        api_key = self._get_effective_ai_key()
        try:
            from backend.ai.judge import judge_player_answer

            probe_q = QuestionItem(
                id="judge_probe",
                base_price=100,
                price=100,
                question_text=question_text,
                answer=correct_answer,
                accepted_answers=accepted_answers,
                rejected_answers=rejected_answers,
            )
            ok, reason = await judge_player_answer(
                question=probe_q,
                raw_answer=player_answer,
                api_key=api_key,
                model_id=self.judge_model_id or settings.default_openrouter_model,
                is_appeal=is_appeal,
            )
            return bool(ok), str(reason)
        except Exception as exc:
            logger.warning("AI judge failed, falling back to string match: %s", exc)

        # Deterministic fallback
        norm = player_answer.strip().lower()
        valid = [correct_answer.strip().lower()] + [
            a.strip().lower() for a in accepted_answers
        ]
        if norm in valid:
            return True, "Точное совпадение с правильным ответом."
        return False, "Ответ не совпадает с эталонным."

    async def _enter_judgement(self) -> None:
        if not self.active_question:
            return
        self.phase = "JUDGEMENT"
        self.phase_ends_at = None
        await self.broadcast_snapshot()

        if self.settings.host_mode == "ai":
            aq = self.active_question
            is_correct, reason = await self._judge_single_with_ai(
                question_text=aq.question.question_text,
                correct_answer=aq.question.answer,
                accepted_answers=aq.question.accepted_answers,
                rejected_answers=aq.question.rejected_answers,
                player_answer=aq.submitted_answer or "",
            )
            await self._apply_verdict(is_correct, reason)

    async def _apply_verdict(self, is_correct: bool, reason: str) -> None:
        if not self.active_question:
            return
        aq = self.active_question
        tid = aq.answering_team_id
        team = self.teams.get(tid) if tid else None

        if is_correct:
            if team:
                team.score += aq.price
                if self.settings.turn_mode == "classic":
                    self.selecting_team_id = team.team_id
            if aq.answering_player_id:
                p = self.get_player_by_id(aq.answering_player_id)
                if p:
                    p.correct_answers += 1
            aq.last_verdict = "correct"
            aq.verdict_reason = reason
            aq.can_appeal = False
            await self.broadcast_sfx("correct")
            await self._enter_question_reveal()
        else:
            if team:
                delta = 0 if aq.question.type == "no_risk" else aq.price
                team.score -= delta
                team.blocked_for_question = True
            aq.last_verdict = "incorrect"
            aq.verdict_reason = reason
            aq.can_appeal = self.settings.allow_appeals and not aq.appealed
            await self.broadcast_sfx("wrong")

            # Check if other teams can still buzz on standard / no_risk
            if aq.question.type in ("standard", "no_risk"):
                remaining = [
                    t for t in self._active_teams() if not t.blocked_for_question
                ]
                if remaining:
                    aq.answering_team_id = None
                    aq.answering_player_id = None
                    aq.submitted_answer = None
                    self.phase = "BUZZ_WINDOW"
                    self.phase_ends_at = time.time() + 5.0
                    await self.broadcast_sfx("buzz_ready")
                    await self.broadcast_snapshot()
                    return

            await self._enter_question_reveal()

    async def _resolve_for_all(self) -> None:
        if not self.active_question:
            return
        aq = self.active_question
        q = aq.question
        active_teams = self._active_teams()

        if self.settings.host_mode == "human":
            self.phase = "JUDGEMENT"
            self.phase_ends_at = None
            await self.broadcast_snapshot()
            return

        # Parallel AI judging for all submitted teams
        async def judge_team(team: TeamInternal) -> tuple[TeamInternal, str, bool, str]:
            sub = aq.for_all_submissions.get(team.team_id, ("", ""))[0]
            if not sub.strip():
                return team, sub, False, "Пропуск"
            ok, rsn = await self._judge_single_with_ai(
                q.question_text,
                q.answer,
                q.accepted_answers,
                q.rejected_answers,
                sub,
            )
            return team, sub, ok, rsn

        results = await asyncio.gather(*(judge_team(t) for t in active_teams))
        summary_lines = []
        for team, sub, ok, _rsn in results:
            if not sub.strip():
                summary_lines.append(f"{team.name}: пропуск (0)")
            elif ok:
                team.score += aq.price
                summary_lines.append(f"{team.name}: «{sub}» (+{aq.price})")
            else:
                penalty = aq.price // 2
                team.score -= penalty
                summary_lines.append(f"{team.name}: «{sub}» (-{penalty})")

        aq.verdict_reason = " | ".join(summary_lines)
        aq.last_verdict = "correct" if any(ok for _, _, ok, _ in results) else "incorrect"
        await self._enter_question_reveal()

    async def _handle_appeal(self, player: PlayerInternal) -> None:
        if (
            self.phase != "QUESTION_REVEAL"
            or not self.active_question
            or not self.settings.allow_appeals
        ):
            return
        aq = self.active_question
        if aq.appealed or aq.last_verdict != "incorrect" or not aq.answering_team_id:
            return
        if player.team_id != aq.answering_team_id:
            return
        if player.player_id != aq.answering_player_id and not player.is_captain:
            return

        aq.appealed = True
        aq.can_appeal = False

        if self.settings.host_mode == "human":
            await self.broadcast_toast(
                f"Команда подала апелляцию на ответ «{aq.submitted_answer}». Ведущий может скорректировать счёт.",
                "warning",
            )
            await self.broadcast_snapshot()
            return

        ok, reason = await self._judge_single_with_ai(
            aq.question.question_text,
            aq.question.answer,
            aq.question.accepted_answers,
            aq.question.rejected_answers,
            aq.submitted_answer or "",
            is_appeal=True,
        )
        if ok:
            team = self.teams.get(aq.answering_team_id)
            if team:
                refund = 0 if aq.question.type == "no_risk" else aq.price
                team.score += refund + aq.price
                if self.settings.turn_mode == "classic":
                    self.selecting_team_id = team.team_id
            aq.last_verdict = "correct"
            aq.verdict_reason = f"Апелляция удовлетворена: {reason}"
            await self.broadcast_sfx("correct")
            await self.broadcast_toast("Апелляция удовлетворена!", "success")
        else:
            aq.verdict_reason = f"Апелляция отклонена: {reason}"
            await self.broadcast_toast("Апелляция отклонена.", "info")
        await self.broadcast_snapshot()

    async def _enter_question_reveal(self, duration: float | None = None) -> None:
        self.phase = "QUESTION_REVEAL"
        effective_duration = (
            duration
            if duration is not None
            else float(max(4, self.settings.reveal_time_sec))
        )
        self.phase_ends_at = time.time() + effective_duration
        if self.active_question:
            self.active_question.revealed_words = self.active_question.total_words
            if not self.active_question.verdict_reason:
                self.active_question.verdict_reason = (
                    "Никто не угадал — смотрим правильный ответ!"
                )
        await self.broadcast_snapshot()

    async def _advance_after_question(self) -> None:
        was_correct = bool(
            self.active_question and self.active_question.last_verdict == "correct"
        )
        self.active_question = None
        for t in self.teams.values():
            t.blocked_for_question = False
            t.cooldown_until = 0.0
            t.has_submitted_all = False
        for p in self.players.values():
            p.falsestart_locked = False
        rnd = self._current_round()
        if rnd and any(not q.played for theme in rnd.themes for q in theme.questions):
            if self.settings.turn_mode == "by_turns" or not was_correct:
                self._rotate_selecting_team()
            self.phase = "BOARD_SELECT"
            self.phase_ends_at = None
            await self.broadcast_snapshot()
            return

        # Move to next round or final
        if self.pack:
            next_rounds = [r for r in self.pack.rounds if r.round_number > self.round_number]
            if next_rounds:
                self.round_number = next_rounds[0].round_number
                active = self._active_teams()
                if active:
                    lowest = min(active, key=lambda t: t.score)
                    self.selecting_team_id = lowest.team_id
                self.phase = "ROUND_INTRO"
                self.phase_ends_at = time.time() + 3.5
                await self.broadcast_sfx("round_start")
                await self.broadcast_snapshot()
                return

            if self.pack.final_themes:
                await self._start_final_round()
                return

        self.phase = "MATCH_SUMMARY"
        self.phase_ends_at = None
        await self.broadcast_sfx("victory")
        await self.broadcast_snapshot()

    # ------------------------------------------------------------------
    # Final Round Flow
    # ------------------------------------------------------------------

    async def _start_final_round(self) -> None:
        assert self.pack is not None
        active = self._active_teams()
        positive = [t for t in active if t.score > 0]
        if not positive:
            # Give all active teams 100 points so final still happens!
            for t in active:
                t.score = 100
            positive = active

        ordered = sorted(positive, key=lambda t: t.score)
        participating = [t.team_id for t in ordered]
        for t in self.teams.values():
            t.final_wager = None
            t.final_answer = None
            t.final_wager_submitted = False
            t.final_answer_submitted = False

        self.final_state = FinalInternal(
            participating_team_ids=participating,
            elimination_order=list(participating),
            eliminating_team_id=participating[0] if participating else None,
        )

        if len(self.pack.final_themes) <= 1:
            self.final_state.active_theme = self.pack.final_themes[0]
            self.phase = "FINAL_WAGER"
            self.phase_ends_at = time.time() + 25.0
        else:
            self.phase = "FINAL_ELIMINATION"
            self.phase_ends_at = time.time() + 15.0
        await self.broadcast_sfx("round_start")
        await self.broadcast_snapshot()

    async def _eliminate_final_theme(self, theme_id: str) -> None:
        if not self.pack or not self.final_state:
            return
        for ft in self.pack.final_themes:
            if ft.id == theme_id and not ft.eliminated:
                ft.eliminated = True
                break

        remaining = [t for t in self.pack.final_themes if not t.eliminated]
        if len(remaining) <= 1:
            self.final_state.active_theme = remaining[0] if remaining else self.pack.final_themes[0]
            self.final_state.eliminating_team_id = None
            self.phase = "FINAL_WAGER"
            self.phase_ends_at = time.time() + 25.0
        else:
            order = self.final_state.elimination_order
            cur = self.final_state.eliminating_team_id
            idx = order.index(cur) if cur in order else 0
            self.final_state.eliminating_team_id = order[(idx + 1) % len(order)]
            self.phase_ends_at = time.time() + 15.0
        await self.broadcast_snapshot()

    async def _start_final_answer(self) -> None:
        self.phase = "FINAL_ANSWER"
        self.phase_ends_at = time.time() + 35.0
        await self.broadcast_snapshot()

    async def _resolve_final_answers(self) -> None:
        if not self.final_state or not self.final_state.active_theme:
            return
        ft = self.final_state.active_theme
        ordered_teams = sorted(
            [self.teams[tid] for tid in self.final_state.participating_team_ids if tid in self.teams],
            key=lambda t: t.score,
        )

        async def judge_final(team: TeamInternal) -> FinalRevealItem:
            wager = team.final_wager or 1
            ans = team.final_answer or ""
            if not ans.strip():
                ok, reason = False, "Ответ не дан."
            elif self.settings.host_mode == "ai":
                ok, reason = await self._judge_single_with_ai(
                    ft.question_text, ft.answer, ft.accepted_answers, [], ans
                )
            else:
                norm = ans.strip().lower()
                valid = [ft.answer.strip().lower()] + [
                    a.strip().lower() for a in ft.accepted_answers
                ]
                ok = norm in valid
                reason = "Автопроверка (ведущий может скорректировать)."

            new_score = team.score + wager if ok else team.score - wager
            return FinalRevealItem(
                team_id=team.team_id,
                team_name=team.name,
                answer=ans or "—",
                wager=wager,
                is_correct=ok,
                reason=reason,
                new_score=new_score,
            )

        reveals = await asyncio.gather(*(judge_final(t) for t in ordered_teams))
        self.final_state.reveals = list(reveals)
        self.final_state.revealed_count = 0
        self.phase = "FINAL_REVEAL"
        self.phase_ends_at = None
        self._last_final_reveal_at = time.time() - 3.0  # First reveal in 1.5s
        await self.broadcast_snapshot()
