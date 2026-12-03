import { BrowserRouter, Routes, Route } from "react-router-dom";
import NavBar from "./NavBar";
import Home from "./Home";
import Reservation from "./Reservation";
import SignUp from "./SignUp";
import LogIn from "./LogIn";
import Payment from "./Payment";
import { Rooms, Gallery, About, Policies, NotFound } from "./pages/PublicPages";
import {
  GuestOverview,
  GuestReservations,
  ReservationDetails,
  GuestBills,
  GuestProfile,
} from "./pages/GuestPages";
import {
  StaffOverview,
  StaffReservations,
  StaffArrivals,
  StaffOccupancy,
  StaffBills,
  StaffTasks,
  StaffRates,
  StaffReports,
} from "./pages/StaffPages";
import PreviewLayout from "./components/PreviewLayout";
import { DemoProvider } from "./demo/DemoContext";
import AuthProvider from "./auth/AuthProvider";
import ProtectedRoute from "./auth/ProtectedRoute";
import AuthContinue from "./auth/AuthContinue";
import AccountDashboard from "./pages/AccountDashboard";
import StaffOperations from "./pages/StaffOperations";
import PaymentSuccess from "./pages/PaymentSuccess";
import PaymentCancelled from "./pages/PaymentCancelled";
import "./App.css";

export default function App() {
  return (
    <AuthProvider>
      <DemoProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<NavBar />}>
              <Route path="/" element={<Home />} />
              <Route path="/rooms" element={<Rooms />} />
              <Route path="/gallery" element={<Gallery />} />
              <Route path="/about" element={<About />} />
              <Route path="/policies" element={<Policies />} />
              <Route element={<ProtectedRoute role="guest" allowDemo />}>
                <Route path="/reservation" element={<Reservation />} />
                <Route path="/payment" element={<Payment />} />
              </Route>
              <Route path="/payment-success" element={<PaymentSuccess />}/>
              <Route path="/payment-cancelled" element={<PaymentCancelled />}/>
              <Route element={<ProtectedRoute role="guest" />}>
                <Route path="/guest" element={<AccountDashboard />} />
              </Route>
              <Route element={<ProtectedRoute role="staff" />}>
                <Route path="/staff" element={<AccountDashboard />} />
                <Route path="/staff/arrivals" element={<StaffOperations key="arrivals" section="arrivals" />} />
                <Route path="/staff/current-guests" element={<StaffOperations key="current" section="current" />} />
                <Route path="/staff/reports" element={<StaffOperations key="reports" section="reports" />} />
              </Route>
              <Route path="/auth/continue" element={<AuthContinue />} />
              <Route path="/signUp" element={<SignUp />} />
              <Route path="/logIn" element={<LogIn />} />
              {/* Demo routes use local sample data, separate from live authentication. */}
              <Route
                path="/preview/guest"
                element={<PreviewLayout kind="guest" />}
              >
                <Route index element={<GuestOverview />} />
                <Route path="reservations" element={<GuestReservations />} />
                <Route
                  path="reservation"
                  element={<ReservationDetails kind="guest" />}
                />
                <Route path="bills" element={<GuestBills />} />
                <Route path="profile" element={<GuestProfile />} />
              </Route>
              <Route
                path="/preview/staff"
                element={<PreviewLayout kind="staff" />}
              >
                <Route index element={<StaffOverview />} />
                <Route path="reservations" element={<StaffReservations />} />
                <Route
                  path="reservation"
                  element={<ReservationDetails kind="staff" />}
                />
                <Route path="arrivals" element={<StaffArrivals />} />
                <Route path="occupancy" element={<StaffOccupancy />} />
                <Route path="bills" element={<StaffBills />} />
                <Route path="tasks" element={<StaffTasks />} />
                <Route path="rates" element={<StaffRates />} />
                <Route path="reports" element={<StaffReports />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </DemoProvider>
    </AuthProvider>
  );
}
