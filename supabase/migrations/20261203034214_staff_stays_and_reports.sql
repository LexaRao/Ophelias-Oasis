alter table public.room_assignments add column checked_in_at timestamptz;
alter table public.room_assignments add constraint one_assignment_per_stay unique (booking_id);
create unique index one_guest_in_room on public.room_assignments (room_id)
    where checked_in_at is not null and released_at is null;

create schema if not exists private;
grant usage on schema private to authenticated;

create function public.hotel_today() returns date
language sql stable set search_path = '' as $$
    select (now() at time zone 'Australia/Adelaide')::date;
$$;

-- Serialize front-desk changes, including two employees pressing Assign at once.
create function private.staff_room_action(action text, stay_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
    today date := public.hotel_today();
    stay record;
    available_room uuid;
    changed integer := 0;
begin
    if not exists (select 1 from public.staff_members where user_id = auth.uid()) then
        raise exception 'Staff access required' using errcode = '42501';
    end if;
    perform pg_advisory_xact_lock(451007);
    if action = 'assign' then
        for stay in
            select b.id, b.arrival_date, b.departure_date
            from public.bookings b
            where b.arrival_date = today and b.status = 'confirmed'
              and not exists (select 1 from public.room_assignments a where a.booking_id = b.id)
            order by b.created_at, b.id
        loop
            select r.id into available_room from public.rooms r
            where not exists (
                select 1 from public.room_assignments a
                join public.bookings other on other.id = a.booking_id
                where a.room_id = r.id and a.released_at is null
                  and (other.status = 'confirmed' and other.arrival_date < stay.departure_date
                       and other.departure_date > stay.arrival_date
                       or a.checked_in_at is not null and other.departure_date < today)
            )
            order by r.room_number limit 1;
            if available_room is not null then
                insert into public.room_assignments (booking_id, room_id) values (stay.id, available_room);
                changed := changed + 1;
            end if;
        end loop;
        return changed;
    elsif action = 'check_in' then
        update public.room_assignments a set checked_in_at = now()
        from public.bookings b
        where a.booking_id = stay_id and b.id = stay_id and b.status = 'confirmed'
          and b.arrival_date = today and a.checked_in_at is null and a.released_at is null
          and not exists (
              select 1 from public.room_assignments occupied where occupied.room_id = a.room_id
                and occupied.checked_in_at is not null and occupied.released_at is null
          );
    elsif action = 'check_out' then
        update public.room_assignments set released_at = now()
        where booking_id = stay_id and checked_in_at is not null and released_at is null;
    else
        raise exception 'Unknown front desk action';
    end if;
    get diagnostics changed = row_count;
    return changed;
end;
$$;
create function public.staff_room_action(action text, stay_id uuid default null)
returns integer language sql security invoker set search_path = '' as $$
    select private.staff_room_action(action, stay_id);
$$;
revoke all on function private.staff_room_action(text, uuid), public.staff_room_action(text, uuid)
    from public, anon;
grant execute on function private.staff_room_action(text, uuid), public.staff_room_action(text, uuid)
    to authenticated;

create function public.staff_guest_list(list_name text)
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
        when 'previous' then (a.checked_in_at at time zone 'Australia/Adelaide')::date < public.hotel_today()
          and (a.released_at is null or (a.released_at at time zone 'Australia/Adelaide')::date >= public.hotel_today())
        else false end
    order by case when list_name = 'arrivals' then concat_ws(' ', p.first_name, p.last_name) end,
        r.room_number, b.id;
$$;

create function public.staff_forecast()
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
          and (a.released_at at time zone 'Australia/Adelaide')::date <= d.night)
    left join public.booking_nights bn on bn.booking_id = b.id and bn.stay_date = d.night
    where exists (select 1 from public.staff_members where user_id = auth.uid())
    group by d.night order by d.night;
$$;
revoke all on function public.staff_guest_list(text), public.staff_forecast() from public, anon;
grant execute on function public.staff_guest_list(text), public.staff_forecast() to authenticated;
