"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Franja arriba del panel mientras al dueño le falten pasos de configuración. */
export function AvisoPrimerosPasos({ hechos, total, siguiente }: { hechos: number; total: number; siguiente: string }) {
  const pathname = usePathname();
  if (pathname === "/primeros-pasos") return null;
  return (
    <Link
      href="/primeros-pasos"
      className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-marca-200 bg-marca-50 px-4 py-3 text-sm hover:border-marca-300"
    >
      <span className="font-semibold text-marca-800">
        Configura Capta: {hechos} de {total} pasos
      </span>
      <span className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-white" aria-hidden="true">
        <span className="block h-full rounded-full bg-marca-600" style={{ width: `${Math.round((hechos / total) * 100)}%` }} />
      </span>
      <span className="text-slate-700">
        Sigue: <span className="font-medium text-slate-900">{siguiente}</span> →
      </span>
    </Link>
  );
}
