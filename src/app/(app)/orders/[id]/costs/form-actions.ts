"use server";

import { redirect } from "next/navigation";
import type { Result } from "@/lib/result";
import { addBillingRecord, addLabor, setCostRate } from "@/server/costs/actions";

// Acciones de los formularios de /orders/[id]/costs: llaman a las acciones de costos y vuelven a la página con el
// resultado en la URL.

type FormName = "labor" | "rate" | "billing";

/** Vuelve a la página con el resultado en la URL: ?saved=<form> o ?error=<code>&form=<form>&f.<campo>=<mensaje>. */
function back(
  orderId: string,
  form: FormName,
  result: Result<unknown>,
  extra?: Record<string, string>,
): never {
  const base = `/orders/${orderId}/costs`;
  if (result.ok) redirect(`${base}?saved=${form}`);
  const query = new URLSearchParams({ error: result.error.code, form, ...extra });
  for (const [field, message] of Object.entries(result.error.fields ?? {}))
    query.set(`f.${field}`, message);
  redirect(`${base}?${query.toString()}`);
}

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");

export async function laborAction(orderId: string, formData: FormData) {
  back(
    orderId,
    "labor",
    await addLabor(orderId, text(formData, "userId"), text(formData, "hours")),
  );
}

export async function rateAction(orderId: string, formData: FormData) {
  const userId = text(formData, "userId");
  const result = await setCostRate(
    userId,
    text(formData, "hourlyCost"),
    text(formData, "currency"),
  );
  back(orderId, "rate", result, { rateUser: userId });
}

export async function billingAction(orderId: string, formData: FormData) {
  const result = await addBillingRecord(
    orderId,
    text(formData, "amount"),
    text(formData, "currency"),
    text(formData, "externalInvoiceRef"),
    text(formData, "billedOn"),
  );
  back(orderId, "billing", result);
}
