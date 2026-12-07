-- Quote only confirmed, upcoming stays belonging to the signed-in guest.
create function private.guest_cancellation_options()
returns table (booking_id uuid, fee numeric)
language sql stable security definer set search_path = '' as $$
    select b.id, case
        when b.reservation_type in ('conventional', 'incentive')
             and b.arrival_date < public.hotel_today() + 3 then n.nightly_price
        else 0
    end
    from public.bookings b
    left join public.booking_nights n on n.booking_id = b.id and n.stay_date = b.arrival_date
    where b.user_id = auth.uid() and b.status = 'confirmed'
      and b.arrival_date >= public.hotel_today()
      and not exists (select 1 from public.staff_members where user_id = auth.uid())
      and not exists (
          select 1 from public.room_assignments a
          where a.booking_id = b.id and a.checked_in_at is not null
      );
$$;

create function public.guest_cancellation_options()
returns table (booking_id uuid, fee numeric)
language sql stable security invoker set search_path = '' as $$
    select * from private.guest_cancellation_options();
$$;

create function private.cancel_guest_stay(stay_id uuid, expected_fee numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
    current_fee numeric;
begin
    -- Share the front desk lock so check-in and cancellation cannot both succeed.
    perform pg_advisory_xact_lock(451007);
    perform 1 from public.bookings where id = stay_id and user_id = auth.uid() for update;
    select fee into current_fee from private.guest_cancellation_options() where booking_id = stay_id;
    if not found then
        raise exception 'This reservation is no longer eligible for cancellation.';
    end if;
    if current_fee is null or current_fee is distinct from expected_fee then
        raise exception 'The cancellation fee could not be verified. Review your reservation again.';
    end if;

    update public.bookings set status = 'cancelled', cancelled_at = now() where id = stay_id;
    update public.room_assignments set released_at = now()
        where booking_id = stay_id and checked_in_at is null and released_at is null;
end;
$$;

create function public.cancel_guest_stay(stay_id uuid, expected_fee numeric)
returns void language sql security invoker set search_path = '' as $$
    select private.cancel_guest_stay(stay_id, expected_fee);
$$;

revoke all on function private.guest_cancellation_options(), public.guest_cancellation_options(),
    private.cancel_guest_stay(uuid, numeric), public.cancel_guest_stay(uuid, numeric)
    from public, anon;
grant execute on function private.guest_cancellation_options(), public.guest_cancellation_options(),
    private.cancel_guest_stay(uuid, numeric), public.cancel_guest_stay(uuid, numeric)
    to authenticated;
