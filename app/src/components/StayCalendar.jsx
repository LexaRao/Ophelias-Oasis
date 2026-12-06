import { useState } from "react";
import { dateOffset, displayDate } from "../demo/booking";

const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function shiftMonth(first, offset) {
  const date = new Date(first + "T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
}

function Month({ first, today, arrival, departure, onSelect }) {
  const date = new Date(first + "T00:00:00Z");
  const lastDay = new Date(shiftMonth(first, 1) + "T00:00:00Z");
  lastDay.setUTCDate(0);
  const title = date.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <section className="stay-month" aria-label={title}>
      <h3>{title}</h3>
      <div className="stay-days">
        {weekdays.map((day) => (
          <small key={day} aria-hidden="true">
            {day}
          </small>
        ))}
        {Array.from({ length: lastDay.getUTCDate() }, (_, index) => {
          const day = dateOffset(index, first);
          const endpoint = day === arrival || day === departure;
          return (
            <button
              type="button"
              key={day}
              disabled={day < today}
              style={
                index === 0
                  ? { gridColumnStart: date.getUTCDay() + 1 }
                  : undefined
              }
              aria-label={displayDate(day)}
              aria-pressed={endpoint}
              className={
                arrival && day > arrival && day < departure ? "in-range" : ""
              }
              onClick={() => onSelect(day)}
            >
              {index + 1}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function StayCalendar({
  arrival,
  departure,
  setArrival,
  setDeparture,
  today,
}) {
  const currentMonth = today.slice(0, 7) + "-01";
  const [month, setMonth] = useState(
    arrival > today ? arrival.slice(0, 7) + "-01" : currentMonth,
  );
  const choosingDeparture = Boolean(arrival && !departure);

  function selectDay(day) {
    if (choosingDeparture && day > arrival) {
      setDeparture(day);
    } else {
      setArrival(day);
      setDeparture("");
    }
  }

  function changeDate(value, isArrival) {
    if (isArrival) {
      setArrival(value);
      if (value >= departure) setDeparture("");
    } else {
      setDeparture(value);
    }
    if (value >= today) setMonth(value.slice(0, 7) + "-01");
  }

  return (
    <div className="calendar-layout">
      <section className="stay-calendar">
        <div className="calendar-bar">
          <button
            className="secondary"
            type="button"
            aria-label="Previous month"
            disabled={month <= currentMonth}
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            ←
          </button>
          <h2 aria-live="polite">
            {choosingDeparture ? "Select departure" : "Select arrival"}
          </h2>
          <button
            className="secondary"
            type="button"
            aria-label="Next month"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            →
          </button>
        </div>
        <div className="stay-months">
          {[month, shiftMonth(month, 1)].map((first) => (
            <Month
              key={first}
              first={first}
              today={today}
              arrival={arrival}
              departure={departure}
              onSelect={selectDay}
            />
          ))}
        </div>
      </section>
      <div className="stay-dates">
        <label>
          Arrival
          <input
            type="date"
            required
            min={today}
            value={arrival}
            onChange={(event) => changeDate(event.target.value, true)}
          />
        </label>
        <label>
          Departure
          <input
            type="date"
            required
            min={dateOffset(1, arrival || today)}
            value={departure}
            onChange={(event) => changeDate(event.target.value, false)}
          />
        </label>
      </div>
    </div>
  );
}
