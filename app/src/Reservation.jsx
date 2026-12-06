import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import PageHeading from "./components/PageHeading";
import StayCalendar from "./components/StayCalendar";
import { useAuth } from "./auth/AuthContext";
import { useDemo } from "./demo/DemoContext";
import {
  dateOffset,
  displayDate,
  money,
  nightsBetween,
  plans,
  quoteStay,
} from "./demo/booking";
import { liveBackend } from "./supabaseClient";
import { quoteLiveStay, saveLiveStay } from "./liveReservation";
import { prepaidRequest } from "./prepaidPayments";
import "./Reservation.css";

const steps = ["Calendar", "Plan selection", "Confirmation"];
const planNames = {
  conventional: "Conventional",
  prepaid: "Prepaid",
  sixty_day: "60-day advance",
  incentive: "Incentive",
};

function dateFromLink(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value)
    ? value
    : "";
}

function eligible(plan, advance) {
  if (plan === "prepaid") return advance >= 90;
  if (plan === "sixty_day") return advance === 60;
  if (plan === "incentive") return advance < 30;
  return true;
}

function confirmationLabel(plan) {
  if (!liveBackend) return "Confirm demo reservation";
  if (plan === "prepaid") return "Continue to payment";
  if (plan === "sixty_day") return "Reserve stay";
  return "Continue to card setup";
}

export default function Reservation() {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { rates, bookings, profile, addBooking } = useDemo();
  const today = dateOffset();
  const [step, setStep] = useState(0);
  const [arrival, setArrival] = useState(() =>
    dateFromLink(search.get("arrival")),
  );
  const [departure, setDeparture] = useState(() =>
    dateFromLink(search.get("departure")),
  );
  const [plan, setPlan] = useState(
    Object.hasOwn(plans, search.get("plan"))
      ? search.get("plan")
      : "conventional",
  );
  const [quote, setQuote] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [bookingId, setBookingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const nights = nightsBetween(arrival, departure);
  const advance = nightsBetween(today, arrival);
  const validDates =
    arrival >= today && nights >= 1 && (liveBackend || nights <= 365);

  function goTo(next) {
    setMessage("");
    setAccepted(false);
    setStep(next);
  }

  async function review() {
    const result = liveBackend
      ? await quoteLiveStay(arrival, departure, plan)
      : quoteStay(arrival, departure, plan, rates, bookings);
    if (result.error) throw new Error(result.error);
    setQuote(result);
    goTo(2);
  }

  async function confirm() {
    if (!accepted || !quote) return;
    if (!liveBackend) {
      const prepaid = plan === "prepaid";
      const id = addBooking({
        name: name.trim(),
        email,
        arrival,
        departure,
        plan,
        ...quote,
        paid: prepaid ? quote.total : 0,
        paidOn: prepaid ? today : null,
      });
      navigate(`/preview/guest/reservation?id=${id}&created=1`, {
        replace: true,
      });
      return;
    }
    if (!user) throw new Error("Please sign in again to reserve your stay.");
    const id = bookingId || crypto.randomUUID();
    setBookingId(id);
    await saveLiveStay({
      bookingId: id,
      userId: user.id,
      arrival,
      departure,
      plan,
      quote,
    });
    if (plan === "sixty_day") {
      navigate("/guest", { replace: true });
      return;
    }
    const action =
      plan === "prepaid" ? "create-checkout-session" : "create-card-setup";
    const session = await prepaidRequest(action, id);
    window.location.assign(session.url);
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (step === 0) {
      if (!validDates) return;
      if (!eligible(plan, advance)) setPlan("");
      goTo(1);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (step === 1) await review();
      else await confirm();
    } catch (error) {
      setMessage(error.message || "Unable to continue. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page reservation-page">
      <PageHeading title="Book your stay" />
      {!liveBackend && (
        <p className="demo-notice">Demo booking · No real charges</p>
      )}
      <ol className="stay-steps" aria-label="Reservation progress">
        {steps.map((label, index) => (
          <li key={label} aria-current={step === index ? "step" : undefined}>
            <span>{index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <form onSubmit={submit}>
        {step === 0 && (
          <StayCalendar
            arrival={arrival}
            departure={departure}
            today={today}
            setArrival={setArrival}
            setDeparture={setDeparture}
          />
        )}
        {step === 1 && (
          <section className="stay-panel">
            <h2>Choose your plan</h2>
            <p className="stay-caption">
              {displayDate(arrival)} – {displayDate(departure)}
            </p>
            <fieldset className="plan-options" disabled={busy}>
              <legend className="sr-only">Reservation plan</legend>
              {Object.entries(planNames).map(([key, label]) => (
                <label
                  key={key}
                  className={
                    plan === key ? "plan-option selected" : "plan-option"
                  }
                >
                  <input
                    type="radio"
                    name="plan"
                    value={key}
                    checked={plan === key}
                    disabled={!eligible(key, advance)}
                    onChange={() => setPlan(key)}
                  />
                  <span>
                    <strong>{label}</strong>
                    <small>
                      {key === "incentive" && liveBackend
                        ? "Arrive in under 30 days. Save 20% when expected occupancy is 60% or less."
                        : plans[key].detail}
                    </small>
                  </span>
                </label>
              ))}
            </fieldset>
          </section>
        )}
        {step === 2 && (
          <section className="stay-panel">
            <h2>Review your stay</h2>
            <dl className="detail-list">
              <div>
                <dt>Arrival</dt>
                <dd>{displayDate(arrival)}</dd>
              </div>
              <div>
                <dt>Departure</dt>
                <dd>{displayDate(departure)}</dd>
              </div>
              <div>
                <dt>Reservation plan</dt>
                <dd>{planNames[plan]}</dd>
              </div>
              <div className="total">
                <dt>Stay total · AUD</dt>
                <dd>{money(quote.total)}</dd>
              </div>
            </dl>
            <p className="stay-caption">
              {plan === "prepaid"
                ? "Full payment due now."
                : plan === "sixty_day"
                  ? "Payment is due 30 days before arrival."
                  : "Pay at checkout. No charge today."}
            </p>
            {!liveBackend && (
              <div className="form-row">
                <label>
                  Full name
                  <input
                    required
                    pattern=".*\S.*"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <label>
                  Email
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
              </div>
            )}
            <label className="checkbox-label">
              <input
                type="checkbox"
                required
                checked={accepted}
                disabled={busy}
                onChange={(event) => setAccepted(event.target.checked)}
              />
              <span>
                I agree to the{" "}
                <Link to="/policies" target="_blank" rel="noreferrer">
                  booking policies
                </Link>
                .
              </span>
            </label>
          </section>
        )}
        {step === 0 && arrival && departure && !validDates && (
          <p role="alert">
            Choose a valid arrival and a later departure
            {liveBackend ? "." : " within 365 nights."}
          </p>
        )}
        {message && (
          <p role="alert" className="form-message">
            {message}
          </p>
        )}
        <div className="stay-actions">
          {step > 0 && (
            <button
              type="button"
              className="secondary"
              disabled={busy || Boolean(bookingId)}
              onClick={() => goTo(step - 1)}
            >
              Back
            </button>
          )}
          <button
            type="submit"
            disabled={
              busy ||
              (step === 0 && !validDates) ||
              (step === 1 && !plan) ||
              (step === 2 && !accepted)
            }
          >
            {busy
              ? "Please wait…"
              : ["Choose plan", "Review stay", confirmationLabel(plan)][step]}
          </button>
        </div>
      </form>
    </div>
  );
}
