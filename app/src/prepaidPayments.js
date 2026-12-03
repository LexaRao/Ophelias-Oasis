import { supabase } from "./supabaseClient";

export async function prepaidRequest(action, reservationId) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Please sign in again.");
  const response = await fetch(`http://localhost:5000/api/payments/${action}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify({ reservationId }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to update your reservation.");
  return result;
}
