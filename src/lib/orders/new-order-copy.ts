import { defineCopy } from "@/i18n/locale";

/** Textos de /orders/new y sus componentes (scope-picker, order-fields, equipment-picker, crew-picker). */
export const newOrderCopy = defineCopy({
  es: {
    eyebrow: "ÓRDENES",
    title: "Nueva orden de trabajo.",
    lead: "Elija el cliente y la sede; luego los equipos de la visita y la cuadrilla.",
    submit: "Crear orden",
    noSafety:
      "No hay un procedimiento de seguridad aprobado y utilizable para este tipo de equipo.",
    otherSite: "Todos los equipos deben ser de la sede elegida.",
    scope: {
      client: "Cliente",
      site: "Sede",
      chooseClient: "Elija un cliente",
      chooseSite: "Elija una sede",
      next: "Continuar",
      noSites: "Este cliente no tiene sedes activas.",
    },
    fields: {
      kind: "Tipo de orden",
      preventive: "Preventiva",
      corrective: "Correctiva",
      priority: "Prioridad",
      priorities: { low: "Baja", medium: "Media", high: "Alta", urgent: "Urgente" },
      scheduledAt: "Fecha y hora programadas",
      reason: "Motivo",
      reasonHint: "Obligatorio en órdenes correctivas.",
    },
    equipment: {
      title: "Equipos de la visita",
      template: "Plantilla de checklist",
      noTemplate: "Sin checklist",
      empty: "Esta sede no tiene equipos activos.",
    },
    crew: {
      title: "Cuadrilla",
      inCrew: "En la cuadrilla",
      lead: "Líder",
      noLead: "Sin líder por ahora",
      empty: "No hay personas internas activas.",
    },
  },
  en: {
    eyebrow: "ORDERS",
    title: "New work order.",
    lead: "Choose the client and site; then the equipment for the visit and the crew.",
    submit: "Create order",
    noSafety: "There is no approved and usable safety procedure for this equipment type.",
    otherSite: "All equipment must belong to the selected site.",
    scope: {
      client: "Client",
      site: "Site",
      chooseClient: "Choose a client",
      chooseSite: "Choose a site",
      next: "Continue",
      noSites: "This client has no active sites.",
    },
    fields: {
      kind: "Order type",
      preventive: "Preventive",
      corrective: "Corrective",
      priority: "Priority",
      priorities: { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" },
      scheduledAt: "Scheduled date and time",
      reason: "Reason",
      reasonHint: "Required for corrective orders.",
    },
    equipment: {
      title: "Equipment for the visit",
      template: "Checklist template",
      noTemplate: "No checklist",
      empty: "This site has no active equipment.",
    },
    crew: {
      title: "Crew",
      inCrew: "In the crew",
      lead: "Lead",
      noLead: "No lead for now",
      empty: "There are no active internal people.",
    },
  },
});
