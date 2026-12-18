import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Building2, Compass, House, Leaf, ShieldCheck, Sparkles, Waves } from "lucide-react";
import BookingSearch from "../components/booking-search";
import StayCard from "../components/stay-card";
import Newsletter from "../components/newsletter";
import { destinations } from "../data/stays";
import { getPublicStays, propertyDatabaseIsConfigured } from "../lib/property-data";

export const dynamic = "force-dynamic";

const reasons = [
  {
    icon: <Compass size={21} />,
    title: "Made for discovery",
    description: "Find the coast, the green hills, and the places in between.",
  },
  {
    icon: <Leaf size={21} />,
    title: "Travel more thoughtfully",
    description: "Get closer to local places, people and experiences.",
  },
  {
    icon: <ShieldCheck size={21} />,
    title: "Plan with confidence",
    description: "Explore trip ideas and stay options, all in one place.",
  },
];

const propertyTypes = [
  {
    name: "Hotels",
    category: "Boutique hotels",
    image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=85",
    icon: <Building2 size={17} />,
  },
  {
    name: "Beach stays",
    category: "Beach stays",
    image: "https://images.unsplash.com/photo-1499793983690-e29da59ef1c2?auto=format&fit=crop&w=900&q=85",
    icon: <Waves size={17} />,
  },
  {
    name: "Island escapes",
    category: "Island escapes",
    image: "https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=900&q=85",
    icon: <Compass size={17} />,
  },
  {
    name: "Nature stays",
    category: "Nature stays",
    image: "https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=900&q=85",
    icon: <House size={17} />,
  },
];

export default async function HomePage() {
  const stays = await getPublicStays();
  const featuredStays = stays.filter((stay) => stay.featured).slice(0, 3);
  const visibleStays = featuredStays.length ? featuredStays : stays.slice(0, 3);

  return (
    <>
      <section className="hero marketplace-hero">
        <div className="hero-content page-width">
          <div className="hero-copy">
            <span className="hero-kicker"><span /> WELCOME TO TOUR SALONE</span>
            <h1>Find your next stay.</h1>
            <p>Search local places to stay and discover more of Sierra Leone.</p>
            <Link className="hero-link" href="/attractions">
              Get inspired for your trip <ArrowDown size={16} />
            </Link>
          </div>
          <div className="hero-aside">
            <span>GREEN · WHITE · BLUE</span>
            <span className="hero-aside-line" />
            <span>SIERRA LEONE, WEST AFRICA</span>
          </div>
        </div>
        <div className="hero-search-wrap page-width">
          <BookingSearch />
          <span className="sample-note">
            <Sparkles size={13} /> Search local stays and start planning your trip
          </span>
        </div>
      </section>

      <section className="marketplace-benefits page-width" aria-label="Why explore with Tour Salone">
        <article><span>01</span><strong>Find your kind of place</strong><p>Browse city stays, beach retreats and island escapes.</p></article>
        <article><span>02</span><strong>Explore Sierra Leone</strong><p>Discover destinations and experiences with local context.</p></article>
        <article><span>03</span><strong>Plan at your own pace</strong><p>Compare example listings and choose where to explore next.</p></article>
      </section>

      <section className="property-type-section page-width">
        <div className="market-section-heading">
          <div><span className="eyebrow">FIND YOUR FIT</span><h2>Browse by <em>stay type.</em></h2></div>
          <Link className="text-link" href="/hotels">See every stay <ArrowUpRight size={16} /></Link>
        </div>
        <div className="property-type-grid">
          {propertyTypes.map((type) => (
            <Link className="property-type-card" href={`/hotels?category=${encodeURIComponent(type.category)}`} key={type.name}>
              <span className="property-type-image" style={{ backgroundImage: `url("${type.image}")` }} />
              <span className="property-type-label">{type.icon}<strong>{type.name}</strong><ArrowUpRight size={15} /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="destination-section section-pad">
        <div className="page-width">
          <div className="section-heading market-section-heading">
            <div>
              <span className="eyebrow">POPULAR PLACES TO BEGIN</span>
              <h2>See where Salone <em>takes you.</em></h2>
            </div>
            <Link className="text-link" href="/hotels">
              Browse destinations <ArrowUpRight size={17} />
            </Link>
          </div>
          <div className="destination-grid">
            {destinations.map((destination, index) => (
              <Link
                className={`destination-card destination-card-${index + 1}`}
                href={`/hotels?destination=${encodeURIComponent(destination.name)}`}
                key={destination.name}
              >
                <Image
                  alt={destination.imageAlt}
                  className="destination-image"
                  fill
                  sizes="(max-width: 700px) 90vw, (max-width: 1000px) 45vw, 33vw"
                  src={destination.image}
                  unoptimized
                />
                <span className="destination-shade" />
                <span className="destination-meta">{destination.stays}</span>
                <span className="destination-content">
                  <span>{destination.region}</span>
                  <strong>{destination.name}</strong>
                </span>
                <span aria-hidden="true" className="destination-arrow"><ArrowUpRight size={19} /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="stays-section section-pad page-width">
        <div className="section-heading">
          <div>
            <span className="eyebrow">HANDPICKED FOR YOUR NEXT TRIP</span>
            <h2>Stays worth <em>discovering.</em></h2>
          </div>
          <Link className="text-link" href="/hotels">
            See all available listings <ArrowUpRight size={17} />
          </Link>
        </div>
        <p className="inventory-note">
        {propertyDatabaseIsConfigured
          ? "Property profiles are managed in the Tour Salone admin dashboard. Live availability and booking can be connected next."
          : "Illustrative stays and example rates — connect PostgreSQL and add your properties through the admin dashboard before launch."}
        </p>
        <div className="stay-grid">
          {visibleStays.map((stay) => (
            <StayCard featured key={stay.id} stay={stay} />
          ))}
        </div>
      </section>

      <section className="why-section">
        <div className="page-width why-inner">
          <div className="why-heading">
            <span className="eyebrow eyebrow-light">THE TOUR SALONE WAY</span>
            <h2>Go beyond<br />the <em>usual.</em></h2>
            <p>Good journeys are about more than the destination. They&apos;re about how a place makes you feel.</p>
          </div>
          <div className="reason-list">
            {reasons.map((reason, index) => (
              <article className="reason-item" key={reason.title}>
                <span className="reason-number">0{index + 1}</span>
                <span className="reason-icon">{reason.icon}</span>
                <div>
                  <h3>{reason.title}</h3>
                  <p>{reason.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="story-section page-width">
        <div className="story-image-wrap">
          <Image
            alt="A traveller looking out over a blue ocean from the shore"
            className="story-image"
            fill
            sizes="(max-width: 800px) 100vw, 55vw"
            src="https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=1400&q=85"
            unoptimized
          />
          <span className="story-caption">THE WESTERN PENINSULA · SALONE</span>
        </div>
        <div className="story-copy">
          <span className="eyebrow">FOLLOW YOUR CURIOSITY</span>
          <h2>Take the<br /><em>scenic route.</em></h2>
          <p>
            Meet the coast on its own time. Find a forest path. Stay for one
            more sunset. The best parts of Sierra Leone are waiting just
            beyond the itinerary.
          </p>
          <Link className="button button-dark" href="/attractions">
            Find things to do <ArrowUpRight size={17} />
          </Link>
        </div>
      </section>

      <div className="page-width newsletter-wrap">
        <Newsletter />
      </div>
    </>
  );
}
