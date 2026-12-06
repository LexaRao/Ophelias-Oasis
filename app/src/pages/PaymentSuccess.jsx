import { Link, useSearchParams } from "react-router-dom";

export default function PaymentSuccess() {
    const [params] = useSearchParams();
    const flow = params.get("flow");
    let title = "Thank you.";

    if (flow === "payment") {
        title = "Payment successful.";
    } else if (flow === "setup") {
        title = "Card saved for checkout.";
    }

    return (
        <div className="page narrow">
            <h1>{title}</h1>
            {flow === "payment" && <p>Thank you for your payment. We look forward to welcoming you.</p>}
            {flow === "setup" && <p>Thank you, the payment will be processed after your stay.</p>}
            <Link className="button" to="/guest">View my bookings</Link>
        </div>
    );
}
