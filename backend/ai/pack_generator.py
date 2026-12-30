"""AI-powered SIGame pack generator with multimedia and special question slots."""

from __future__ import annotations

import asyncio
import hashlib
import random
import uuid
from collections.abc import Awaitable, Callable
from typing import Any

from backend.ai.openrouter_client import OpenRouterClient
from backend.config import SecretKey
from backend.schemas import (
    FinalThemeItem,
    GamePack,
    GenerationProgress,
    MediaEffect,
    MediaKind,
    PackGenerateRequest,
    QuestionItem,
    QuestionType,
    RoundData,
    ThemeItem,
)

BASE_PRICES = [100, 200, 300, 400, 500]
FINAL_THEME_COUNT = 6

_VALID_MEDIA_KINDS: set[str] = {"none", "image", "audio_clip", "muted_video"}
_VALID_MEDIA_EFFECTS: set[str] = {
    "normal",
    "audio_reversed",
    "audio_fast",
    "audio_slow",
    "image_blur_reveal",
    "video_bw",
}

_DIFFICULTY_DESCRIPTIONS = {
    "easy": "лёгкая (дружелюбная для вечеринки, узнаваемые факты, популярные хиты и фильмы)",
    "medium": "средняя (баланс поп-культуры, эрудиции и логических раскруток)",
    "hard": "высокая (турнирный уровень Своей игры, тонкие факты и неочевидные связи)",
}


def _build_planning_prompts(
    req: PackGenerateRequest,
    remaining_count: int | None = None,
    custom_theme_titles: list[str] | None = None,
) -> tuple[str, str]:
    """Build system and user prompts for Phase 1 (pack structure & final round)."""
    total_themes = req.rounds_count * req.themes_per_round
    difficulty_desc = _DIFFICULTY_DESCRIPTIONS.get(req.difficulty, _DIFFICULTY_DESCRIPTIONS["medium"])
    existing_titles = [t for t in (custom_theme_titles or []) if t.strip()]

    if remaining_count is not None and remaining_count == 0:
        system_prompt = (
            "Ты — легендарный редактор и автор паков для SIGame (Своя игра). "
            "Пользователь уже выбрал все темы раундов. Тебе нужно придумать яркое название пака и ровно "
            f"{FINAL_THEME_COUNT} разнообразных финальных тем.\n"
            "Верни СТРОГО валидный JSON-объект следующей структуры:\n"
            "{\n"
            '  "title": "Яркое название пака",\n'
            '  "final_themes": [\n'
            "    {\n"
            '      "title": "Название финальной темы",\n'
            '      "question_text": "Красивый финальный вопрос с раскруткой",\n'
            '      "answer": "Точный ответ",\n'
            '      "accepted_answers": ["вариант 1", "вариант 2", "вариант 3"],\n'
            '      "comment": "Интересный факт или пояснение к ответу"\n'
            "    }\n"
            "  ]\n"
            "}\n"
            f"- Ровно {FINAL_THEME_COUNT} тем в final_themes, соответствующих тематике и тональности пака.\n"
            "- Никаких пояснений вне JSON."
        )
        user_prompt = (
            f"Пожелания к тематике пака: {req.topic_prompt}\n"
            f"Выбранные пользователем темы: {', '.join(existing_titles)}\n"
            f"Сложность: {difficulty_desc}"
        )
        return system_prompt, user_prompt

    fun_instructions = ""
    if req.sigame_fun_mode and req.include_multimedia:
        fun_instructions = (
            "РЕЖИМ SIGAME FUN MODE (форматы подачи, НЕ смена темы!):\n"
            "- Форматы вроде «Апож» (audio_apozh), музыкальных хитов (audio_hits), клипов без звука (muted_clips), "
            "фото-загадок (image_visual), эмодзи-ребусов (emoji_rebus) и кривых переводов (bad_translation) — это МЕХАНИКИ ПОДАЧИ.\n"
            "- Используй максимум 1–2 таких форматных темы на весь пак и ТОЛЬКО если они органично укладываются в тему запроса пользователя "
            "(например, если тема — рок, аниме, 90-е или 18+ трэш-хиты — бери треки и ребусы строго из ЭТОЙ темы).\n"
            "- Если запрос пользователя про чистый чёрный юмор, стендап, науку, историю, 18+ истории или узкую гик-тему, где поп-хиты с iTunes не к месту — "
            "НЕ навязывай музыкальные/клиповые темы! Делай острые текстовые и визуальные (image_visual / emoji_rebus / normal) темы строго по запросу.\n"
        )
    elif req.sigame_fun_mode:
        fun_instructions = (
            "РЕЖИМ SIGAME FUN MODE (без мультимедиа):\n"
            "- Можешь добавить 1–2 темы с эмодзи-ребусами (emoji_rebus), кривыми переводами (bad_translation) или каламбурами, "
            "но ТОЛЬКО если они 100% соответствуют теме запроса пользователя, а остальные темы делай классическими с раскруткой.\n"
        )

    themes_count_instruction = (
        f"- Ровно {req.rounds_count} раунд(а/ов), в каждом ровно {req.themes_per_round} уникальных тем (всего {total_themes} тем).\n"
    )
    existing_note = ""
    if remaining_count is not None and remaining_count > 0 and existing_titles:
        themes_count_instruction = (
            f"- Сгенерируй ТОЛЬКО {remaining_count} недостающих тем (помести их в rounds[0].themes списком длины {remaining_count}).\n"
            "- НЕ дублируй уже выбранные пользователем темы!\n"
        )
        existing_note = f"\nУже выбранные пользователем темы (не повторять): {', '.join(existing_titles)}"

    system_prompt = (
        "Ты — легендарный редактор и автор паков для SIGame (Своя игра). "
        "Твоя задача — спроектировать структуру яркого, точного и увлекательного пака на русском языке.\n"
        "Верни СТРОГО валидный JSON-объект следующей структуры:\n"
        "{\n"
        '  "title": "Яркое название пака",\n'
        '  "rounds": [\n'
        "    {\n"
        '      "round_number": 1,\n'
        '      "themes": [\n'
        "        {\n"
        '          "title": "Название темы (2-5 слов)",\n'
        '          "description": "Короткая задумка темы",\n'
        '          "style_hint": "normal | audio_apozh | audio_hits | muted_clips | image_visual | emoji_rebus | bad_translation"\n'
        "        }\n"
        "      ]\n"
        "    }\n"
        "  ],\n"
        '  "final_themes": [\n'
        "    {\n"
        '      "title": "Название финальной темы",\n'
        '      "question_text": "Красивый финальный вопрос с раскруткой",\n'
        '      "answer": "Точный ответ",\n'
        '      "accepted_answers": ["вариант 1", "вариант 2", "вариант 3"],\n'
        '      "comment": "Интересный факт или пояснение к ответу"\n'
        "    }\n"
        "  ]\n"
        "}\n"
        "ГЛАВНЫЕ ЗАКОНЫ:\n"
        "1) ПРИОРИТЕТ ТЕМЫ ЗАПРОСА — ЗАКОН №1: 100% раундов, 100% тем и 100% финальных тем ОБЯЗАНЫ строго соответствовать пожеланиям пользователя (topic_prompt). "
        "НИКОГДА не подменяй узкую или взрослую тему случайной попсой, случайными хитами Billboard, фильмами про Барби или беззубой викториной.\n"
        "2) ТОНАЛЬНОСТЬ И ВОЗРАСТНОЙ РЕЙТИНГ (18+ / ЧЁРНЫЙ ЮМОР): точно попадай в стиль, субкультуру и рейтинг из topic_prompt.\n"
        "   - Если пользователь просит «18+», «чёрный юмор», «циничный юмор», «прожарка», «трэш», «взрослые темы», «стендап», «алкоголь», «кринж», «премия Дарвина»: "
        "НЕ цензурируй это в утреннее ТВ-шоу! Делай по-настоящему острые, дерзкие, ироничные, взрослые темы уровня паб-квиза 18+ и стендап-прожарки: "
        "премии Дарвина, абсурдные реальные скандалы, чёрная комедия, странные факты медицины/секса/криминала, культовые 18+ фильмы/игры/мемы (South Park, Дэдпул, Пацаны, Baldur's Gate, жёсткий стендап, трэш-истории). "
        "Никаких неловких приписок вроде «Чёрный юмор: ...» в комментариях — сам вопрос и факт должны быть смешными и острыми.\n"
        "   - Если пользователь просит узкую или серьёзную тему (Python, Dota 2, Warhammer, кино СССР, медицина, футбол) — все 100% тем должны быть глубокими, инсайдерскими и точными по ЭТОЙ теме.\n"
        "3) КАЧЕСТВО ОТВЕТОВ И ФАКТОВ:\n"
        "   - Поле answer — строго короткий, конкретный, однозначный ответ (1–5 слов: имя, название, термин, фраза). "
        "ЗАПРЕЩЕНЫ обрывки-шаблоны («Он же — ... в исполнении...»), размытые описания («Уставший кот») и скобки с переводом внутри answer (пиши «Наследники» в answer, а «Succession» — в accepted_answers).\n"
        "   - Проверяй факты: не путай персонажей и сериалы (например, Мейв — из «Полового воспитания» / Sex Education, а не из Sex Lives of College Girls), не выдумывай несуществующие треки или мемы.\n"
        f"{themes_count_instruction}"
        f"- Ровно {FINAL_THEME_COUNT} разнообразных тем в final_themes.\n"
        "- Темы не должны повторяться между раундами.\n"
        f"{fun_instructions}"
        "- Никаких пояснений вне JSON."
    )

    user_prompt = (
        f"Пожелания к тематике пака: {req.topic_prompt}\n"
        f"Сложность: {difficulty_desc}\n"
        f"Мультимедиа: {'включено' if req.include_multimedia else 'отключено (только текст)'}\n"
        f"SIGame Fun Mode: {'включён' if req.sigame_fun_mode else 'классический стиль'}"
        f"{existing_note}"
    )
    return system_prompt, user_prompt


_MEDIA_PRIORITY_HINTS = {
    "audio_apozh",
    "audio_reversed",
    "audio_hits",
    "audio_clip",
    "muted_clips",
    "muted_video",
    "image_visual",
    "image",
}


def _infer_interactive_style(theme_title: str, style_hint: str) -> str:
    """Normalize explicit style_hint or infer dedicated interactive format from theme title."""
    hint = (style_hint or "normal").strip().lower()
    if hint in (
        "audio_apozh",
        "audio_reversed",
        "audio_hits",
        "audio_clip",
        "muted_clips",
        "muted_video",
        "image_visual",
        "image",
        "emoji_rebus",
        "emoji",
        "shlakoblokun",
        "bad_translation",
    ):
        return hint

    low = (theme_title or "").strip().lower()
    if "апож" in low or "наоборот" in low or "задом" in low:
        return "audio_apozh"
    if "клип" in low or "без звука" in low:
        return "muted_clips"
    if any(k in low for k in ("угадай мелод", "саундтрек", "песн", "хит", "трек")):
        return "audio_hits"
    if any(k in low for k in ("кадр", "фото", "картин", "логотип", "флаг", "постер")):
        return "image_visual"
    if "эмодзи" in low or "смайл" in low:
        return "emoji_rebus"
    if "шлакоблок" in low or "гибрид" in low or "скрещ" in low:
        return "shlakoblokun"
    if "кривой перевод" in low or "перевод" in low:
        return "bad_translation"
    return hint


def _build_theme_prompts(
    req: PackGenerateRequest,
    round_number: int,
    theme_title: str,
    theme_desc: str,
    style_hint: str,
    target_media_count: int | None = None,
) -> tuple[str, str]:
    """Build system and user prompts for Phase 2 (5 questions for one theme)."""
    difficulty_desc = _DIFFICULTY_DESCRIPTIONS.get(req.difficulty, _DIFFICULTY_DESCRIPTIONS["medium"])
    effective_style = _infer_interactive_style(theme_title, style_hint)

    is_dark_humor = any(
        kw in f"{req.topic_prompt} {theme_title} {theme_desc}".lower()
        for kw in ("чёрн", "черн", "18+", "прожар", "трэш", "цинич", "дарвин", "взросл", "жест")
    )
    dark_humor_examples = ""
    if is_dark_humor:
        dark_humor_examples = (
            "\nРЕЖИМ НАСТОЯЩЕГО ЧЁРНОГО ЮМОРА И 18+ (ОБЯЗАТЕЛЬНО К ИСПОЛНЕНИЮ):\n"
            "- ЗАПРЕЩЕНА беззубая попса и новости уровня «Уилл Смит дал пощёчину» или «Барбихеймер»!\n"
            "- Каждый вопрос должен иметь мрачную, циничную, абсурдную или шокирующую завязку (реальные премии Дарвина, дикие факты медицины/криминала/истории, чёрная комедия, жёсткий стендап, трэш-скандалы) и едкий остроумный панчлайн.\n"
            "- Вот ориентир качества и тона (НЕ копируй эти примеры, пиши свои по теме):\n"
            "  • «Юрист Гарри Хой в 1993 году любил доказывать студентам прочность стёкол небоскрёба, разбегаясь и врезаясь в окно. В последний раз стекло действительно не разбилось — а что именно подвело юриста перед падением с 24-го этажа?» -> Ответ: «Оконная рама» (вылетела целиком вместе с ним).\n"
            "  • «В конце XIX века компания Bayer продавала в аптеках сироп от детского кашля, который моментально успокаивал даже самых крикливых младенцев. Под каким торговым названием мы знаем это ныне запрещённое вещество?» -> Ответ: «Героин».\n"
            "  • «В 1982 году этот рок-музыкант прямо на сцене откусил голову живой летучей мыши, подумав, что фанаты бросили резиновую игрушку — и после концерта поехал ставить уколы от бешенства.» -> Ответ: «Оззи Осборн».\n"
        )

    dedicated_format_rule = ""
    if req.include_multimedia and effective_style in ("audio_apozh", "audio_reversed"):
        dedicated_format_rule = (
            "СПЕЦТЕМА «АПОЖ» — 100% ИНТЕРАКТИВ (5 ИЗ 5):\n"
            "- ВСЕ 5 вопросов ОБЯЗАНЫ иметь media_kind='audio_clip', media_effect='audio_reversed' и реальный трек в media_query_en ('Artist - Song Title')!\n"
            "- Запрещено делать текстовые вопросы-заглушки (media_kind='none') в этой теме!\n"
        )
    elif req.include_multimedia and effective_style in ("muted_clips", "muted_video"):
        dedicated_format_rule = (
            "СПЕЦТЕМА «КЛИПЫ БЕЗ ЗВУКА» — 100% ИНТЕРАКТИВ (5 ИЗ 5):\n"
            "- ВСЕ 5 вопросов ОБЯЗАНЫ иметь media_kind='muted_video', media_effect='normal' или 'video_bw' и реальный известный клип в media_query_en ('Artist Song Title')!\n"
            "- Запрещено делать текстовые вопросы-заглушки (media_kind='none') в этой теме!\n"
        )
    elif req.include_multimedia and effective_style in ("audio_hits", "audio_clip"):
        dedicated_format_rule = (
            "СПЕЦТЕМА «МУЗЫКА / ХИТЫ» — 100% ИНТЕРАКТИВ (5 ИЗ 5):\n"
            "- ВСЕ 5 вопросов ОБЯЗАНЫ иметь media_kind='audio_clip' (normal, audio_fast или audio_slow) и реальный трек в media_query_en ('Artist - Song Title')!\n"
            "- Запрещено делать текстовые вопросы-заглушки (media_kind='none') в этой теме!\n"
        )
    elif req.include_multimedia and effective_style in ("image_visual", "image"):
        dedicated_format_rule = (
            "СПЕЦТЕМА «ВИЗУАЛ / ФОТО» — 100% ИНТЕРАКТИВ (5 ИЗ 5):\n"
            "- ВСЕ 5 вопросов ОБЯЗАНЫ иметь media_kind='image' (normal или image_blur_reveal) и точный заголовок статьи Википедии в media_query_en и media_query_ru!\n"
        )
    elif effective_style in ("emoji_rebus", "emoji"):
        dedicated_format_rule = (
            "СПЕЦТЕМА «ЭМОДЗИ-РЕБУСЫ» — 100% ИНТЕРАКТИВ (5 ИЗ 5):\n"
            "- ВСЕ 5 вопросов ОБЯЗАНЫ быть выразительными эмодзи-ребусами!\n"
        )
    elif effective_style == "shlakoblokun":
        dedicated_format_rule = (
            "СПЕЦТЕМА «ШЛАКОБЛОКУНЬ» — 100% ИНТЕРАКТИВ (5 ИЗ 5):\n"
            "- ВСЕ 5 вопросов ОБЯЗАНЫ быть загадками на скрещивание двух слов/объектов в одно слово-гибрид (как «Шлакоблокунь» = шлакоблок + окунь)!\n"
        )

    quota_instruction = ""
    if req.include_multimedia and target_media_count is not None:
        if dedicated_format_rule:
            quota_instruction = dedicated_format_rule
        elif target_media_count > 0:
            quota_instruction = (
                f"ОБЯЗАТЕЛЬНАЯ КВОТА МУЛЬТИМЕДИА В ЭТОЙ ТЕМЕ: ровно {target_media_count} из 5 вопросов ДОЛЖНЫ иметь media_kind != 'none' "
                "(используй 'audio_clip', 'muted_video' или 'image' с реальными проверяемыми запросами в iTunes / Википедии!). "
                f"Остальные {5 - target_media_count} вопросов — с media_kind='none'.\n"
            )
        else:
            quota_instruction = (
                "ОБЯЗАТЕЛЬНАЯ КВОТА МУЛЬТИМЕДИА В ЭТОЙ ТЕМЕ: 0 вопросов с медиа — "
                "для ВСЕХ 5 вопросов ставь media_kind='none'.\n"
            )

    if req.include_multimedia:
        media_rules = (
            "МУЛЬТИМЕДИА-ВОПРОСЫ (используй ТОЛЬКО когда реальный трек/клип/статья Википедии органично подходит к теме и общему запросу пака; не пихай поп-песни в немузыкальные темы!):\n"
            '1) media_kind="audio_clip" с media_effect из:\n'
            '   - "normal" (угадай песню по фрагменту припева)\n'
            '   - "audio_reversed" (АПОЖ — песня перевёрнута задом наперёд!)\n'
            '   - "audio_fast" (ускоренный трек)\n'
            '   - "audio_slow" (замедленный бас-трек)\n'
            '   Для audio_clip поле media_query_en ОБЯЗАТЕЛЬНО должно быть точным "Artist - Song Title" '
            'реально существующего, известного трека в iTunes, который 100% подходит к теме.\n'
            '2) media_kind="muted_video" с media_effect "normal" или "video_bw" — '
            'угадай песню или артиста по фрагменту знаменитого клипа БЕЗ ЗВУКА '
            '(media_query_en = "Artist Song Title" реального знаменитого клипа).\n'
            '   СТРОГО ДЛЯ audio_clip И muted_video:\n'
            '   - ЗАПРЕЩЕНО писать в question_text выдуманные технические детали вроде '
            '«если ускорить этот трек в 6 раз», «если перевернуть эту песню про...» '
            'и спойлерить название песни или имя исполнителя!\n'
            '   - В question_text пиши ТОЛЬКО короткое естественное задание ведущего '
            '(1 короткая фраза без фейковых цифр ускорения; можно лёгкий намёк на эпоху или жанр без названия).\n'
            '   - Весь подробный текстовый вопрос с историей создания песни, фактами и описанием клипа '
            'клади в fallback_text и comment!\n'
            '   - По умолчанию ставь clip_duration_sec = 10 для audio_clip и muted_video.\n'
            '3) media_kind="image" с media_effect "normal" или "image_blur_reveal" '
            '(размытое изображение, которое плавно проявляется!) — '
            'точный заголовок реально существующей статьи Википедии в media_query_en И media_query_ru.\n'
            '4) Для текстовых вопросов ставь media_kind="none" и media_effect="normal". Если тема текстовая (чёрный юмор, стендап, факты, логика) — смело делай все 5 вопросов с media_kind="none" или 1–2 с "image".\n'
        )
    else:
        media_rules = (
            'Мультимедиа отключено: для ВСЕХ вопросов ставь media_kind="none", '
            'media_effect="normal", media_query_en=null, media_query_ru=null.\n'
        )

    system_prompt = (
        "Ты — топовый автор вопросов для SIGame и ТВ «Своя игра». "
        "Напиши ровно 5 вопросов для одной темы в порядке возрастания сложности "
        "(base_price: 100, 200, 300, 400, 500).\n"
        "ПРАВИЛА КАЧЕСТВА ВОПРОСОВ:\n"
        "- Строго держись темы и тональности из topic_prompt. Если запрошены 18+ / чёрный юмор / циничная сатира / жёсткие мемы — "
        "пиши по-настоящему острые, дерзкие, взрослые вопросы без ханжеской самоцензуры (только реальные факты, чёрная ирония, премии Дарвина, культовые 18+ произведения и мемы; никаких приписок вроде «Чёрный юмор: ...» в comment).\n"
        "- Никаких скучных дат в лоб и сухих определений из учебника! В каждом вопросе должна быть зацепка и логическая раскрутка.\n"
        f"{dark_humor_examples}"
        "- В эмодзи-вопросах используй выразительные цепочки эмодзи (например: «🚢🧊💑💎» -> «Титаник»).\n"
        "- В темах формата «shlakoblokun» (Шлакоблокунь / гибриды) загадывай остроумные скрещивания двух слов/объектов в одно слово-бумажник (например: «Строительный блок + пресноводная рыба = ...» -> «Шлакоблокунь», «Король зверей + домашний бутерброд» и т.д. — смешные, понятные и логически раскручиваемые!).\n"
        "- В темах с кривыми переводами давай смешной дословный перевод строчек известного трека.\n"
        "- ВСЕГДА заполняй самодостаточный fallback_text — текстовую версию того же вопроса БЕЗ упоминаний «на экране», «послушайте», «в клипе», чтобы при недоступности медиа вопрос мгновенно работал как отличный текстовый вопрос!\n"
        "- answer: строго короткий, конкретный, однозначный ответ (1–5 слов). Никаких обрывков-шаблонов («Он же — ...»), размытых описаний и скобок с английским дублем в answer — все альтернативные названия и переводы клади в accepted_answers.\n"
        "- Проверяй факты перед выводом: не путай персонажей, сериалы, авторов и годы.\n"
        "- accepted_answers: 3-6 вариантов написания ответа (включая русскую транслитерацию названия, перевод, фамилию без имени).\n"
        "- rejected_answers: 1-3 частых неправильных ответа или похожих сбивки.\n"
        "- comment: короткий увлекательный или остроумный факт после ответа.\n"
        f"{media_rules}"
        f"{quota_instruction}\n"
        "Верни СТРОГО валидный JSON:\n"
        "{\n"
        '  "questions": [\n'
        "    {\n"
        '      "base_price": 100,\n'
        '      "media_kind": "none",\n'
        '      "media_effect": "normal",\n'
        '      "media_query_en": null,\n'
        '      "media_query_ru": null,\n'
        '      "clip_duration_sec": 10,\n'
        '      "question_text": "Текст вопроса",\n'
        '      "fallback_text": "Самодостаточный текстовый вариант вопроса",\n'
        '      "answer": "Основной ответ",\n'
        '      "accepted_answers": ["вариант 1", "вариант 2", "вариант 3"],\n'
        '      "rejected_answers": ["неверный вариант"],\n'
        '      "comment": "Интересный комментарий"\n'
        "    }\n"
        "  ]\n"
        "}"
    )

    user_prompt = (
        f"Раунд: {round_number}\n"
        f"Тема: {theme_title}\n"
        f"Описание темы: {theme_desc}\n"
        f"Подсказка стиля: {style_hint}\n"
        f"Сложность: {difficulty_desc}\n"
        f"Общий контекст пака: {req.topic_prompt}"
    )
    return system_prompt, user_prompt


def _assign_special_types(
    rounds_count: int,
    themes_per_round: int,
    sigame_fun_mode: bool,
    seed_key: str,
) -> dict[tuple[int, int, int], QuestionType]:
    """Deterministically assign SIGame special question types across rounds."""
    digest = hashlib.sha256(seed_key.encode("utf-8")).hexdigest()
    rng = random.Random(int(digest[:16], 16))

    assignments: dict[tuple[int, int, int], QuestionType] = {}
    pool: list[QuestionType] = [
        "cat_in_bag",
        "secret_public",
        "auction",
        "no_risk",
        "for_all",
        "stake_self",
    ]

    # Pick 1 rare secret_bonus slot across the entire pack (prefer round >= 2 if possible).
    bonus_round = rounds_count if rounds_count > 1 else 1
    bonus_theme = rng.randrange(themes_per_round)
    bonus_q = rng.choice([1, 2, 3])
    assignments[(bonus_round, bonus_theme, bonus_q)] = "secret_bonus"

    for r_num in range(1, rounds_count + 1):
        round_slots = [
            (r_num, t_idx, q_idx)
            for t_idx in range(themes_per_round)
            for q_idx in range(1, 5)  # avoid base_price 100 for specials when possible
            if (r_num, t_idx, q_idx) not in assignments
        ]
        if not round_slots:
            continue

        # Target 2-4 specials per round depending on board size and mode.
        target_count = min(
            len(round_slots),
            max(2, min(4, themes_per_round - 1)) if sigame_fun_mode else 2,
        )
        rng.shuffle(round_slots)

        round_pool = list(pool)
        rng.shuffle(round_pool)

        used_themes: set[int] = set()
        picked = 0
        for slot in round_slots:
            if picked >= target_count:
                break
            _, t_idx, _ = slot
            if t_idx in used_themes and len(used_themes) < themes_per_round:
                continue
            special_type = round_pool[picked % len(round_pool)]
            assignments[slot] = special_type
            used_themes.add(t_idx)
            picked += 1

    return assignments


def _sanitize_media_fields(
    raw_q: dict[str, Any],
    include_multimedia: bool,
) -> tuple[MediaKind, MediaEffect, str | None, str | None, int]:
    """Validate and normalize media fields on a generated question."""
    if not include_multimedia:
        return "none", "normal", None, None, 8

    kind_raw = str(raw_q.get("media_kind") or "none").strip()
    media_kind: MediaKind = kind_raw if kind_raw in _VALID_MEDIA_KINDS else "none"  # type: ignore[assignment]

    effect_raw = str(raw_q.get("media_effect") or "normal").strip()
    media_effect: MediaEffect = effect_raw if effect_raw in _VALID_MEDIA_EFFECTS else "normal"  # type: ignore[assignment]

    query_en = raw_q.get("media_query_en")
    query_ru = raw_q.get("media_query_ru")
    media_query_en = str(query_en).strip() if query_en else None
    media_query_ru = str(query_ru).strip() if query_ru else None

    if media_kind != "none" and not media_query_en and not media_query_ru:
        media_kind = "none"
        media_effect = "normal"

    default_clip = 10 if media_kind in ("audio_clip", "muted_video") else 8
    clip_raw = raw_q.get("clip_duration_sec")
    if clip_raw is None:
        clip_duration = default_clip
    else:
        try:
            clip_duration = max(4, min(15, int(clip_raw)))
        except (TypeError, ValueError):
            clip_duration = default_clip

    return media_kind, media_effect, media_query_en, media_query_ru, clip_duration


def _build_question_item(
    raw_q: dict[str, Any],
    round_number: int,
    theme_idx: int,
    q_idx: int,
    special_type: QuestionType,
    theme_title: str,
    include_multimedia: bool,
) -> QuestionItem:
    """Construct a validated QuestionItem from LLM JSON and assigned special type."""
    base_price = BASE_PRICES[q_idx]
    price = base_price * round_number
    q_id = f"r{round_number}_t{theme_idx + 1}_q{q_idx + 1}"

    if special_type == "secret_bonus":
        return QuestionItem(
            id=q_id,
            base_price=base_price,
            price=price,
            type="secret_bonus",
            media_kind="none",
            media_effect="normal",
            question_text=f"Секретный бонус! Команда получает +{price} очков в подарок без вопроса!",
            fallback_text=f"Секретный бонус +{price} очков!",
            answer="Бонус",
            accepted_answers=["бонус"],
            rejected_answers=[],
            comment="Удачный выбор ячейки на табло.",
        )

    media_kind, media_effect, query_en, query_ru, clip_sec = _sanitize_media_fields(
        raw_q, include_multimedia
    )

    question_text = str(raw_q.get("question_text") or "").strip()
    fallback_text = str(raw_q.get("fallback_text") or "").strip() or question_text
    if not question_text:
        question_text = fallback_text or f"Вопрос на {price} очков по теме «{theme_title}»."

    answer = str(raw_q.get("answer") or "Ответ").strip()
    accepted = [
        str(a).strip()
        for a in (raw_q.get("accepted_answers") or [])
        if str(a).strip()
    ]
    if answer and answer not in accepted:
        accepted.insert(0, answer)

    rejected = [
        str(r).strip()
        for r in (raw_q.get("rejected_answers") or [])
        if str(r).strip()
    ]
    comment = str(raw_q.get("comment") or "").strip()

    cat_topic: str | None = None
    if special_type in ("cat_in_bag", "secret_public"):
        cat_topic = str(raw_q.get("cat_topic") or theme_title).strip()

    return QuestionItem(
        id=q_id,
        base_price=base_price,
        price=price,
        type=special_type,
        cat_topic=cat_topic,
        media_kind=media_kind,
        media_effect=media_effect,
        media_query_en=query_en,
        media_query_ru=query_ru,
        clip_duration_sec=clip_sec,
        question_text=question_text,
        fallback_text=fallback_text,
        answer=answer,
        accepted_answers=accepted,
        rejected_answers=rejected,
        comment=comment,
    )


def _allocate_round_media_quotas(
    round_themes: list[dict[str, str]],
    media_per_round: int,
    include_multimedia: bool,
) -> list[int]:
    """Give dedicated interactive themes 5/5 media slots and distribute remaining media_per_round."""
    num_themes = len(round_themes)
    if num_themes == 0:
        return []
    if not include_multimedia:
        return [0] * num_themes

    quotas = [0] * num_themes
    dedicated_indices: set[int] = set()
    for idx, t in enumerate(round_themes):
        eff = _infer_interactive_style(t.get("title", ""), t.get("style_hint", ""))
        if eff in _MEDIA_PRIORITY_HINTS:
            quotas[idx] = 5
            dedicated_indices.add(idx)

    remaining_budget = max(0, min(media_per_round, num_themes * 5) - sum(quotas))
    non_dedicated = [i for i in range(num_themes) if i not in dedicated_indices]
    if remaining_budget > 0 and non_dedicated:
        base = remaining_budget // len(non_dedicated)
        rem = remaining_budget % len(non_dedicated)
        for idx in non_dedicated:
            quotas[idx] = min(5, base)
        for idx in non_dedicated[:rem]:
            if quotas[idx] < 5:
                quotas[idx] += 1
    return quotas


def _normalize_plan(
    raw_plan: dict[str, Any],
    req: PackGenerateRequest,
) -> tuple[str, list[list[dict[str, str]]], list[FinalThemeItem]]:
    """Normalize Phase 1 output to exact round/theme/final counts, merging custom_themes."""
    pack_title = str(raw_plan.get("title") or "НейроПак Своей Игры").strip()
    total_topics = req.rounds_count * req.themes_per_round

    custom_items: list[dict[str, str]] = []
    for spec in req.custom_themes:
        title = (spec.title or "").strip()
        if not title:
            continue
        fmt = (spec.format or "auto").strip()
        style_hint = fmt if fmt and fmt != "auto" else "normal"
        custom_items.append(
            {"title": title, "description": "", "style_hint": style_hint}
        )
        if len(custom_items) >= total_topics:
            break

    raw_rounds = raw_plan.get("rounds") or []
    ai_items: list[dict[str, str]] = []
    for raw_round in raw_rounds:
        if not isinstance(raw_round, dict):
            continue
        raw_themes = raw_round.get("themes") if isinstance(raw_round.get("themes"), list) else []
        for raw_t in raw_themes:
            if not isinstance(raw_t, dict):
                continue
            title = str(raw_t.get("title") or "").strip()
            if not title:
                continue
            desc = str(raw_t.get("description") or "").strip()
            hint = str(raw_t.get("style_hint") or "normal").strip()
            ai_items.append({"title": title, "description": desc, "style_hint": hint})

    combined: list[dict[str, str]] = list(custom_items) + ai_items
    planned_rounds: list[list[dict[str, str]]] = []
    idx = 0
    for r_idx in range(req.rounds_count):
        round_themes: list[dict[str, str]] = []
        for t_idx in range(req.themes_per_round):
            if idx < len(combined):
                round_themes.append(combined[idx])
                idx += 1
            else:
                round_themes.append(
                    {
                        "title": f"Тема {r_idx + 1}.{t_idx + 1}",
                        "description": "",
                        "style_hint": "normal",
                    }
                )
        planned_rounds.append(round_themes)

    raw_finals = raw_plan.get("final_themes") or []
    final_themes: list[FinalThemeItem] = []
    for f_idx in range(FINAL_THEME_COUNT):
        raw_f = raw_finals[f_idx] if f_idx < len(raw_finals) and isinstance(raw_finals[f_idx], dict) else {}
        f_ans = str(raw_f.get("answer") or "Ответ").strip()
        f_acc = [str(a).strip() for a in (raw_f.get("accepted_answers") or []) if str(a).strip()]
        if f_ans and f_ans not in f_acc:
            f_acc.insert(0, f_ans)
        final_themes.append(
            FinalThemeItem(
                id=f"final_{f_idx + 1}",
                title=str(raw_f.get("title") or f"Финальная тема {f_idx + 1}").strip(),
                question_text=str(
                    raw_f.get("question_text") or "Финальный вопрос на эрудицию и логику."
                ).strip(),
                answer=f_ans,
                accepted_answers=f_acc,
                comment=str(raw_f.get("comment") or "").strip(),
            )
        )

    return pack_title, planned_rounds, final_themes


async def generate_sigame_pack(
    req: PackGenerateRequest,
    api_key: SecretKey,
    on_progress: Callable[[GenerationProgress], Awaitable[None]] | None = None,
    media_resolver: Callable[[QuestionItem], Awaitable[None]] | None = None,
) -> GamePack:
    """Generate a complete SIGame GamePack in 3 phases with live progress updates."""
    client = OpenRouterClient(api_key)
    pack_id = f"pack_{uuid.uuid4().hex[:12]}"
    total_topics = req.rounds_count * req.themes_per_round

    async def emit(progress: GenerationProgress) -> None:
        if on_progress is not None:
            await on_progress(progress)

    try:
        # Phase 1: Planning themes and final round
        await emit(
            GenerationProgress(
                status="planning",
                percent=5,
                message="Планируем темы раундов и финал...",
                completed_topics=0,
                total_topics=total_topics,
            )
        )
        custom_titles = [
            spec.title.strip() for spec in req.custom_themes if spec.title.strip()
        ][:total_topics]
        remaining_count = max(0, total_topics - len(custom_titles)) if custom_titles else None

        plan_sys, plan_usr = _build_planning_prompts(
            req,
            remaining_count=remaining_count,
            custom_theme_titles=custom_titles or None,
        )
        raw_plan = await client.chat_json(
            model_id=req.model_id,
            system_prompt=plan_sys,
            user_prompt=plan_usr,
            temperature=0.85,
            max_tokens=3000,
            timeout=50.0,
        )
        pack_title, planned_rounds, final_themes = _normalize_plan(raw_plan, req)
        all_theme_titles = [t["title"] for r in planned_rounds for t in r]

        special_map = _assign_special_types(
            rounds_count=req.rounds_count,
            themes_per_round=req.themes_per_round,
            sigame_fun_mode=req.sigame_fun_mode,
            seed_key=f"{pack_id}:{req.topic_prompt}",
        )

        # Phase 2: Parallel generation of each theme (Semaphore(4))
        await emit(
            GenerationProgress(
                status="generating",
                percent=15,
                message=f"Генерируем вопросы для {total_topics} тем...",
                completed_topics=0,
                total_topics=total_topics,
                theme_titles=all_theme_titles,
            )
        )

        sem = asyncio.Semaphore(4)
        progress_lock = asyncio.Lock()
        completed_topics = 0
        max_gen_percent = 85 if media_resolver is not None else 98

        async def generate_one_theme(
            round_number: int,
            theme_idx: int,
            theme_meta: dict[str, str],
            target_media_count: int,
        ) -> ThemeItem:
            nonlocal completed_topics
            async with sem:
                sys_p, usr_p = _build_theme_prompts(
                    req=req,
                    round_number=round_number,
                    theme_title=theme_meta["title"],
                    theme_desc=theme_meta["description"],
                    style_hint=theme_meta["style_hint"],
                    target_media_count=target_media_count,
                )
                raw_theme = await client.chat_json(
                    model_id=req.model_id,
                    system_prompt=sys_p,
                    user_prompt=usr_p,
                    temperature=0.8,
                    max_tokens=2800,
                    timeout=55.0,
                )

            raw_questions = raw_theme.get("questions") if isinstance(raw_theme.get("questions"), list) else []
            questions: list[QuestionItem] = []
            for q_idx in range(len(BASE_PRICES)):
                raw_q = (
                    raw_questions[q_idx]
                    if q_idx < len(raw_questions) and isinstance(raw_questions[q_idx], dict)
                    else {}
                )
                special_type = special_map.get((round_number, theme_idx, q_idx), "standard")
                if special_type == "secret_bonus" and target_media_count >= 5:
                    special_type = "standard"
                questions.append(
                    _build_question_item(
                        raw_q=raw_q,
                        round_number=round_number,
                        theme_idx=theme_idx,
                        q_idx=q_idx,
                        special_type=special_type,
                        theme_title=theme_meta["title"],
                        include_multimedia=req.include_multimedia,
                    )
                )

            async with progress_lock:
                completed_topics += 1
                pct = 15 + int((completed_topics / max(1, total_topics)) * (max_gen_percent - 15))
                await emit(
                    GenerationProgress(
                        status="generating",
                        percent=pct,
                        message=f"Готова тема «{theme_meta['title']}» ({completed_topics}/{total_topics})",
                        completed_topics=completed_topics,
                        total_topics=total_topics,
                        theme_titles=all_theme_titles,
                    )
                )

            return ThemeItem(
                title=theme_meta["title"],
                description=theme_meta["description"],
                questions=questions,
            )

        round_tasks: list[list[asyncio.Task[ThemeItem]]] = []
        for r_idx, round_themes in enumerate(planned_rounds):
            r_num = r_idx + 1
            quotas = _allocate_round_media_quotas(
                round_themes,
                media_per_round=req.media_per_round,
                include_multimedia=req.include_multimedia,
            )
            tasks = [
                asyncio.create_task(
                    generate_one_theme(r_num, t_idx, t_meta, quotas[t_idx])
                )
                for t_idx, t_meta in enumerate(round_themes)
            ]
            round_tasks.append(tasks)

        rounds: list[RoundData] = []
        for r_idx, tasks in enumerate(round_tasks):
            themes = await asyncio.gather(*tasks)
            rounds.append(
                RoundData(
                    round_number=r_idx + 1,
                    multiplier=r_idx + 1,
                    themes=list(themes),
                )
            )

        # Phase 3: Media resolution (Semaphore(6))
        if media_resolver is not None:
            media_questions = [
                q
                for rnd in rounds
                for theme in rnd.themes
                for q in theme.questions
                if q.media_kind != "none"
            ]
            if media_questions:
                await emit(
                    GenerationProgress(
                        status="resolving_media",
                        percent=88,
                        message=f"Подбираем медиафайлы ({len(media_questions)} вопросов)...",
                        completed_topics=total_topics,
                        total_topics=total_topics,
                        theme_titles=all_theme_titles,
                    )
                )
                media_sem = asyncio.Semaphore(6)

                async def resolve_one(question: QuestionItem) -> None:
                    async with media_sem:
                        try:
                            await media_resolver(question)
                        except Exception:
                            # Fallback gracefully to text if media lookup fails
                            question.media_kind = "none"
                            question.media_effect = "normal"
                            question.media_token = None

                await asyncio.gather(*(resolve_one(q) for q in media_questions))

        pack = GamePack(
            pack_id=pack_id,
            title=pack_title,
            language="ru",
            rounds=rounds,
            final_themes=final_themes,
        )

        await emit(
            GenerationProgress(
                status="ready",
                percent=100,
                message="Пак успешно сгенерирован!",
                completed_topics=total_topics,
                total_topics=total_topics,
                theme_titles=all_theme_titles,
            )
        )
        return pack

    except Exception as exc:
        await emit(
            GenerationProgress(
                status="failed",
                percent=0,
                message="Ошибка генерации пака",
                completed_topics=0,
                total_topics=total_topics,
                error=str(exc),
            )
        )
        raise
