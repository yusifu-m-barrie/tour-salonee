import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, BedDouble, Compass, Leaf, ShieldCheck, TreePalm, Waves } from "lucide-react";
import BookingSearch from "../components/booking-search";
import HeroSlider from "../components/hero-slider";
import StayCard from "../components/stay-card";
import Newsletter from "../components/newsletter";
import { PLACE_CATEGORIES } from "../data/places";
import { getPublishedDestinations } from "../lib/destination-data";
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

const heroSlides = [
  { slug: "tokeh-beach", image: "/places/tokeh-beach-2.webp", position: "center 70%", title: "Spend the day at Tokeh Beach", text: "Pale sand, palm trees and fishing boats on the Freetown Peninsula." },
  { slug: "sherbro-island", image: "/places/sherbro-island-2.webp", position: "center 45%", title: "Explore the creeks of Sherbro Island", text: "Mangroves and the old timber houses of Bonthe, on Sierra Leone's largest island." },
  { slug: "river-number-two-beach", image: "/places/river-number-two-beach-3.webp", position: "center 60%", title: "Walk the white sand at River Number Two", text: "A river comes down from the forested hills and meets the Atlantic here." },
  { slug: "mount-bintumani", image: "/places/mount-bintumani-1.webp", position: "center 45%", title: "Climb Mount Bintumani", text: "At 1,945 metres, it is the highest mountain in Sierra Leone. Go with a local guide." },
  { slug: "lumley-beach", image: "/places/lumley-beach-3.webp", position: "center 55%", title: "Join the crowd at Lumley Beach", text: "Freetown's liveliest beach, with bars, restaurants and hotels across the road." },
  { slug: "tacugama-chimpanzee-sanctuary", image: "/places/tacugama-1.webp", position: "center 30%", title: "See the rescued chimpanzees at Tacugama", text: "A sanctuary in the forested hills above Freetown." },
];

const browse = [
  { name: "Beaches", href: "/beaches", image: "/places/tokeh-beach-2.webp", icon: <Waves size={17} /> },
  { name: "Hotels", href: "/hotels", image: "/places/atlantic-lumley-hotel.webp", icon: <BedDouble size={17} /> },
  { name: "Islands", href: "/islands", image: "/places/sherbro-island-2.webp", icon: <TreePalm size={17} /> },
  { name: "Nature and wildlife", href: "/attractions?type=nature", image: "/places/mount-bintumani-1.webp", icon: <Leaf size={17} /> },
];

export default async function HomePage() {
  const [stays, places] = await Promise.all([getPublicStays(), getPublishedDestinations()]);
  // A place taken off the site also leaves the slider, so its link never breaks.
  const slides = heroSlides.flatMap((slide) => {
    const place = places.find((item) => item.slug === slide.slug);
    return place ? [{ ...slide, name: place.name }] : [];
  });
  const withPhotos = places.filter((place) => place.images.length);
  const highlights = ["river-number-two-beach", "bunce-island", "tacugama-chimpanzee-sanctuary"]
    .map((slug) => withPhotos.find((place) => place.slug === slug))
    .filter(Boolean);
  const destinations = highlights.length === 3 ? highlights : withPhotos.slice(0, 3);
  const featuredStays = stays.filter((stay) => stay.featured).slice(0, 3);
  const visibleStays = featuredStays.length ? featuredStays : stays.slice(0, 3);

  return (
    <>
      <section className="hero marketplace-hero">
        <HeroSlider slides={slides} />
        <div className="hero-search-wrap page-width">
          <BookingSearch />
        </div>
      </section>

      <section className="property-type-section page-width">
        <div className="market-section-heading">
          <div><h2>Where to go.</h2></div>
          <Link className="text-link" href="/attractions">See every place <ArrowUpRight size={16} /></Link>
        </div>
        <div className="property-type-grid">
          {browse.map((type) => (
            <Link className="property-type-card" href={type.href} key={type.name}>
              <span className="property-type-image" style={{ backgroundImage: `url("${type.image}")` }} />
              <span className="property-type-label">{type.icon}<strong>{type.name}</strong></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="destination-section section-pad">
        <div className="page-width">
          <div className="section-heading market-section-heading">
            <div>
              <h2>See where Salone takes you.</h2>
            </div>
            <Link className="text-link" href="/attractions">
              Browse destinations <ArrowUpRight size={17} />
            </Link>
          </div>
          <div className="destination-grid">
            {destinations.map((destination, index) => (
              <Link
                className={`destination-card destination-card-${index + 1}`}
                href={`/places/${destination.slug}`}
                key={destination.slug}
              >
                <Image
                  alt={destination.images[0].alt || destination.name}
                  className="destination-image"
                  fill
                  sizes="(max-width: 700px) 90vw, (max-width: 1000px) 45vw, 33vw"
                  src={destination.images[0].url}
                  unoptimized
                />
                <span className="destination-shade" />
                <span className="destination-meta">{PLACE_CATEGORIES[destination.category]?.label}</span>
                <span className="destination-content">
                  <span>{destination.district}</span>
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
            <h2>Stays worth discovering.</h2>
          </div>
          <Link className="text-link" href="/hotels">
            See all available listings <ArrowUpRight size={17} />
          </Link>
        </div>
        {!propertyDatabaseIsConfigured && (
          <p className="inventory-note">These are example stays and rates. Connect a database to show real listings.</p>
        )}
        <div className="stay-grid">
          {visibleStays.map((stay) => (
            <StayCard featured key={stay.id} stay={stay} />
          ))}
        </div>
      </section>

      <section className="why-section">
        <div className="page-width why-inner">
          <div className="why-heading">
            <h2>Go beyond<br />the usual.</h2>
            <p>Good journeys are about more than the destination. They&apos;re about how a place makes you feel.</p>
          </div>
          <div className="reason-list">
            {reasons.map((reason) => (
              <article className="reason-item" key={reason.title}>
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
            alt="A painted wooden boat on the sand at River Number Two"
            className="story-image"
            fill
            sizes="(max-width: 800px) 100vw, 55vw"
            src="/places/river-number-two-beach-3.webp"
            unoptimized
          />
        </div>
        <div className="story-copy">
          <h2>Take the<br />scenic route.</h2>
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
