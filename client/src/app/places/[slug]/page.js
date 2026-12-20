import { cookies } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import DestinationVisitForm from "../../../components/destination-visit-form";
import PhotoCredit from "../../../components/photo-credit";
import PlaceCard from "../../../components/place-card";
import { PLACE_CATEGORIES } from "../../../data/places";
import { getViewer } from "../../../lib/admin-auth";
import { getPublishedDestinations } from "../../../lib/destination-data";

export const dynamic = "force-dynamic";

async function findPlace(params) {
  const { slug } = await params;
  const places = await getPublishedDestinations();
  return { places, place: places.find((item) => item.slug === slug) };
}

export async function generateMetadata({ params }) {
  const { place } = await findPlace(params);
  return { title: place ? place.name : "Place not found", description: place?.description };
}

export default async function PlacePage({ params, searchParams }) {
  const { place, places } = await findPlace(params);
  if (!place) notFound();
  const query = await searchParams;
  const category = PLACE_CATEGORIES[place.category];
  const photos = place.images.slice(0, 3);
  const others = places.filter((item) => item.category === place.category && item.slug !== place.slug).slice(0, 3);
  const guests = Number(query?.guests);

  return (
    <article className="place-page page-width">
      <nav aria-label="Breadcrumb" className="detail-breadcrumb">
        <Link href="/">Home</Link><span>/</span><Link href={category.href}>{category.plural}</Link><span>/</span><span>{place.name}</span>
      </nav>
      <h1>{place.name}</h1>
      <p className="detail-location"><MapPin size={16} /> {place.district}</p>

      {photos.length > 0 && (
        <div className={`place-gallery has-${photos.length}`}>
          {photos.map((photo, index) => (
            <figure key={photo.url}>
              <Image alt={photo.alt || place.name} fill priority={index === 0} sizes="(max-width: 760px) 100vw, 60vw" src={photo.url} unoptimized />
              <PhotoCredit url={photo.url} />
            </figure>
          ))}
        </div>
      )}

      <div className="place-body">
        <div>
          <h2>About {place.name}</h2>
          <p>{place.description}</p>
          <p className="place-nearby">
            <Link className="text-link" href={`/hotels?destination=${encodeURIComponent(place.staySearch)}`}>Find a place to stay nearby</Link>
          </p>
        </div>
        <aside className="place-visit">
          <h2>Plan a visit</h2>
          {place.id ? (
            <DestinationVisitForm
              destination={place}
              viewer={await getViewer(await cookies())}
              initialGuests={Number.isInteger(guests) && guests > 0 ? Math.min(guests, 100) : 2}
              initialVisitDate={typeof query?.visitDate === "string" ? query.visitDate : ""}
            />
          ) : <p>Visits can be booked once the database is connected.</p>}
        </aside>
      </div>

      {others.length > 0 && (
        <section className="place-more">
          <h2>More {category.plural.toLowerCase()}</h2>
          <div className="place-grid">{others.map((item) => <PlaceCard key={item.slug} place={item} />)}</div>
        </section>
      )}
    </article>
  );
}
