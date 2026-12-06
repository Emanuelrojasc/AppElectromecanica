// Helpers compartidos de los specs E2E. Se importan con ruta relativa: import { login, USERS } from "./helpers";
// Leen NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY de .env.local,
// que playwright.config.ts carga antes de correr los specs. Las fábricas de órdenes crean el estado por la
// API de Supabase actuando como los usuarios sembrados (RLS activa), igual que lo haría la interfaz.
import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const DEMO_PASSWORD = "Mmi-Demo-2026!";

export type SeedUser = { id: string; email: string };

export const USERS = {
  platform: { id: "00000000-0000-4000-8000-00000000f001", email: "plataforma@mmi.test" },
  admin: { id: "00000000-0000-4000-8000-00000000a001", email: "admin@demo.mmi.test" },
  leader: { id: "00000000-0000-4000-8000-00000000a002", email: "lider@demo.mmi.test" },
  control: { id: "00000000-0000-4000-8000-00000000a003", email: "control@demo.mmi.test" },
  tech1: { id: "00000000-0000-4000-8000-00000000a004", email: "tecnico1@demo.mmi.test" },
  tech2: { id: "00000000-0000-4000-8000-00000000a005", email: "tecnico2@demo.mmi.test" },
  adminB: { id: "00000000-0000-4000-8000-00000000b001", email: "admin@otra.mmi.test" },
  clientManager: {
    id: "00000000-0000-4000-8000-00000000c001",
    email: "cliente.jefe@demo.mmi.test",
  },
  clientResponsible: {
    id: "00000000-0000-4000-8000-00000000c002",
    email: "cliente.resp@demo.mmi.test",
  },
  client2Manager: {
    id: "00000000-0000-4000-8000-00000000c003",
    email: "cliente2.jefe@demo.mmi.test",
  },
} satisfies Record<string, SeedUser>;

export const ORG_A = "aaaaaaaa-0000-4000-8000-000000000001";
export const ORG_B = "bbbbbbbb-0000-4000-8000-000000000002";
export const CLIENT_1 = "cccccccc-0000-4000-8000-000000000001";
export const CLIENT_2 = "cccccccc-0000-4000-8000-000000000002";
export const CLIENT_B = "cccccccc-0000-4000-8000-000000000003";
export const SITE_1 = "dddddddd-0000-4000-8000-000000000001";
export const SITE_2 = "dddddddd-0000-4000-8000-000000000002";
export const SITE_B = "dddddddd-0000-4000-8000-000000000003";
export const EQUIPMENT = {
  TR001: "eeeeeeee-0000-4000-8000-000000000001",
  TR002: "eeeeeeee-0000-4000-8000-000000000002",
  TR003: "eeeeeeee-0000-4000-8000-000000000003",
  UPS001: "eeeeeeee-0000-4000-8000-000000000004",
  TRB001: "eeeeeeee-0000-4000-8000-000000000005",
} as const;

export type CreatedOrder = { id: string; number: string };
export type CreatedQuote = { id: string; number: string; orderId: string };

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta ${name}: ejecute \`pnpm db:env\` para escribir .env.local.`);
  }
  return value;
}

function emailOf(user: SeedUser | string): string {
  return typeof user === "string" ? user : user.email;
}

function randomIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  if (result.data === null) throw new Error(`${what}: sin datos`);
  return result.data;
}

/** Fecha de hoy (más `days`) en America/Costa_Rica, formato AAAA-MM-DD. */
export function crDate(days = 0): string {
  const date = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(date);
}

/**
 * Inicia sesión por la interfaz. Envía un x-forwarded-for distinto en cada llamada para que el rate limit
 * del login (10 intentos por minuto por IP + correo, paso 68) nunca se comparta entre specs.
 */
export async function login(page: Page, user: SeedUser | string): Promise<void> {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(emailOf(user));
  await page.getByLabel("Contraseña").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/login(\?|$)/);
}

/** Cliente con la service role: ignora RLS. Solo para preparar datos o verificar efectos. */
export function supabaseAdmin(): SupabaseClient {
  return createClient(
    requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

/** Cliente con la sesión de un usuario sembrado: RLS activa, como en la app. */
export async function supabaseAs(user: SeedUser | string): Promise<SupabaseClient> {
  const client = createClient(
    requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requiredEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { error } = await client.auth.signInWithPassword({
    email: emailOf(user),
    password: DEMO_PASSWORD,
  });
  if (error) throw new Error(`No se pudo iniciar sesión como ${emailOf(user)}: ${error.message}`);
  return client;
}

async function activeTemplateFor(equipmentId: string): Promise<string> {
  const admin = supabaseAdmin();
  const equipment = unwrap(
    await admin.from("equipment").select("equipment_type_id").eq("id", equipmentId).single(),
    "equipo",
  ) as { equipment_type_id: string };
  const template = unwrap(
    await admin
      .from("maintenance_templates")
      .select("id")
      .eq("equipment_type_id", equipment.equipment_type_id)
      .eq("status", "active")
      .limit(1)
      .single(),
    "plantilla activa",
  ) as { id: string };
  return template.id;
}

async function siteOf(equipmentId: string): Promise<{ client_id: string; site_id: string }> {
  return unwrap(
    await supabaseAdmin()
      .from("equipment")
      .select("client_id, site_id")
      .eq("id", equipmentId)
      .single(),
    "sede del equipo",
  ) as { client_id: string; site_id: string };
}

async function readOrder(orderId: string): Promise<CreatedOrder & { status: string }> {
  return unwrap(
    await supabaseAdmin()
      .from("work_orders")
      .select("id, number, status")
      .eq("id", orderId)
      .single(),
    "orden",
  ) as CreatedOrder & { status: string };
}

/** Cambia el estado de una orden actuando como `user` (pasa por el trigger de la máquina de estados). */
export async function transition(orderId: string, to: string, user: SeedUser): Promise<void> {
  const client = await supabaseAs(user);
  const result = await client
    .from("work_orders")
    .update({ status: to })
    .eq("id", orderId)
    .select("id");
  const rows = unwrap(result, `transición a ${to}`) as unknown[];
  if (rows.length !== 1)
    throw new Error(`transición a ${to}: la orden no es visible para ${user.email}`);
}

type OrderOptions = {
  lead?: SeedUser;
  crew?: SeedUser[];
  equipmentIds?: string[];
};

async function createOrder(kind: "preventive" | "corrective", options: OrderOptions) {
  const lead = options.lead ?? USERS.tech1;
  const crew = options.crew ?? [];
  const equipmentIds = options.equipmentIds ?? [
    kind === "preventive" ? EQUIPMENT.TR001 : EQUIPMENT.TR002,
  ];
  const { client_id, site_id } = await siteOf(equipmentIds[0] ?? EQUIPMENT.TR001);
  const templateIds: Record<string, string> = {};
  for (const equipmentId of equipmentIds) {
    templateIds[equipmentId] = await activeTemplateFor(equipmentId);
  }
  const assignments = [
    { user_id: lead.id, is_lead: true },
    ...crew
      .filter((member) => member.id !== lead.id)
      .map((member) => ({ user_id: member.id, is_lead: false })),
  ];
  const leader = await supabaseAs(USERS.leader);
  const id = unwrap(
    await leader.rpc("create_work_order", {
      p: {
        kind,
        client_id,
        site_id,
        priority: "medium",
        reason: kind === "corrective" ? `Falla de prueba E2E ${randomUUID().slice(0, 8)}` : null,
        scheduled_at:
          kind === "preventive" ? new Date(Date.now() + 86_400_000).toISOString() : null,
        fault_report_id: null,
        equipment_ids: equipmentIds,
        template_ids: templateIds,
        assignments,
      },
    }),
    "create_work_order",
  ) as string;
  return readOrder(id);
}

/** Orden preventiva en "Programada". Por defecto: TR-001, técnico 1 como líder asignado, sin cuadrilla. */
export async function createPreventiveOrder(options: OrderOptions = {}): Promise<CreatedOrder> {
  const order = await createOrder("preventive", options);
  return { id: order.id, number: order.number };
}

/** Orden correctiva en "Esperando aprobación". Por defecto: TR-002, técnico 1 como líder asignado. */
export async function createCorrectiveOrder(options: OrderOptions = {}): Promise<CreatedOrder> {
  const order = await createOrder("corrective", options);
  await transition(order.id, "awaiting_approval", USERS.leader);
  return { id: order.id, number: order.number };
}

/** Responde todos los pasos de seguridad como técnico 1. */
async function answerSafety(orderId: string): Promise<void> {
  const tech = await supabaseAs(USERS.tech1);
  const steps = unwrap(
    await tech
      .from("work_order_safety_steps")
      .select("id, organization_id, requires_evidence")
      .eq("work_order_id", orderId),
    "pasos de seguridad",
  ) as { id: string; organization_id: string; requires_evidence: boolean }[];
  for (const step of steps) {
    const { error } = await tech.from("work_order_safety_results").insert({
      organization_id: step.organization_id,
      work_order_id: orderId,
      safety_step_id: step.id,
      response: "confirmado",
      evidence_path: step.requires_evidence
        ? `${step.organization_id}/${orderId}/safety-${step.id}.jpg`
        : null,
    });
    if (error) throw new Error(`respuesta de seguridad: ${error.message}`);
  }
}

/** Preventiva iniciada: seguridad respondida y estado "En progreso", como técnico 1. */
export async function startedOrder(options: OrderOptions = {}): Promise<CreatedOrder> {
  const order = await createPreventiveOrder(options);
  await answerSafety(order.id);
  await transition(order.id, "in_progress", USERS.tech1);
  return order;
}

type ChecklistStep = {
  id: string;
  organization_id: string;
  work_order_equipment_id: string;
  cp_data_type: "number" | "boolean" | "text" | "option" | "photo";
  cp_min: number | null;
  cp_max: number | null;
  cp_options: unknown;
  is_required: boolean;
  requires_photo: boolean;
};

function valueFor(step: ChecklistStep): Record<string, unknown> {
  switch (step.cp_data_type) {
    case "number": {
      const min = step.cp_min === null ? null : Number(step.cp_min);
      const max = step.cp_max === null ? null : Number(step.cp_max);
      if (min !== null && max !== null) return { value_number: (min + max) / 2 };
      if (min !== null) return { value_number: min * 2 };
      if (max !== null) return { value_number: max / 2 };
      return { value_number: 1 };
    }
    case "boolean":
      return { value_boolean: true };
    case "option":
      return {
        value_text: Array.isArray(step.cp_options) ? String(step.cp_options[0]) : "ok",
      };
    default:
      return { value_text: "OK" };
  }
}

/**
 * Completa, como técnico 1, todos los pasos obligatorios del checklist que aún no tienen resultado (valores
 * dentro de rango) y una fila de foto por cada paso con foto requerida que aún no la tenga.
 */
export async function fillRequiredResults(orderId: string): Promise<void> {
  const tech = await supabaseAs(USERS.tech1);
  const steps = unwrap(
    await tech
      .from("work_order_checklist_steps")
      .select(
        "id, organization_id, work_order_equipment_id, cp_data_type, cp_min, cp_max, cp_options, is_required, requires_photo",
      )
      .eq("work_order_id", orderId),
    "pasos del checklist",
  ) as ChecklistStep[];
  const answered = new Set(
    (
      unwrap(
        await tech.from("work_order_results").select("step_id").eq("work_order_id", orderId),
        "resultados",
      ) as { step_id: string }[]
    ).map((row) => row.step_id),
  );
  const photographed = new Set(
    (
      unwrap(
        await tech.from("work_order_photos").select("step_id").eq("work_order_id", orderId),
        "fotos",
      ) as { step_id: string | null }[]
    ).map((row) => row.step_id),
  );

  for (const step of steps) {
    if (step.is_required && !answered.has(step.id)) {
      const { error } = await tech.from("work_order_results").insert({
        organization_id: step.organization_id,
        work_order_id: orderId,
        step_id: step.id,
        ...valueFor(step),
      });
      if (error) throw new Error(`resultado del paso ${step.id}: ${error.message}`);
    }
    if (step.requires_photo && !photographed.has(step.id)) {
      const { error } = await tech.from("work_order_photos").insert({
        organization_id: step.organization_id,
        work_order_id: orderId,
        work_order_equipment_id: step.work_order_equipment_id,
        step_id: step.id,
        storage_path: `${step.organization_id}/${orderId}/${randomUUID()}.jpg`,
        moment: "during",
        latitude: 9.9281,
        longitude: -84.0907,
        accuracy_m: 20,
        gps_status: "ok",
      });
      if (error) throw new Error(`foto del paso ${step.id}: ${error.message}`);
    }
  }
}

/** Preventiva "Finalizada" por técnico 1 (seguridad, checklist y fotos completos). */
export async function completedOrder(options: OrderOptions = {}): Promise<CreatedOrder> {
  const order = await startedOrder(options);
  await fillRequiredResults(order.id);
  await transition(order.id, "completed", USERS.tech1);
  return order;
}

/** Preventiva del cliente 1 "Recibida": recepción remota aceptada por cliente.resp. */
export async function acceptedOrder(options: OrderOptions = {}): Promise<CreatedOrder> {
  const order = await completedOrder(options);
  await transition(order.id, "pending_acceptance", USERS.tech1);
  const client = await supabaseAs(USERS.clientResponsible);
  const { error } = await client.rpc("record_reception", {
    p_order: order.id,
    p_decision: "accepted",
    p_comment: null,
    p_signature_path: null,
  });
  if (error) throw new Error(`record_reception: ${error.message}`);
  return order;
}

/**
 * Cotización "Enviada" al cliente 1, enlazada a una correctiva en "Esperando aprobación": un ítem de mano de
 * obra 1 × 1000, vigente 15 días. La crea y la envía el líder A.
 */
export async function sentQuote(): Promise<CreatedQuote> {
  const order = await createCorrectiveOrder();
  const leader = await supabaseAs(USERS.leader);
  const quote = unwrap(
    await leader
      .from("quotes")
      .insert({
        organization_id: ORG_A,
        client_id: CLIENT_1,
        work_order_id: order.id,
        description: `Reparación de prueba E2E ${randomUUID().slice(0, 8)}`,
        currency: "CRC",
        valid_until: crDate(15),
      })
      .select("id, number")
      .single(),
    "cotización",
  ) as { id: string; number: string };
  const item = await leader.from("quote_items").insert({
    organization_id: ORG_A,
    quote_id: quote.id,
    kind: "labor",
    description: "Mano de obra",
    quantity: 1,
    unit_price: 1000,
    is_tax_exempt: false,
  });
  if (item.error) throw new Error(`ítem de cotización: ${item.error.message}`);
  const sent = await leader
    .from("quotes")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("id", quote.id);
  if (sent.error) throw new Error(`envío de cotización: ${sent.error.message}`);
  return { id: quote.id, number: quote.number, orderId: order.id };
}
