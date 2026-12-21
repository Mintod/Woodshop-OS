"use client";
import { useOptimistic, useState, useTransition } from "react";
import { LEVELS } from "@/lib/trainingLevels";
import { changeLevel } from "./actions";

/** One cell: tap it and pick a level. Saves right away. */
export function LevelSelect({ skillId, userId, level, wants, label, wide }: { skillId: string; userId: string; level: number; wants: boolean; label: string; wide?: boolean }) {
  const [shown, setShown] = useOptimistic(level);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={shown}
        onChange={(e) => {
          const next = Number(e.target.value);
          setFailed(false);
          start(async () => {
            setShown(next);
            try {
              await changeLevel(skillId, userId, next);
            } catch {
              setFailed(true);
            }
          });
        }}
        className={`min-h-[48px] cursor-pointer appearance-none rounded-lg border border-slate-200 px-2 text-center font-semibold ${wide ? "w-52" : "w-full"} ${LEVELS[shown].cls} ${shown ? "" : "font-normal"} ${pending ? "opacity-60" : ""} ${failed ? "ring-2 ring-hold" : ""}`}
      >
        {LEVELS.map((l) => (
          <option key={l.level} value={l.level} className="bg-white text-slate-900">
            {wide ? l.label : `${l.icon} ${l.label}`}
          </option>
        ))}
      </select>
      {wants && (
        <span title="Wants to learn this" className="pointer-events-none absolute -right-1 -top-1 text-lg leading-none">
          🙋<span className="sr-only">Wants to learn this</span>
        </span>
      )}
      {failed && <span role="alert" className="block text-xs text-hold">Not saved, try again</span>}
    </div>
  );
}
