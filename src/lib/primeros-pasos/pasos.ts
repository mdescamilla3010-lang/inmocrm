/**
 * Asistente de configuración inicial: qué le falta a una inmobiliaria para que
 * Capta trabaje solo. Se calcula de los datos (no hay que marcar nada a mano):
 * cada paso queda hecho en cuanto existe lo que pide.
 */
export type ConteosConfiguracion = {
  usuariosActivos: number;
  zonas: number;
  instruccionesAgente: boolean;
  propiedadesConFotos: number;
  conocimientosActivos: number;
  whatsappConectado: boolean;
  calendariosConectados: number;
  metaConectado: boolean;
  leadsDePortales: number;
};

export type Paso = {
  id: string;
  titulo: string;
  porQue: string;
  href: string;
  accion: string;
  hecho: boolean;
  opcional: boolean;
};

/** Mínimo de propiedades con fotos para que el agente tenga qué recomendar. */
export const MIN_PROPIEDADES = 3;
/** Mínimo de entradas en la base de conocimientos. */
export const MIN_CONOCIMIENTOS = 3;

export function calcularPasos(c: ConteosConfiguracion): Paso[] {
  return [
    {
      id: "equipo",
      titulo: "Invita a tu equipo",
      porQue: "Los leads se reparten entre tus asesores y cada uno recibe sus citas.",
      href: "/configuracion/equipo",
      accion: "Invitar asesores",
      hecho: c.usuariosActivos >= 2,
      opcional: false,
    },
    {
      id: "zonas",
      titulo: "Define tus zonas y cómo repartir leads",
      porQue: "El agente reconoce dónde busca el prospecto y el lead llega al asesor correcto.",
      href: "/configuracion/asignacion",
      accion: "Configurar zonas",
      hecho: c.zonas >= 1,
      opcional: false,
    },
    {
      id: "agente",
      titulo: "Presenta a tu agente",
      porQue: "Su nombre, cómo habla y lo que debe saber de tu inmobiliaria. Revisa también el horario de visitas.",
      href: "/configuracion/agente",
      accion: "Personalizar agente",
      hecho: c.instruccionesAgente,
      opcional: false,
    },
    {
      id: "propiedades",
      titulo: `Carga al menos ${MIN_PROPIEDADES} propiedades con fotos`,
      porQue: "Es lo que el agente recomienda. Con las fotos, Claude escribe la ficha de cada una.",
      href: "/propiedades/nueva",
      accion: "Agregar propiedad",
      hecho: c.propiedadesConFotos >= MIN_PROPIEDADES,
      opcional: false,
    },
    {
      id: "conocimiento",
      titulo: "Llena tu base de conocimientos",
      porQue: `Al menos ${MIN_CONOCIMIENTOS} preguntas frecuentes o políticas (apartado, enganche, mantenimiento) para que el agente no invente.`,
      href: "/configuracion/conocimiento",
      accion: "Agregar preguntas",
      hecho: c.conocimientosActivos >= MIN_CONOCIMIENTOS,
      opcional: false,
    },
    {
      id: "whatsapp",
      titulo: "Conecta tu WhatsApp Business",
      porQue: "Sin WhatsApp el agente no puede contestar ni dar seguimiento.",
      href: "/configuracion/integraciones",
      accion: "Conectar WhatsApp",
      hecho: c.whatsappConectado,
      opcional: false,
    },
    {
      id: "calendario",
      titulo: "Que tus asesores conecten su Google Calendar",
      porQue: "Así el agente agenda sólo en horarios en que de verdad están libres. Cada asesor lo hace desde Mi perfil.",
      href: "/perfil",
      accion: "Conectar mi calendario",
      hecho: c.calendariosConectados >= 1,
      opcional: false,
    },
    {
      id: "meta",
      titulo: "Conecta tus anuncios de Facebook e Instagram",
      porQue: "Los leads de tus anuncios entran solos y el agente les escribe en menos de un minuto.",
      href: "/configuracion/integraciones",
      accion: "Conectar anuncios",
      hecho: c.metaConectado,
      opcional: true,
    },
    {
      id: "portales",
      titulo: "Recibe los leads de Inmuebles24, Lamudi y Vivanuncios",
      porQue: "Cambia en cada portal el correo de contacto por el de Capta y entran solos.",
      href: "/configuracion/integraciones",
      accion: "Ver mi correo de leads",
      hecho: c.leadsDePortales >= 1,
      opcional: true,
    },
  ];
}

/** Avance de los pasos obligatorios; el banner se oculta cuando están todos. */
export function avance(pasos: readonly Paso[]): { hechos: number; total: number; completo: boolean; siguiente: Paso | null } {
  const obligatorios = pasos.filter((p) => !p.opcional);
  const hechos = obligatorios.filter((p) => p.hecho).length;
  return {
    hechos,
    total: obligatorios.length,
    completo: hechos === obligatorios.length,
    siguiente: obligatorios.find((p) => !p.hecho) ?? null,
  };
}
