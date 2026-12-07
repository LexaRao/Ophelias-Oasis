import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import PageHeading from "../components/PageHeading";
import { displayDate, money } from "../demo/booking";
import { supabase } from "../supabaseClient";

const reports = {
  occupancy: "Expected occupancy",
  income: "Expected room income",
  arrivals: "Daily arrivals",
  previous: "Daily occupancy",
};

const planNames = {
  prepaid: "Prepaid",
  sixty_day: "60-day advance",
  conventional: "Conventional",
  incentive: "Incentive",
};

export function StaffLinks() {
  return (
    <nav className="staff-navigation no-print" aria-label="Staff workspace">
      <NavLink className="button" end to="/staff">
        Dashboard
      </NavLink>
      <NavLink className="button" to="/staff/arrivals">Today’s arrivals</NavLink>
      <NavLink className="button" to="/staff/current-guests">Current guests</NavLink>
      <NavLink className="button" to="/staff/reports">Reports</NavLink>
    </nav>
  );
}

function GuestList({ rows, view, today, onAction, busy }) {
  const arrivals = view === "arrivals";
  if (!rows.length) {
    const message = arrivals
      ? "No arrivals today."
      : view === "current"
        ? "No guests are checked in."
        : "No occupied rooms last night.";
    return <p className="empty-state">{message}</p>;
  }
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Guest</th>
            <th>Room</th>
            {arrivals && <th>Reservation type</th>}
            <th>Departure</th>
            {onAction && <th>Stay status</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((stay) => (
            <tr key={stay.booking_id}>
              <td>
                {view === "previous" && stay.departure === today ? "* " : ""}
                {stay.guest_name}
              </td>
              <td>{stay.room_number ?? "Unassigned"}</td>
              {arrivals && <td>{planNames[stay.plan]}</td>}
              <td>{displayDate(stay.departure)}</td>
              {onAction && (
                <td>
                  {stay.released_at ? (
                    "Checked out"
                  ) : view === "current" ? (
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => onAction("check_out", stay)}
                    >
                      Check out
                    </button>
                  ) : stay.checked_in_at ? (
                    "Checked in"
                  ) : stay.room_number == null ? (
                    "Awaiting assignment"
                  ) : (
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => onAction("check_in", stay)}
                    >
                      Check in
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {view === "previous" && <p>* Departing today</p>}
    </div>
  );
}

function Forecast({ rows, report }) {
  const occupancy = report === "occupancy";
  const reserved = rows.reduce((sum, day) => sum + day.reserved, 0);
  const capacity = rows.reduce((sum, day) => sum + day.capacity, 0);
  const missingPrice = rows.some((day) => day.income == null);
  const total = rows.reduce((sum, day) => sum + Number(day.income), 0);
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            {occupancy ? (
              <>
                <th>Prepaid</th>
                <th>60-day</th>
                <th>Conventional</th>
                <th>Incentive</th>
                <th>Total rooms</th>
              </>
            ) : (
              <th>Expected income · AUD</th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((day) => (
            <tr key={day.night}>
              <td>{displayDate(day.night)}</td>
              {occupancy ? (
                <>
                  <td>{day.prepaid}</td>
                  <td>{day.sixty_day}</td>
                  <td>{day.conventional}</td>
                  <td>{day.incentive}</td>
                  <td>{day.reserved}</td>
                </>
              ) : (
                <td>
                  {day.income == null
                    ? "Missing nightly rate"
                    : money(day.income)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          {occupancy ? (
            <tr>
              <th colSpan={5}>Average expected occupancy</th>
              <td>
                {capacity
                  ? ((100 * reserved) / capacity).toFixed(1) + "%"
                  : "—"}
              </td>
            </tr>
          ) : (
            <>
              <tr>
                <th>Total expected income</th>
                <td>{missingPrice ? "Incomplete" : money(total)}</td>
              </tr>
              <tr>
                <th>Average nightly income</th>
                <td>
                  {missingPrice ? "Incomplete" : money(total / rows.length)}
                </td>
              </tr>
            </>
          )}
        </tfoot>
      </table>
    </div>
  );
}

export default function StaffOperations({ section }) {
  const reporting = section === "reports";
  const [report, setReport] = useState("occupancy");
  const view = reporting ? report : section;
  const forecast = view === "occupancy" || view === "income";
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [date, result] = await Promise.all([
          supabase.rpc("hotel_today").throwOnError(),
          forecast
            ? supabase.rpc("staff_forecast").throwOnError()
            : supabase
                .rpc("staff_guest_list", { list_name: view })
                .throwOnError(),
        ]);
        if (active)
          setData({ today: date.data, rows: result.data, view, revision });
      } catch {
        if (active) setError("Could not load hotel records. Please try again.");
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [view, forecast, revision]);

  async function roomAction(action, stay) {
    setBusy(true);
    setMessage("");
    try {
      const { data: count } = await supabase
        .rpc("staff_room_action", {
          action,
          stay_id: stay?.booking_id ?? null,
        })
        .throwOnError();
      if (action === "assign") {
        setMessage(
          count
            ? `Assigned ${count} room${count === 1 ? "" : "s"}.`
            : "No additional rooms could be assigned.",
        );
      } else if (!count) {
        setMessage(
          "This stay could not be updated. Check the room’s current occupancy.",
        );
      } else {
        setMessage(
          `${stay.guest_name} checked ${action === "check_in" ? "in" : "out"}.`,
        );
      }
    } catch {
      setMessage("Could not update the stay. Please try again.");
    } finally {
      setBusy(false);
      setRevision((value) => value + 1);
    }
  }

  const ready = data?.view === view && data.revision === revision;
  const title = reporting
    ? reports[report]
    : section === "current"
      ? "Current guests"
      : "Today’s arrivals";
  return (
    <div className={reporting ? "page reports" : "page"}>
      <StaffLinks />
      <PageHeading
        title={title}
        eyebrow={ready ? displayDate(data.today) + " · San Diego time" : undefined}
      >
        {reporting && (
          <button
            className="secondary no-print"
            disabled={!ready || !!error}
            onClick={() => window.print()}
          >
            Print report
          </button>
        )}
        {section === "arrivals" && (
          <button
            disabled={busy || !ready || !!error}
            onClick={() => roomAction("assign")}
          >
            Assign rooms for today
          </button>
        )}
      </PageHeading>
      {reporting && (
        <label className="filter-field no-print">
          Report
          <select
            value={report}
            onChange={(event) => {
              setError("");
              setReport(event.target.value);
            }}
          >
            {Object.entries(reports).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {message && <p role="status">{message}</p>}
      {error ? (
        <div role="alert">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              setRevision((n) => n + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : !ready ? (
        <p role="status">Loading…</p>
      ) : forecast ? (
        <Forecast rows={data.rows} report={view} />
      ) : (
        <GuestList
          rows={data.rows}
          view={view}
          today={data.today}
          busy={busy}
          onAction={reporting ? null : roomAction}
        />
      )}
    </div>
  );
}
