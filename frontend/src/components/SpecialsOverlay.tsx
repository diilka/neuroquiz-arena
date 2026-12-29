import { useState } from "react";
import { motion } from "framer-motion";
import { Clock, Flame, Gavel, Gift, Sparkles } from "lucide-react";
import type { ClientWsAction, PublicRoomSnapshot } from "../types/game";
import {
  GsapScoreCounter,
  ShinyText,
  SpotlightCard,
  StarBorder,
} from "./reactbits";

export interface SpecialsOverlayProps {
  snapshot: PublicRoomSnapshot;
  remainingSec: number;
  onAction: (a: ClientWsAction) => void;
}

export function SpecialsOverlay({
  snapshot,
  remainingSec,
  onAction,
}: SpecialsOverlayProps) {
  const [customBid, setCustomBid] = useState<{
    key: string;
    value: string;
  } | null>(null);

  const me = snapshot.players.find(
    (p) => p.player_id === snapshot.you_player_id,
  );
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;

  const auction = snapshot.auction;
  const cat = snapshot.cat;
  const auctionKey = auction
    ? `${auction.current_bid}:${auction.min_next_bid}`
    : "";
  const ceilRemaining = Math.max(0, Math.ceil(remainingSec));

  if (snapshot.phase === "SPECIAL_CAT_ASSIGN" && cat) {
    const giverTeam = snapshot.teams.find(
      (t) => t.team_id === cat.giver_team_id,
    );
    const isGiver = myTeam?.team_id === cat.giver_team_id;
    const otherTeams = snapshot.teams.filter(
      (t) => t.team_id !== cat.giver_team_id,
    );

    return (
      <motion.section
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.14, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border border-[#F5B841]/45 bg-[#0B101E]/95 p-5 shadow-2xl backdrop-blur-md sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F5B841]/40 bg-[#10172A] text-3xl">
              {cat.secret_topic ? "🎁" : "🐱"}
            </div>
            <div>
              <h2 className="typo-title text-[#F5B841] sm:text-3xl">
                <ShinyText
                  text={
                    cat.secret_topic
                      ? "СЕКРЕТ С ОТКРЫТОЙ ТЕМОЙ"
                      : "КОТ В МЕШКЕ"
                  }
                  speed={4}
                />
              </h2>
              {cat.secret_topic && (
                <p className="mt-1 text-base font-bold text-[#3B82F6] sm:text-lg">
                  Тема: {cat.secret_topic}
                </p>
              )}
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#10172A] px-4 py-2 font-mono text-lg font-extrabold tabular-nums text-slate-100">
            <Clock className="h-5 w-5 text-[#F5B841]" />
            {ceilRemaining}с
          </div>
        </div>

        {isGiver ? (
          <div className="space-y-4">
            <p className="text-base font-semibold text-slate-200 sm:text-lg">
              Выберите команду, которой достанется этот вопрос:
            </p>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {otherTeams.map((team) => (
                <button
                  key={team.team_id}
                  type="button"
                  onClick={() =>
                    onAction({
                      type: "cat_assign_target",
                      target_team_id: team.team_id,
                    })
                  }
                  className="group text-left transition-transform duration-100 hover:-translate-y-0.5 active:scale-[0.985]"
                >
                  <SpotlightCard
                    spotlightColor="rgba(245, 184, 65, 0.16)"
                    borderColor="rgba(245, 184, 65, 0.5)"
                    className="min-h-[76px] bg-[#10172A] px-5 py-4"
                  >
                    <div className="flex h-full items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="h-3.5 w-3.5 rounded-full ring-2 ring-white/25"
                          style={{ backgroundColor: team.color }}
                        />
                        <span className="typo-title text-white">
                          {team.name}
                        </span>
                      </div>
                      <GsapScoreCounter
                        value={team.score}
                        className="font-mono text-lg font-extrabold text-[#F5B841]"
                      />
                    </div>
                  </SpotlightCard>
                </button>
              ))}
            </div>
            {cat.can_keep_self && (
              <StarBorder active color="#F5B841" className="w-full">
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      type: "cat_assign_target",
                      target_team_id: cat.giver_team_id,
                    })
                  }
                  className="flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-[calc(1rem-1px)] bg-[#10172A] px-6 py-3.5 text-lg font-extrabold text-[#F5B841] transition hover:bg-[#162038] active:scale-[0.985]"
                >
                  <Gift className="h-5 w-5" />
                  Оставить себе!
                </button>
              </StarBorder>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-[#10172A] p-6 text-center text-lg font-semibold text-slate-200 sm:text-xl">
            Команда{" "}
            <span className="font-extrabold text-[#F5B841]">
              {giverTeam?.name ?? "игрок"}
            </span>{" "}
            решает, кому подкинуть вопрос...
          </div>
        )}
      </motion.section>
    );
  }

  if (snapshot.phase === "SPECIAL_CAT_PRICE" && cat) {
    const targetTeam = snapshot.teams.find(
      (t) => t.team_id === cat.target_team_id,
    );
    const isTarget = myTeam?.team_id === cat.target_team_id;

    return (
      <motion.section
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.14, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border border-[#F5B841]/45 bg-[#0B101E]/95 p-5 shadow-2xl backdrop-blur-md sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="typo-title text-[#F5B841] sm:text-3xl">
              <ShinyText text="ВЫБОР СТОИМОСТИ ВОПРОСА" speed={4} />
            </h2>
            {cat.secret_topic && (
              <p className="mt-1 text-base font-bold text-[#3B82F6] sm:text-lg">
                Тема: {cat.secret_topic}
              </p>
            )}
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#10172A] px-4 py-2 font-mono text-lg font-extrabold tabular-nums text-slate-100">
            <Clock className="h-5 w-5 text-[#F5B841]" />
            {ceilRemaining}с
          </div>
        </div>

        {isTarget ? (
          <div className="space-y-4">
            <p className="text-base font-semibold text-slate-200 sm:text-lg">
              Выберите номинал, за который будете играть:
            </p>
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
              {cat.price_options.map((price) => (
                <button
                  key={price}
                  type="button"
                  onClick={() => onAction({ type: "cat_choose_price", price })}
                  className="transition-transform duration-100 hover:-translate-y-0.5 active:scale-[0.985]"
                >
                  <SpotlightCard
                    spotlightColor="rgba(245, 184, 65, 0.2)"
                    borderColor="rgba(245, 184, 65, 0.55)"
                    className="min-h-[82px] bg-[#10172A]"
                  >
                    <div className="flex h-full items-center justify-center">
                      <span className="typo-board-price text-[#F5B841]">
                        {price}
                      </span>
                    </div>
                  </SpotlightCard>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-[#10172A] p-6 text-center text-lg font-semibold text-slate-200 sm:text-xl">
            Команда{" "}
            <span className="font-extrabold text-[#F5B841]">
              {targetTeam?.name ?? ""}
            </span>{" "}
            выбирает стоимость вопроса...
          </div>
        )}
      </motion.section>
    );
  }

  if (snapshot.phase === "SPECIAL_AUCTION_BID" && auction) {
    const turnTeam = snapshot.teams.find(
      (t) => t.team_id === auction.turn_team_id,
    );
    const highestTeam = snapshot.teams.find(
      (t) => t.team_id === auction.highest_bidder_team_id,
    );
    const isMyTurn =
      Boolean(myTeam) &&
      myTeam?.team_id === auction.turn_team_id &&
      !auction.passed_team_ids.includes(myTeam?.team_id ?? "");

    const myScore = myTeam?.score ?? 0;
    const minBid = auction.min_next_bid;
    const canAllIn = myScore > auction.current_bid;
    const activeBidStr =
      customBid && customBid.key === auctionKey
        ? customBid.value
        : String(minBid);
    const parsedBid = Number.parseInt(activeBidStr, 10);
    const isCustomValid =
      !Number.isNaN(parsedBid) && parsedBid >= minBid && parsedBid <= myScore;

    const submitBid = (amount: number, isAllIn = false) => {
      onAction({ type: "auction_bid", amount, is_all_in: isAllIn });
    };

    return (
      <motion.section
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.14, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border border-[#F5B841]/45 bg-[#0B101E]/95 p-5 shadow-2xl backdrop-blur-md sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F43F5E]/40 bg-[#F43F5E]/15 text-[#F43F5E]">
              <Gavel className="h-7 w-7" />
            </div>
            <div>
              <h2 className="typo-title text-[#F5B841] sm:text-3xl">
                <ShinyText text="ВОПРОС-АУКЦИОН" speed={4} />
              </h2>
              <p className="typo-label mt-0.5 text-[#3B82F6]">
                Торги за право ответа
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#10172A] px-4 py-2 font-mono text-lg font-extrabold tabular-nums text-slate-100">
            <Clock className="h-5 w-5 text-[#F5B841]" />
            {ceilRemaining}с
          </div>
        </div>

        {/* Current Highest Bid Card */}
        <SpotlightCard
          spotlightColor="rgba(245, 184, 65, 0.14)"
          borderColor="rgba(245, 184, 65, 0.45)"
          className="bg-[#10172A] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="typo-label text-slate-400">Текущая ставка</span>
              <div className="mt-1 flex items-baseline gap-3">
                <GsapScoreCounter
                  value={auction.current_bid}
                  className="typo-display font-mono text-[#F5B841]"
                />
                {auction.is_all_in && (
                  <span className="typo-label rounded-full border border-[#F43F5E]/50 bg-[#F43F5E]/20 px-3 py-1 text-[#F43F5E]">
                    ВА-БАНК!
                  </span>
                )}
              </div>
            </div>

            <div className="text-right">
              <span className="typo-label text-slate-400">Лидирует</span>
              <p className="typo-title mt-1 text-white sm:text-2xl">
                {highestTeam?.name ?? "—"}
              </p>
            </div>
          </div>
        </SpotlightCard>

        {/* Teams Status */}
        <div className="flex flex-wrap gap-2.5">
          {snapshot.teams.map((t) => {
            const passed = auction.passed_team_ids.includes(t.team_id);
            const isTurn = auction.turn_team_id === t.team_id;
            return (
              <span
                key={t.team_id}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-bold tabular-nums ${
                  passed
                    ? "border-white/[0.04] bg-[#070A13]/60 text-slate-500 line-through"
                    : isTurn
                      ? "border-[#F5B841] bg-[#10172A] text-[#F5B841] shadow-[0_0_16px_rgba(245,184,65,0.2)]"
                      : "border-white/[0.08] bg-[#10172A] text-slate-200"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: t.color }}
                />
                {t.name} ({t.score})
              </span>
            );
          })}
        </div>

        {isMyTurn ? (
          <StarBorder active color="#F5B841" className="w-full">
            <div className="space-y-4 rounded-[calc(1rem-1px)] bg-[#10172A] p-5">
              <p className="typo-title text-[#F5B841]">
                Ваш ход в торгах! (Минимум:{" "}
                <span className="font-mono tabular-nums">{minBid}</span>)
              </p>

              <div className="flex flex-wrap gap-3">
                {[100, 200].map((inc) => {
                  const targetAmt = Math.max(minBid, auction.current_bid + inc);
                  const disabled = targetAmt > myScore;
                  return (
                    <button
                      key={inc}
                      type="button"
                      disabled={disabled}
                      onClick={() => submitBid(targetAmt)}
                      className="min-h-[50px] rounded-xl border border-[#F5B841]/45 bg-[#0B101E] px-5 py-2.5 font-mono text-base font-extrabold tabular-nums text-[#F5B841] transition hover:bg-[#162038] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +{inc} ({targetAmt})
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={!canAllIn}
                  onClick={() => submitBid(myScore, true)}
                  className="inline-flex min-h-[50px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#F43F5E] to-[#F5B841] px-5 py-2.5 text-base font-extrabold text-white transition hover:brightness-110 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Flame className="h-5 w-5" />
                  ВА-БАНК! ({myScore})
                </button>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="number"
                  min={minBid}
                  max={Math.max(minBid, myScore)}
                  step={50}
                  value={activeBidStr}
                  onChange={(e) =>
                    setCustomBid({ key: auctionKey, value: e.target.value })
                  }
                  className="min-h-[54px] flex-1 rounded-xl border border-white/[0.12] bg-[#05070E] px-4 py-2 font-mono text-xl font-extrabold tabular-nums text-white focus:border-[#F5B841] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!isCustomValid}
                  onClick={() => submitBid(parsedBid)}
                  className="min-h-[54px] rounded-xl bg-[#10B981] px-6 py-2.5 text-base font-extrabold text-[#05070E] transition hover:brightness-110 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Поставить
                </button>
                <button
                  type="button"
                  onClick={() => onAction({ type: "auction_pass" })}
                  className="min-h-[54px] rounded-xl border border-white/[0.12] bg-[#0B101E] px-6 py-2.5 text-base font-bold text-slate-200 transition hover:bg-[#162038] active:scale-[0.985]"
                >
                  Пас
                </button>
              </div>
            </div>
          </StarBorder>
        ) : (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-white/[0.08] bg-[#10172A] p-5 text-lg font-semibold text-slate-200">
            <Sparkles className="h-5 w-5 text-[#F5B841]" />
            Сейчас торгуется:{" "}
            <span className="font-extrabold text-[#F5B841]">
              {turnTeam?.name ?? "ожидание..."}
            </span>
          </div>
        )}
      </motion.section>
    );
  }

  return null;
}
