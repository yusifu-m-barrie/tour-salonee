import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Compass, Leaf, Waves } from "lucide-react";
import { experiences } from "../../data/stays";
import DestinationVisitForm from "../../components/destination-visit-form";
import { getPublishedDestinations } from "../../lib/destination-data";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Things to do",
  description: "Get inspired by coast, wildlife and culture across Sierra Leone.",
};

const highlights = [
  { icon: <Waves size={18} />, label: "Atlantic coastline" },
  { icon: <Leaf size={18} />, label: "Forest trails" },
  { icon: <Compass size={18} />, label: "Local discovery" },
];

export default async function AttractionsPage({ searchParams }) {
  const query = await searchParams;
  const destinations = await getPublishedDestinations();
  const visitDestination = typeof query?.visitDestination === "string" ? query.visitDestination : "";
  const initialVisitDate = typeof query?.visitDate === "string" ? query.visitDate : "";
  const initialGuests = Number.isInteger(Number(query?.guests)) && Number(query?.guests) > 0
    ? Math.min(Number(query.guests), 100)
    : 2;

  return (
    <>
      <section className="attractions-hero">
        <Image
          alt="The lush coastline of Sierra Leone stretching toward the Atlantic"
          className="attractions-hero-image"
          fill
          priority
          sizes="100vw"
          src="https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=2200&q=90"
          unoptimized
        />
        <div className="attractions-hero-shade" />
        <div className="attractions-hero-copy page-width">
          <span className="eyebrow eyebrow-light">MORE THAN A PLACE ON THE MAP</span>
          <h1>Let the day<br /><em>surprise you.</em></h1>
          <p>Follow the coastline, the forest paths and the stories that make Salone feel like nowhere else.</p>
          <Link className="button button-light" href="#bookable-destinations">
            Find your next moment <ArrowUpRight size={17} />
          </Link>
        </div>
      </section>

      <section className="experience-intro page-width">
        <div>
          <span className="eyebrow">THE GOOD KIND OF DETOUR</span>
          <h2>Make room<br />for <em>wonder.</em></h2>
        </div>
        <div className="experience-intro-copy">
          <p>
            Some of the best travel memories don&apos;t fit neatly into an itinerary.
            Start with a little inspiration, then let the place lead the way.
          </p>
          <div className="highlight-list">
            {highlights.map((highlight) => (
              <span key={highlight.label}>{highlight.icon}{highlight.label}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="bookable-destinations page-width" id="bookable-destinations">
        <div className="section-heading">
          <div>
            <span className="eyebrow">PLAN A VISIT</span>
            <h2>Places to <em>experience.</em></h2>
            <p>Reserve a visit to a destination published by the Sierra Leone tourism team.</p>
          </div>
        </div>
        {destinations.length ? (
          <div className="bookable-destination-grid">
            {destinations.map((destination) => (
              <article className="bookable-destination-card" key={destination.id}>
                <div className="bookable-destination-image">
                  <Image
                    alt={destination.images?.[0]?.alt || destination.name}
                    className="experience-photo"
                    fill
                    sizes="(max-width: 700px) 90vw, (max-width: 1000px) 45vw, 33vw"
                    src={destination.images?.[0]?.url || "https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=1200&q=85"}
                    unoptimized
                  />
                </div>
                <div className="bookable-destination-copy">
                  <span>{destination.district} · Sierra Leone</span>
                  <h3>{destination.name}</h3>
                  <p>{destination.description}</p>
                  <DestinationVisitForm
                    destination={destination}
                    initialGuests={visitDestination === destination.id ? initialGuests : 2}
                    initialVisitDate={visitDestination === destination.id ? initialVisitDate : ""}
                  />
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="bookable-destinations-empty">There are no published destinations available to reserve yet. Check back after the tourism authority publishes destinations.</p>
        )}
      </section>

      <section className="experiences-section page-width" id="experiences">
        <div className="section-heading">
          <div>
            <span className="eyebrow">A FEW PLACES TO BEGIN</span>
            <h2>Out there, <em>waiting.</em></h2>
          </div>
          <span className="section-count">01 — 03</span>
        </div>
        <div className="experience-grid">
          {experiences.map((experience, index) => (
            <article className="experience-card" key={experience.name}>
              <div className="experience-image">
                <Image
                  alt={experience.imageAlt}
                  className="experience-photo"
                  fill
                  sizes="(max-width: 700px) 90vw, (max-width: 1000px) 45vw, 33vw"
                  src={experience.image}
                  unoptimized
                />
                <span className="experience-index">0{index + 1}</span>
              </div>
              <div className="experience-copy">
                <span className="experience-kind">{experience.kind} <span>·</span> {experience.location}</span>
                <h3>{experience.name}</h3>
                <p>{experience.description}</p>
                <Link
                  className="text-link"
                  href={`/hotels?destination=${encodeURIComponent(experience.location.split(",")[0])}`}
                >
                  Find a nearby stay <ArrowUpRight size={16} />
                </Link>
              </div>
            </article>
          ))}
        </div>
        <div className="experience-callout">
          <div>
            <span className="eyebrow eyebrow-light">MAKE YOUR OWN WAY</span>
            <h2>Take a little<br /><em>more time.</em></h2>
            <p>Find a comfortable base and let the next chapter unfold.</p>
          </div>
          <Link className="button button-light" href="/hotels">
            Explore places to stay <ArrowUpRight size={17} />
          </Link>
        </div>
      </section>
    </>
  );
}
