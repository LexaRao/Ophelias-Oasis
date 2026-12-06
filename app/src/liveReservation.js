import { supabase } from "./supabaseClient";
import { nightsBetween, plans } from "./demo/booking";

export async function quoteLiveStay(arrival, departure, plan) {
  const nights = nightsBetween(arrival, departure);
  const { data: rates, error } = await supabase
    .from("base_rates")
    .select("rate_date, base_rate")
    .gte("rate_date", arrival)
    .lt("rate_date", departure)
    .order("rate_date");
  if (error) throw error;
  if (rates.length !== nights)
    throw new Error("Rates are missing for one or more nights.");

  let factor = plans[plan].factor;
  if (plan === "incentive") {
    const { data: bookings, error } = await supabase
      .from("bookings")
      .select("arrival_date, departure_date")
      .lt("arrival_date", departure)
      .gt("departure_date", arrival)
      .in("status", ["pending", "confirmed"]);
    if (error) throw error;

    const reservedNights = bookings.reduce((sum, booking) => {
      const start =
        booking.arrival_date > arrival ? booking.arrival_date : arrival;
      const end =
        booking.departure_date < departure ? booking.departure_date : departure;
      return sum + nightsBetween(start, end);
    }, 0);
    if (reservedNights / (45 * nights) > 0.6) factor = 1;
  }

  const nightlyRates = rates.map(({ rate_date, base_rate }) => ({
    stay_date: rate_date,
    base_rate_at_booking: Number(base_rate),
    nightly_price: Math.round(Number(base_rate) * factor * 100) / 100,
  }));
  const total =
    nightlyRates.reduce(
      (sum, night) => sum + Math.round(night.nightly_price * 100),
      0,
    ) / 100;
  return { nights: nightlyRates, total };
}

export async function saveLiveStay({
  bookingId,
  userId,
  arrival,
  departure,
  plan,
  quote,
}) {
  // A retry after an interrupted save or Stripe redirect uses the same booking.
  const { data: existing, error: lookupError } = await supabase
    .from("bookings")
    .select("id, booking_nights(stay_date)")
    .eq("id", bookingId)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (!existing) {
    const { error } = await supabase.from("bookings").insert({
      id: bookingId,
      user_id: userId,
      arrival_date: arrival,
      departure_date: departure,
      reservation_type: plan,
      status: "pending",
      total_cost: quote.total,
    });
    if (error) throw error;
  }
  if (!existing?.booking_nights.length) {
    const { error } = await supabase
      .from("booking_nights")
      .insert(
        quote.nights.map((night) => ({ ...night, booking_id: bookingId })),
      );
    if (error) throw error;
  }
}
