import express from "express";
import stripe from "../stripe.js";
import supabase from "../supabaseAdmin.js";

const router = express.Router();

function conflict(message) {
    return Object.assign(new Error(message), { status: 409 });
}

async function loadBooking(req, res, next) {
    try {
        const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
        if (!token) return res.status(401).json({ error: "Please sign in." });
        const { data, error } = await supabase.auth.getUser(token);
        if (error || !data.user) return res.status(401).json({ error: "Please sign in again." });
        const staff = await supabase.from("staff_members").select("user_id")
            .eq("user_id", data.user.id).maybeSingle().throwOnError();
        if (staff.data) return res.status(403).json({ error: "Please use a guest account." });

        const id = req.body?.reservationId;
        if (typeof id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
            return res.status(400).json({ error: "Invalid reservation reference." });
        }
        const booking = await supabase.from("bookings").select("*")
            .eq("id", id).eq("user_id", data.user.id).eq("reservation_type", "prepaid")
            .maybeSingle().throwOnError();
        if (!booking.data) return res.status(404).json({ error: "Prepaid reservation not found." });
        req.booking = booking.data;
        req.guestEmail = data.user.email;
        next();
    } catch (error) {
        next(error);
    }
}

async function checkoutSessions(booking) {
    const id = booking.stripe_checkout_session_id;
    if (id === "not_started") return [];
    if (id) {
        const session = await stripe.checkout.sessions.retrieve(id);
        if (session.metadata?.reservation_id !== booking.id) throw conflict("Checkout could not be verified.");
        return [session];
    }

    // Older versions could open multiple payment links for the same reservation.
    const matches = [];
    const created = { gte: Math.floor(Date.parse(booking.created_at) / 1000) - 60 };
    for await (const session of stripe.checkout.sessions.list({ created, limit: 100 })) {
        if (session.metadata?.reservation_id === booking.id) matches.push(session);
    }
    if (!matches.length) throw conflict("No checkout was found for this older reservation in this Stripe account. Contact staff.");
    return matches;
}

function updatePending(booking, changes) {
    let query = supabase.from("bookings").update(changes)
        .eq("id", booking.id).eq("status", "pending");
    const sessionId = booking.stripe_checkout_session_id;
    query = sessionId === null ? query.is("stripe_checkout_session_id", null)
        : query.eq("stripe_checkout_session_id", sessionId);
    return query.select("status").maybeSingle().throwOnError();
}

router.post("/create-checkout-session", loadBooking, async (req, res) => {
    const booking = req.booking;
    if (booking.status !== "pending") throw conflict("This reservation is no longer awaiting payment.");
    const sessions = await checkoutSessions(booking);
    if (sessions.length) {
        const open = sessions.find(session => session.status === "open");
        if (!open || sessions.some(session => session.status === "complete")) {
            throw conflict("Checkout has ended. Check your reservations.");
        }
        return res.json({ url: open.url });
    }
    if (!req.guestEmail) return res.status(400).json({ error: "Guest email not found." });
    const frontend = process.env.FRONTEND_URL.replace(/\/$/, "");
    const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: req.guestEmail,
        line_items: [{
            price_data: {
                currency: "aud",
                product_data: { name: "Ophelia's Oasis - Prepaid Reservation" },
                unit_amount: Math.round(Number(booking.total_cost) * 100),
            },
            quantity: 1,
        }],
        metadata: { reservation_id: booking.id },
        success_url: frontend + "/payment-success?flow=payment",
        cancel_url: frontend + "/guest?cancel=" + booking.id,
    }, { idempotencyKey: "prepaid-checkout-" + booking.id });

    // Only release the payment URL after the database has recorded the session.
    const saved = await updatePending(booking, { stripe_checkout_session_id: session.id });
    if (!saved.data) {
        const current = await supabase.from("bookings").select("status,stripe_checkout_session_id")
            .eq("id", booking.id).single().throwOnError();
        if (current.data.status !== "pending" || current.data.stripe_checkout_session_id !== session.id) {
            if (session.status === "open") await stripe.checkout.sessions.expire(session.id);
            throw conflict("This reservation has changed. Check your reservations.");
        }
    }
    res.json({ url: session.url });
});

router.post("/cancel-prepaid", loadBooking, async (req, res) => {
    const booking = req.booking;
    if (booking.status === "cancelled") return res.json({ status: "cancelled" });
    if (booking.status !== "pending") throw conflict("Only an unpaid, pending reservation can be cancelled here.");
    const sessions = await checkoutSessions(booking);
    for (let session of sessions) {
        if (session.status === "open") {
            try {
                session = await stripe.checkout.sessions.expire(session.id);
            } catch {
                // Payment or another cancellation may have finished first.
                session = await stripe.checkout.sessions.retrieve(session.id);
            }
        }
        if (session.payment_status === "paid") {
            if (session.mode === "payment" && session.currency === "aud"
                && session.amount_total === Math.round(Number(booking.total_cost) * 100)) {
                await updatePending(booking, { status: "confirmed" });
            }
            throw conflict("Stripe already received payment. This stay cannot be cancelled here.");
        }
        if (session.status !== "expired") {
            throw conflict("Checkout is still active or payment is processing. Try again later.");
        }
    }
    const result = await updatePending(booking, {
        status: "cancelled",
        cancelled_at: new Date().toISOString(),
    });
    if (!result.data) throw conflict("This reservation has changed. Refresh your reservations.");
    res.json(result.data);
});

router.use((error, req, res, next) => {
    if (error.status === 409) return res.status(409).json({ error: error.message });
    console.error("Prepaid reservation request failed:", error.code || error.name);
    res.status(502).json({ error: "Could not verify the reservation. Please try again." });
});

export default router;
