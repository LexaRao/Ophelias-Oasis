
import cron from "node-cron";
import { dateOffset, hotelTimeZone } from "../../shared/hotelDate.mjs";
import supabaseAdmin from "../supabaseAdmin.js";

export async function cancelUnpaidReservations() {
    console.log("Checking unpaid 60-day reservations...");

    const today = dateOffset();

    const { data: bookings, error } = await supabaseAdmin
        .from("bookings")
        .select("*")
        .eq("reservation_type", "sixty_day")
        .eq("status", "pending");

    if (error) {
        console.error("Failed to retrieve bookings:", error);
        return;
    }

    for (const booking of bookings ?? []) {
        const deadline = dateOffset(-30, booking.arrival_date);

        if (today < deadline) {
            continue;
        }

        const { error: updateError } = await supabaseAdmin
            .from("bookings")
            .update({
                status: "cancelled",
                cancelled_at: new Date().toISOString()
            })
            .eq("id", booking.id)
            .eq("status", "pending");

        if (updateError) {
            console.error(
                `Failed to cancel booking ${booking.id}:`,
                updateError
            );
            continue;
        }

        console.log(`Cancelled unpaid booking: ${booking.id}`);
    }
}

// Run every morning at 8 AM.
cron.schedule("0 8 * * *", cancelUnpaidReservations, { timezone: hotelTimeZone });
