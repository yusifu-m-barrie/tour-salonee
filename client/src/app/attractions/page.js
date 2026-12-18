import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Compass, Leaf, Waves } from "lucide-react";
import { experiences } from "../../data/stays";

export const metadata = {
  title: "Things to do",
  description: "Get inspired by coast, wildlife and culture across Sierra Leone.",
};

const highlights = [
  { icon: <Waves size={18} />, label: "Atlantic coastline" },
  { icon: <Leaf size={18} />, label: "Forest trails" },
  { icon: <Compass size={18} />, label: "Local discovery" },
];

export default function AttractionsPage() {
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
          <Link className="button button-light" href="#experiences">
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
