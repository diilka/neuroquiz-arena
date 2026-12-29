import { useState } from "react";
import { motion } from "framer-motion";
import { Clock, Flame, Gavel, Gift, Sparkles } from "lucide-react";
import type { ClientWsAction, PublicRoomSnapshot } from "../types/game";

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
  const me = snapshot.players.find((p) => p.player_id === snapshot.you_player_id);
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;

  const [customBid, setCustomBid] = useState<{
    key: string;
    value: string;
  } | null>(null);

  const auction = snapshot.auction;
  const cat = snapshot.cat;
  const auctionKey = auction
    ? `${auction.current_bid}:${auction.min_next_bid}`
    : "";

  if (snapshot.phase === "SPECIAL_CAT_ASSIGN" && cat) {
    const giverTeam = snapshot.teams.find(
      (t) => t.team_id === cat.giver_team_id
    );
    const isGiver = myTeam?.team_id === cat.giver_team_id;
    const otherTeams = snapshot.teams.filter(
      (t) => t.team_id !== cat.giver_team_id
    );

    return (
      <motion.section
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="space-y-5 rounded-3xl border border-amber-400/50 bg-gradient-to-b from-[#1a1632] to-[#0f172a] p-5 shadow-[0_0_50px_rgba(245,158,11,0.18)] sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-2xl">
              {cat.secret_topic ? "🎁" : "🐱"}
            </div>
            <div>
              <h2 className="text-xl font-black tracking-wide text-amber-300 sm:text-2xl">
                {cat.secret_topic ? "СЕКРЕТ С ОТКРЫТОЙ ТЕМОЙ" : "КОТ В МЕШКЕ"}
              </h2>
              {cat.secret_topic && (
                <p className="text-sm font-semibold text-fuchsia-300">
                  Тема: {cat.secret_topic}
                </p>
              )}
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-1.5 font-mono text-sm font-bold text-slate-200">
            <Clock className="h-4 w-4 text-amber-400" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        {isGiver ? (
          <div className="space-y-4">
            <p className="text-sm font-medium text-slate-200 sm:text-base">
              Выберите команду, которой достанется этот вопрос:
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                  className="group flex min-h-[68px] items-center justify-between rounded-2xl border border-slate-700 bg-slate-900/80 px-4 py-3 text-left transition hover:border-amber-400 hover:bg-amber-500/10"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="h-4 w-4 rounded-full"
                      style={{ backgroundColor: team.color }}
                    />
                    <span className="text-base font-bold text-white">
                      {team.name}
                    </span>
                  </div>
                  <span className="font-mono text-sm font-bold text-amber-300">
                    {team.score}
                  </span>
                </button>
              ))}
            </div>
            {cat.can_keep_self && (
              <button
                type="button"
                onClick={() =>
                  onAction({
                    type: "cat_assign_target",
                    target_team_id: cat.giver_team_id,
                  })
                }
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border border-fuchsia-400/60 bg-fuchsia-500/20 px-5 py-3 text-base font-black text-fuchsia-200 transition hover:bg-fuchsia-500/30"
              >
                <Gift className="h-5 w-5" />
                Оставить себе!
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-700/60 bg-slate-900/70 p-5 text-center text-sm font-medium text-slate-300 sm:text-base">
            Команда{" "}
            <span className="font-bold text-amber-300">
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
      (t) => t.team_id === cat.target_team_id
    );
    const isTarget = myTeam?.team_id === cat.target_team_id;

    return (
      <motion.section
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="space-y-5 rounded-3xl border border-amber-400/50 bg-gradient-to-b from-[#1a1632] to-[#0f172a] p-5 shadow-2xl sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-amber-300 sm:text-2xl">
              ВЫБОР СТОИМОСТИ ВОПРОСА
            </h2>
            {cat.secret_topic && (
              <p className="text-sm font-semibold text-fuchsia-300">
                Тема: {cat.secret_topic}
              </p>
            )}
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-1.5 font-mono text-sm font-bold text-slate-200">
            <Clock className="h-4 w-4 text-amber-400" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        {isTarget ? (
          <div className="space-y-3">
            <p className="text-sm font-medium text-slate-200">
              Выберите номинал, за который будете играть:
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {cat.price_options.map((price) => (
                <button
                  key={price}
                  type="button"
                  onClick={() => onAction({ type: "cat_choose_price", price })}
                  className="flex min-h-[64px] items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/15 font-mono text-2xl font-black text-amber-300 transition hover:bg-amber-500/30"
                >
                  {price}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-700/60 bg-slate-900/70 p-5 text-center text-sm text-slate-300 sm:text-base">
            Команда{" "}
            <span className="font-bold text-amber-300">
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
      (t) => t.team_id === auction.turn_team_id
    );
    const highestTeam = snapshot.teams.find(
      (t) => t.team_id === auction.highest_bidder_team_id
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
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="space-y-5 rounded-3xl border border-rose-500/50 bg-gradient-to-b from-[#231224] to-[#0f172a] p-5 shadow-[0_0_50px_rgba(244,63,94,0.2)] sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
              <Gavel className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-wide text-rose-300 sm:text-2xl">
                ВОПРОС-АУКЦИОН
              </h2>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Торги за право ответа
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-1.5 font-mono text-sm font-bold text-slate-200">
            <Clock className="h-4 w-4 text-rose-400" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        {/* Current Highest Bid Card */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-400/40 bg-slate-950/70 p-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Текущая ставка
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-3xl font-black text-amber-300 sm:text-4xl">
                {auction.current_bid}
              </span>
              {auction.is_all_in && (
                <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-black text-rose-300">
                  ВА-БАНК!
                </span>
              )}
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Лидирует
            </span>
            <p className="text-base font-extrabold text-white sm:text-lg">
              {highestTeam?.name ?? "—"}
            </p>
          </div>
        </div>

        {/* Teams Status */}
        <div className="flex flex-wrap gap-2">
          {snapshot.teams.map((t) => {
            const passed = auction.passed_team_ids.includes(t.team_id);
            const isTurn = auction.turn_team_id === t.team_id;
            return (
              <span
                key={t.team_id}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  passed
                    ? "border-slate-800 bg-slate-900/40 text-slate-500 line-through"
                    : isTurn
                      ? "border-rose-400 bg-rose-500/20 text-rose-200"
                      : "border-slate-700 bg-slate-800/70 text-slate-200"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: t.color }}
                />
                {t.name} ({t.score})
              </span>
            );
          })}
        </div>

        {isMyTurn ? (
          <div className="space-y-3 rounded-2xl border border-rose-400/40 bg-slate-900/80 p-4">
            <p className="text-sm font-bold text-rose-200">
              Ваш ход в торгах! (Минимум: {minBid})
            </p>

            <div className="flex flex-wrap gap-2.5">
              {[100, 200].map((inc) => {
                const targetAmt = Math.max(minBid, auction.current_bid + inc);
                const disabled = targetAmt > myScore;
                return (
                  <button
                    key={inc}
                    type="button"
                    disabled={disabled}
                    onClick={() => submitBid(targetAmt)}
                    className="min-h-[44px] rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 font-mono text-sm font-black text-amber-300 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    +{inc} ({targetAmt})
                  </button>
                );
              })}

              <button
                type="button"
                disabled={!canAllIn}
                onClick={() => submitBid(myScore, true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 px-4 py-2 text-sm font-black text-white shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Flame className="h-4 w-4" />
                🔥 ВА-БАНК! ({myScore})
              </button>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="number"
                min={minBid}
                max={Math.max(minBid, myScore)}
                step={50}
                value={activeBidStr}
                onChange={(e) =>
                  setCustomBid({ key: auctionKey, value: e.target.value })
                }
                className="min-h-[44px] flex-1 rounded-xl border border-slate-700 bg-[#070b19] px-3.5 py-2 font-mono text-base font-bold text-white focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={!isCustomValid}
                onClick={() => submitBid(parsedBid)}
                className="min-h-[44px] rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Поставить
              </button>
              <button
                type="button"
                onClick={() => onAction({ type: "auction_pass" })}
                className="min-h-[44px] rounded-xl border border-slate-600 bg-slate-800 px-5 py-2 text-sm font-bold text-slate-200 transition hover:bg-slate-700"
              >
                Пас
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-700/60 bg-slate-900/70 p-4 text-sm font-medium text-slate-300">
            <Sparkles className="h-4 w-4 text-rose-400" />
            Сейчас торгуется:{" "}
            <span className="font-bold text-white">
              {turnTeam?.name ?? "ожидание..."}
            </span>
          </div>
        )}
      </motion.section>
    );
  }

  return null;
}
