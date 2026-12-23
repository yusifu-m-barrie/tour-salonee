import Link from "next/link";
import { ArrowUpRight, CircleHelp } from "lucide-react";

export const metadata = {
  title: "Help and travel planning",
  description: "Helpful information for exploring stays and travel planning in Sierra Leone.",
};

const helpTopics = [
  {
    question: "Can I book a room on Tour Salone?",
    answer: "Yes. Anyone can look at the hotels, and you sign in with a traveller account to book. Choose your check-in date, the number of nights, the room or bed type and the number of guests. The property or the administrator then accepts or rejects your request, and the answer appears in your bookings. No payment is taken online: once your booking is accepted, you pay the hotel by cash, Orange Money or Afrimoney. For Orange Money or Afrimoney, send the transaction ID and a picture of it from your bookings, and the hotel confirms it. Hotels marked “Rate on request” have not confirmed their prices, so contact them directly.",
  },
  {
    question: "How do I book a visit to a beach, island or attraction?",
    answer: "Open the place, choose a date and the number of visitors, then sign in with your traveller account. Visits are free, and the destination team accepts or rejects each request.",
  },
  {
    id: "add-your-business",
    question: "How do I add my hotel, tours or guide service?",
    answer: "Contact the Tour Salone administrator with your business name, role, email address and phone number. The administrator adds your account and gives you your sign-in details. Only travellers can register on the website themselves.",
  },
  {
    question: "Who can register on the website?",
    answer: "Anyone planning a trip. A traveller account is ready to use straight away.",
  },
];

export default function HelpPage() {
  return (
    <div className="help-page page-width">
      <div className="help-intro">
        <span className="travel-guide-icon"><CircleHelp size={22} /></span>
        <h1>Planning a trip to Salone?</h1>
        <p>Here are a few answers about exploring Tour Salone and your account.</p>
      </div>
      <div className="help-topic-list">
        {helpTopics.map((topic) => (
          <section className="help-topic" id={topic.id} key={topic.question}>
            <h2>{topic.question}</h2>
            <p>{topic.answer}</p>
          </section>
        ))}
      </div>
      <div className="help-links">
        <Link className="button button-dark" href="/hotels">Explore places to stay <ArrowUpRight size={16} /></Link>
        <Link className="text-link" href="/attractions">See things to do <ArrowUpRight size={16} /></Link>
      </div>
    </div>
  );
}
