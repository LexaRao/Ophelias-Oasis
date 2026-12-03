create or replace function public.hotel_today() returns date
language sql stable set search_path = '' as $$
    select (now() at time zone 'America/Los_Angeles')::date;
$$;

create or replace function public.staff_guest_list(list_name text)
returns table (booking_id uuid, guest_name text, plan text, room_number integer,
    departure date, checked_in_at timestamptz, released_at timestamptz)
language sql stable security invoker set search_path = '' as $$
    select b.id, concat_ws(' ', p.first_name, p.last_name), b.reservation_type, r.room_number,
        b.departure_date, a.checked_in_at, a.released_at
    from public.bookings b
    join public.profiles p on p.id = b.user_id
    left join public.room_assignments a on a.booking_id = b.id
    left join public.rooms r on r.id = a.room_id
    where exists (select 1 from public.staff_members where user_id = auth.uid())
      and case list_name
        when 'arrivals' then b.arrival_date = public.hotel_today() and b.status = 'confirmed'
        when 'current' then a.checked_in_at is not null and a.released_at is null
        when 'previous' then (a.checked_in_at at time zone 'America/Los_Angeles')::date < public.hotel_today()
          and (a.released_at is null or (a.released_at at time zone 'America/Los_Angeles')::date >= public.hotel_today())
        else false end
    order by case when list_name = 'arrivals' then concat_ws(' ', p.first_name, p.last_name) end,
        r.room_number, b.id;
$$;

create or replace function public.staff_forecast()
returns table (night date, prepaid integer, sixty_day integer, conventional integer,
    incentive integer, reserved integer, capacity integer, income numeric)
language sql stable security invoker set search_path = '' as $$
    with dates as (select public.hotel_today() + n as night from generate_series(0,29) n)
    select d.night,
        count(b.id) filter (where b.reservation_type = 'prepaid')::integer,
        count(b.id) filter (where b.reservation_type = 'sixty_day')::integer,
        count(b.id) filter (where b.reservation_type = 'conventional')::integer,
        count(b.id) filter (where b.reservation_type = 'incentive')::integer,
        count(b.id)::integer, (select count(*)::integer from public.rooms),
        case when count(b.id) = count(bn.nightly_price) then coalesce(sum(bn.nightly_price), 0) end
    from dates d
    left join public.bookings b on b.arrival_date <= d.night and b.departure_date > d.night
      and (b.status = 'confirmed' or (b.status = 'pending' and b.reservation_type = 'sixty_day'
                                      and b.arrival_date > public.hotel_today() + 30))
      and not exists (select 1 from public.room_assignments a where a.booking_id = b.id
          and (a.released_at at time zone 'America/Los_Angeles')::date <= d.night)
    left join public.booking_nights bn on bn.booking_id = b.id and bn.stay_date = d.night
    where exists (select 1 from public.staff_members where user_id = auth.uid())
    group by d.night order by d.night;
$$;
