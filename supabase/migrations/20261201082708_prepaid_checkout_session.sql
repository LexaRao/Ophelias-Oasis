alter table public.bookings add column stripe_checkout_session_id text;

-- Existing rows stay null because older checkouts were only linked in Stripe metadata.
alter table public.bookings alter column stripe_checkout_session_id set default 'not_started';
