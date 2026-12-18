import Link from "next/link";
import { ArrowUpRight, CircleHelp } from "lucide-react";

export const metadata = {
  title: "Help and travel planning",
  description: "Helpful information for exploring stays and travel planning in Sierra Leone.",
};

const helpTopics = [
  {
    question: "Can I book a room on Tour Salone?",
    answer: "Not yet. The current site helps you discover properties and compare illustrative listing details. Live room availability, reservations and payments are not connected.",
  },
  {
    question: "Are the prices and guest ratings live?",
    answer: "No. Preview listings, rates and review scores are illustrative until verified property details and a booking service are connected.",
  },
  {
    question: "How do I add or update a property?",
    answer: "Property managers can sign in to the Tour Salone admin dashboard to add, edit and publish listings. Contact the site owner for an administrator invitation.",
  },
  {
    question: "Where can I find travel-planning information?",
    answer: "Use the travel guides for flights, car hire and airport transfers, and check current details directly with airlines and local providers.",
  },
];

export default function HelpPage() {
  return (
    <div className="help-page page-width">
      <div className="help-intro">
        <span className="travel-guide-icon"><CircleHelp size={22} /></span>
        <span className="eyebrow">HERE TO HELP</span>
        <h1>Planning a trip to Salone?</h1>
        <p>Here are a few answers about exploring Tour Salone and using the current preview site.</p>
      </div>
      <div className="help-topic-list">
        {helpTopics.map((topic) => (
          <section className="help-topic" key={topic.question}>
            <h2>{topic.question}</h2>
            <p>{topic.answer}</p>
          </section>
        ))}
      </div>
      <div className="help-links">
        <Link className="button button-dark" href="/hotels">Explore places to stay <ArrowUpRight size={16} /></Link>
        <Link className="text-link" href="/travel/flights">Open travel guides <ArrowUpRight size={16} /></Link>
      </div>
    </div>
  );
}
