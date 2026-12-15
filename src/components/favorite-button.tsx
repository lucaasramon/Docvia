"use client";

import { useOptimistic, useTransition } from "react";
import { Star } from "lucide-react";
import { toggleFavorite } from "@/app/actions/projects";
import { cn } from "@/lib/utils";

export function FavoriteButton({ projectId, isFavorite }: { projectId: string; isFavorite: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(isFavorite);
  const [, startTransition] = useTransition();
  return (
    <button
      type="button"
      title={optimistic ? "Remover dos favoritos" : "Adicionar aos favoritos"}
      onClick={(e) => {
        e.preventDefault();
        startTransition(async () => {
          setOptimistic(!optimistic);
          await toggleFavorite(projectId);
        });
      }}
      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-amber-500"
    >
      <Star className={cn("h-4 w-4", optimistic && "fill-amber-400 text-amber-500")} />
    </button>
  );
}
