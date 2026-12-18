import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Check, Compass, MapPin } from "lucide-react";

const travelGuides = {
  flights: {
    title: "Plan your journey to Sierra Leone",
    eyebrow: "GETTING HERE",
    summary: "A few useful checkpoints to help you plan flights into Sierra Leone before choosing your stay.",
    intro: "Most international visitors arrive through Freetown's Lungi International Airport. Check current routes, entry requirements and flight times with your airline and official travel sources before booking.",
    checklist: [
      "Confirm your arrival airport and terminal with your airline.",
      "Plan the onward journey from Lungi to Freetown or your destination in advance.",
      "Leave room in your itinerary for connections and local travel.",
    ],
    note: "Tour Salone does not sell flights or verify live schedules.",
  },
  "car-rental": {
    title: "Explore Salone at your own pace",
    eyebrow: "GETTING AROUND",
    summary: "Use these local planning tips when comparing vehicle hire for a trip around Sierra Leone.",
    intro: "A vehicle can make it easier to reach places beyond the city, but routes, road conditions and travel times vary. Confirm the vehicle, insurance, driver requirements and journey plan directly with a reputable local provider.",
    checklist: [
      "Check that your licence and travel documents meet the provider's requirements.",
      "Ask what insurance, fuel and roadside support are included.",
      "Confirm road conditions and realistic travel times for each leg of your trip.",
    ],
    note: "Vehicle availability, providers and rental prices are not connected to this preview site.",
  },
  "airport-transfers": {
    title: "Plan your airport transfer",
    eyebrow: "ARRIVING IN SALONE",
    summary: "Give yourself time to plan the journey between the airport and your accommodation.",
    intro: "Lungi International Airport is across the estuary from central Freetown, so your onward transfer needs a little planning. Ask your accommodation or a trusted local transport provider about the current route, meeting point, luggage arrangements and total journey time.",
    checklist: [
      "Confirm the pickup point and your driver's contact details before travel.",
      "Ask about the full route, transfer time, luggage and payment method.",
      "Agree the return journey in advance, especially for an early flight.",
    ],
    note: "Tour Salone does not arrange transfers or show live operator availability.",
  },
};

export function generateStaticParams() {
  return Object.keys(travelGuides).map((service) => ({ service }));
}

export async function generateMetadata({ params }) {
  const { service } = await params;
  const guide = travelGuides[service];
  return { title: guide ? guide.title : "Travel guide" };
}

export default async function TravelGuidePage({ params }) {
  const { service } = await params;
  const guide = travelGuides[service];
  if (!guide) notFound();

  return (
    <div className="travel-guide page-width">
      <nav aria-label="Breadcrumb" className="market-breadcrumb">
        <Link href="/">Home</Link><span>/</span><Link href="/attractions">Explore Sierra Leone</Link><span>/</span><span>{guide.eyebrow}</span>
      </nav>
      <section className="travel-guide-hero">
        <span className="eyebrow">{guide.eyebrow} · SIERRA LEONE</span>
        <h1>{guide.title}</h1>
        <p>{guide.summary}</p>
      </section>

      <div className="travel-guide-content">
        <section>
          <div className="travel-guide-lead">
            <MapPin size={20} />
            <p>{guide.intro}</p>
          </div>
          <h2>Before you set off</h2>
          <ul className="travel-checklist">
            {guide.checklist.map((item) => <li key={item}><Check size={17} />{item}</li>)}
          </ul>
          <p className="preview-notice">{guide.note} Always confirm current travel information directly with your provider.</p>
        </section>

        <aside className="travel-guide-card">
          <span className="travel-guide-icon"><Compass size={21} /></span>
          <span className="eyebrow">KEEP EXPLORING</span>
          <h2>Make room for the journey.</h2>
          <p>Discover local stays and experiences for the rest of your trip.</p>
          <Link className="button button-dark" href="/hotels">Explore places to stay <ArrowUpRight size={16} /></Link>
          <Link className="travel-secondary-link" href="/attractions"><ArrowLeft size={14} /> Browse things to do</Link>
        </aside>
      </div>
    </div>
  );
}
