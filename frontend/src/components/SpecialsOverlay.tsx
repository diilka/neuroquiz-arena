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
        transition={{ duration: 0.12, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border-2 border-amber-400/65 bg-gradient-to-b from-[#14327d] via-[#0b1d4d] to-[#04091a] p-5 shadow-[0_0_40px_rgba(251,191,36,0.22)] sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-[#081538] text-3xl">
              {cat.secret_topic ? "🎁" : "🐱"}
            </div>
            <div>
              <h2 className="text-2xl font-black tracking-wide text-amber-300 sm:text-3xl">
                {cat.secret_topic ? "СЕКРЕТ С ОТКРЫТОЙ ТЕМОЙ" : "КОТ В МЕШКЕ"}
              </h2>
              {cat.secret_topic && (
                <p className="text-base font-extrabold text-sky-300 sm:text-lg">
                  Тема: {cat.secret_topic}
                </p>
              )}
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border-2 border-sky-400/50 bg-[#04091a] px-4 py-2 font-mono text-lg font-black text-sky-300">
            <Clock className="h-5 w-5 text-amber-300" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        {isGiver ? (
          <div className="space-y-4">
            <p className="text-base font-bold text-blue-100 sm:text-lg">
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
                  className="group flex min-h-[76px] items-center justify-between rounded-2xl border-2 border-sky-400/45 bg-[#081538] px-5 py-4 text-left transition-transform duration-75 hover:border-amber-300 hover:bg-[#102866] active:scale-[0.985]"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="h-4 w-4 rounded-full ring-2 ring-white/30"
                      style={{ backgroundColor: team.color }}
                    />
                    <span className="text-lg font-black text-white sm:text-xl">
                      {team.name}
                    </span>
                  </div>
                  <span className="font-mono text-lg font-black text-amber-300">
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
                className="flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-fuchsia-400/70 bg-fuchsia-500/20 px-6 py-3.5 text-lg font-black text-fuchsia-200 transition-transform duration-75 hover:bg-fuchsia-500/30 active:scale-[0.985]"
              >
                <Gift className="h-6 w-6" />
                Оставить себе!
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-sky-400/35 bg-[#061130] p-6 text-center text-lg font-bold text-blue-100 sm:text-xl">
            Команда{" "}
            <span className="font-black text-amber-300">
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
        transition={{ duration: 0.12, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border-2 border-amber-400/65 bg-gradient-to-b from-[#14327d] via-[#0b1d4d] to-[#04091a] p-5 shadow-2xl sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black text-amber-300 sm:text-3xl">
              ВЫБОР СТОИМОСТИ ВОПРОСА
            </h2>
            {cat.secret_topic && (
              <p className="mt-1 text-base font-extrabold text-sky-300 sm:text-lg">
                Тема: {cat.secret_topic}
              </p>
            )}
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border-2 border-sky-400/50 bg-[#04091a] px-4 py-2 font-mono text-lg font-black text-sky-300">
            <Clock className="h-5 w-5 text-amber-300" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        {isTarget ? (
          <div className="space-y-4">
            <p className="text-base font-bold text-blue-100 sm:text-lg">
              Выберите номинал, за который будете играть:
            </p>
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
              {cat.price_options.map((price) => (
                <button
                  key={price}
                  type="button"
                  onClick={() => onAction({ type: "cat_choose_price", price })}
                  className="flex min-h-[76px] items-center justify-center rounded-2xl border-2 border-amber-400/70 bg-gradient-to-b from-[#0f296b] to-[#081740] font-mono text-3xl font-black text-amber-300 shadow-lg transition-transform duration-75 hover:border-yellow-300 hover:from-[#163994] hover:to-[#0c2059] active:scale-[0.985]"
                >
                  {price}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-sky-400/35 bg-[#061130] p-6 text-center text-lg font-bold text-blue-100 sm:text-xl">
            Команда{" "}
            <span className="font-black text-amber-300">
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
        transition={{ duration: 0.12, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border-2 border-amber-400/65 bg-gradient-to-b from-[#14327d] via-[#0b1d4d] to-[#04091a] p-5 shadow-[0_0_40px_rgba(251,191,36,0.22)] sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-400/50 bg-rose-500/20 text-rose-300">
              <Gavel className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-2xl font-black tracking-wide text-amber-300 sm:text-3xl">
                ВОПРОС-АУКЦИОН
              </h2>
              <p className="text-sm font-bold uppercase tracking-wider text-sky-300">
                Торги за право ответа
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border-2 border-sky-400/50 bg-[#04091a] px-4 py-2 font-mono text-lg font-black text-sky-300">
            <Clock className="h-5 w-5 text-amber-300" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        {/* Current Highest Bid Card */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-amber-400/60 bg-[#061130] p-5 shadow-inner">
          <div>
            <span className="text-xs font-black uppercase tracking-[0.18em] text-sky-300">
              Текущая ставка
            </span>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono text-4xl font-black text-amber-300 sm:text-5xl">
                {auction.current_bid}
              </span>
              {auction.is_all_in && (
                <span className="rounded-full border border-rose-400/60 bg-rose-500/25 px-3 py-1 text-xs font-black text-rose-200">
                  ВА-БАНК!
                </span>
              )}
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs font-black uppercase tracking-[0.18em] text-sky-300">
              Лидирует
            </span>
            <p className="mt-1 text-xl font-black text-white sm:text-2xl">
              {highestTeam?.name ?? "—"}
            </p>
          </div>
        </div>

        {/* Teams Status */}
        <div className="flex flex-wrap gap-2.5">
          {snapshot.teams.map((t) => {
            const passed = auction.passed_team_ids.includes(t.team_id);
            const isTurn = auction.turn_team_id === t.team_id;
            return (
              <span
                key={t.team_id}
                className={`inline-flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-sm font-black ${
                  passed
                    ? "border-blue-950/60 bg-[#04091a]/60 text-blue-300/40 line-through"
                    : isTurn
                      ? "border-amber-300 bg-[#14327d] text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.25)]"
                      : "border-sky-400/35 bg-[#081538] text-white"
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
          <div className="space-y-4 rounded-2xl border-2 border-amber-400/60 bg-[#081538] p-5">
            <p className="text-base font-black text-amber-300 sm:text-lg">
              Ваш ход в торгах! (Минимум: {minBid})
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
                    className="min-h-[52px] rounded-xl border-2 border-amber-400/65 bg-[#102866] px-5 py-2.5 font-mono text-base font-black text-amber-300 transition-transform duration-75 hover:bg-[#17388a] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    +{inc} ({targetAmt})
                  </button>
                );
              })}

              <button
                type="button"
                disabled={!canAllIn}
                onClick={() => submitBid(myScore, true)}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-5 py-2.5 text-base font-black text-white shadow-lg transition-transform duration-75 hover:brightness-110 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Flame className="h-5 w-5" />
                🔥 ВА-БАНК! ({myScore})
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
                className="min-h-[56px] flex-1 rounded-xl border-2 border-sky-400/50 bg-[#04091a] px-4 py-2 font-mono text-xl font-black text-white focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={!isCustomValid}
                onClick={() => submitBid(parsedBid)}
                className="min-h-[56px] rounded-xl bg-emerald-500 px-6 py-2.5 text-base font-black text-[#04091a] transition-transform duration-75 hover:bg-emerald-400 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Поставить
              </button>
              <button
                type="button"
                onClick={() => onAction({ type: "auction_pass" })}
                className="min-h-[56px] rounded-xl border-2 border-sky-400/40 bg-[#0b1d4d] px-6 py-2.5 text-base font-black text-blue-100 transition-transform duration-75 hover:bg-[#14327d] active:scale-[0.985]"
              >
                Пас
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-sky-400/35 bg-[#061130] p-5 text-lg font-bold text-blue-100">
            <Sparkles className="h-5 w-5 text-amber-300" />
            Сейчас торгуется:{" "}
            <span className="font-black text-amber-300">
              {turnTeam?.name ?? "ожидание..."}
            </span>
          </div>
        )}
      </motion.section>
    );
  }

  return null;
}
