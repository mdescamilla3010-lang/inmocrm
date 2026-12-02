/**
 * Wordmark de Capta: Outfit 700, mayúsculas, tracking 0.18em, con el pin de
 * localización sobre la última A (pin: ø 0.21em + triángulo 0.155 × 0.115em).
 */
type Variante = "principal" | "oscura" | "oro";

const COLORES: Record<Variante, { texto: string; pin: string }> = {
  principal: { texto: "text-marca-600", pin: "fill-marca-600" },
  oscura: { texto: "text-white", pin: "fill-white" },
  oro: { texto: "text-tinta", pin: "fill-oro" },
};

export function LogoCapta({
  variante = "principal",
  className = "",
}: {
  variante?: Variante;
  className?: string;
}) {
  const c = COLORES[variante];
  // En la variante oro sólo la última A y el pin van en dorado.
  const ultimaA = variante === "oro" ? "text-oro" : "";
  return (
    <span
      role="img"
      aria-label="Capta"
      className={`inline-flex items-end font-marca leading-none font-bold tracking-[0.18em] uppercase ${c.texto} ${className}`}
    >
      <span aria-hidden="true">CAPT</span>
      <span aria-hidden="true" className={`relative ${ultimaA}`}>
        A
        <svg
          viewBox="0 0 21 27"
          // left: la A carga el tracking (0.18em) a su derecha; el pin se centra en la letra, no en la caja.
          className={`absolute left-[calc(50%-0.09em)] -top-[0.22em] h-[0.27em] w-[0.21em] -translate-x-1/2 ${c.pin}`}
        >
          <circle cx="10.5" cy="10.5" r="10.5" />
          <path d="M2.75 16.5 L18.25 16.5 L10.5 27 Z" />
        </svg>
      </span>
    </span>
  );
}

/** Ícono cuadrado (la "C" de Capta) para espacios chicos. */
export function IconoCapta({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="Capta" className={className}>
      <rect width="64" height="64" rx="16" className="fill-marca-600" />
      <path
        d="M41.2 41.2 A13 13 0 1 1 41.2 22.8"
        fill="none"
        stroke="white"
        strokeWidth="9"
      />
    </svg>
  );
}
