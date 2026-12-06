create or replace function private.staff_room_action(action text, stay_id uuid)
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
            select b.id, b.arrival_date, b.departure_date, a.room_id
            from public.bookings b
            left join public.room_assignments a on a.booking_id = b.id
            where b.arrival_date = today and b.status = 'confirmed'
              and a.checked_in_at is null and a.released_at is null
            order by b.created_at, b.id
        loop
            select r.id into available_room
            from public.rooms r
            where not exists (
                select 1
                from public.room_assignments a
                join public.bookings other on other.id = a.booking_id
                where a.room_id = r.id and a.booking_id <> stay.id and a.released_at is null
                  and (
                      a.checked_in_at is not null
                      or (other.status = 'confirmed' and other.arrival_date < stay.departure_date
                          and other.departure_date > stay.arrival_date)
                  )
            )
            -- Keep an existing room when it is still available.
            order by (r.id = stay.room_id) desc nulls last, r.room_number
            limit 1;

            if available_room is not distinct from stay.room_id then
                continue;
            end if;

            if available_room is null then
                -- An occupied room cannot serve as a fallback when the hotel is full.
                delete from public.room_assignments where booking_id = stay.id;
            else
                insert into public.room_assignments (booking_id, room_id)
                values (stay.id, available_room)
                on conflict (booking_id) do update
                    set room_id = excluded.room_id, assigned_at = now();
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
