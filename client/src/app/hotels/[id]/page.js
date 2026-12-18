import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Check, MapPin, Star } from "lucide-react";
import PropertyReservationForm from "../../../components/property-reservation-form";
import FavoriteButton from "../../../components/favorite-button";
import { formatPrice } from "../../../data/format-price";
import { getPublicStayBySlug, propertyDatabaseIsConfigured } from "../../../lib/property-data";

export const dynamic = "force-dynamic";

function formatCheckin(value) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return new Intl.DateTimeFormat("en-SL", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  }
  return value;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const stay = await getPublicStayBySlug(id);
  return { title: stay ? stay.name : "Stay not found" };
}

export default async function StayDetailsPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const stay = await getPublicStayBySlug(id);
  if (!stay) notFound();
  const photos = stay.images?.length
    ? stay.images
    : [{ url: stay.image, alt: stay.imageAlt || stay.name }];

  return (
    <article className="detail-page page-width">
      <nav aria-label="Breadcrumb" className="detail-breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <Link href="/hotels">Sierra Leone</Link>
        <span>/</span>
        <Link href={`/hotels?destination=${encodeURIComponent(stay.city)}`}>{stay.city}</Link>
        <span>/</span>
        <span>{stay.name}</span>
      </nav>
      <div className="detail-heading">
        <div>
          <div className="detail-type-line">
            <span className="eyebrow">{stay.category.toUpperCase()}</span>
            {stay.featured && <span className="featured-property">Featured local stay</span>}
          </div>
          <h1>{stay.name}</h1>
          <p className="detail-location"><MapPin size={16} /><Link href={`/hotels?destination=${encodeURIComponent(stay.city)}`}>{stay.location}</Link><span>·</span><Link href={`/hotels?destination=${encodeURIComponent(stay.city)}`}>Explore the area</Link></p>
        </div>
        <div className="detail-heading-actions">
          {typeof stay.rating === "number" && (
            <span className="detail-rating">
              <span className="detail-rating-copy">{stay.rating >= 4.8 ? "Exceptional" : stay.rating >= 4.5 ? "Excellent" : "Very good"}<small>{stay.reviews || 0} guest reviews</small></span>
              <span className="detail-rating-score">{stay.rating.toFixed(1)}</span>
            </span>
          )}
          <FavoriteButton stayId={stay.id} />
        </div>
      </div>

      <div className={`detail-gallery${photos.length < 3 ? " detail-gallery-single" : ""}`}>
        <div className="detail-gallery-main">
          <Image
            alt={photos[0].alt || stay.name}
            className="detail-gallery-image"
            fill
            priority
            sizes="(max-width: 760px) 100vw, 58vw"
            src={photos[0].url}
            unoptimized
          />
        </div>
        {photos.length > 1 && (
          <div className={`detail-gallery-secondary${photos.length === 2 ? " has-one-photo" : ""}`}>
            {photos.slice(1, 3).map((photo, index) => (
              <div className="detail-gallery-tile" key={`${photo.url}-${index}`}>
                <Image
                  alt={photo.alt || `${stay.name} property photo ${index + 2}`}
                  className="detail-gallery-image"
                  fill
                  sizes="(max-width: 760px) 100vw, 30vw"
                  src={photo.url}
                  unoptimized
                />
              </div>
            ))}
          </div>
        )}
        <span className="gallery-caption">
          {propertyDatabaseIsConfigured ? "A FEEL FOR THE PLACE · PROPERTY PHOTOS" : "ILLUSTRATIVE PREVIEW PHOTOS"}
        </span>
      </div>

      <div className="detail-highlights">
        <div><Star fill="currentColor" size={16} /><span><strong>{typeof stay.rating === "number" ? stay.rating.toFixed(1) : "New listing"}</strong><small>{stay.reviews || 0} guest reviews</small></span></div>
        <div><MapPin size={17} /><span><strong>{stay.city}</strong><small>Western Area, Sierra Leone</small></span></div>
        <div><Check size={17} /><span><strong>{stay.category}</strong><small>Find a stay that suits your trip</small></span></div>
      </div>

      <div className="detail-content">
        <div className="detail-description">
          <span className="eyebrow">ABOUT THIS STAY</span>
          <h2>Make room for<br /><em>the good parts.</em></h2>
          <p>{stay.description}</p>
          <section aria-label="What this place offers" className="detail-amenities">
            <h3>What this place offers</h3>
          <div className="amenity-list">
            {(stay.amenities || []).map((amenity) => (
              <span key={amenity}><Check size={16} />{amenity}</span>
            ))}
          </div>
          </section>
          {(stay.checkInFrom || stay.checkOutBy || stay.maxGuests || stay.cancellationPolicy) && (
            <section aria-label="Property information" className="property-details">
              <h3>Before you go</h3>
              <dl>
                {stay.checkInFrom && <div><dt>Check-in</dt><dd>From {formatCheckin(stay.checkInFrom)}</dd></div>}
                {stay.checkOutBy && <div><dt>Check-out</dt><dd>By {formatCheckin(stay.checkOutBy)}</dd></div>}
                {stay.maxGuests && <div><dt>Guest capacity</dt><dd>Up to {stay.maxGuests} per room</dd></div>}
                {stay.cancellationPolicy && <div><dt>Cancellation terms</dt><dd>{stay.cancellationPolicy}</dd></div>}
              </dl>
            </section>
          )}
          <div className="preview-notice detail-notice">
            {propertyDatabaseIsConfigured
              ? "Property content is managed in the Tour Salone admin dashboard. Test reservations use the listed nightly rate and never collect payment."
              : "This is an illustrative stay preview. Connect PostgreSQL and publish verified property content through the admin dashboard."}
          </div>
        </div>
        <aside className="detail-booking-card">
          <span className="eyebrow">A STARTING POINT</span>
          <h2>Book your stay.</h2>
          <div className="detail-price"><strong>{formatPrice(stay.price, stay.currency)}</strong><span> / night</span></div>
          <p>Choose your dates and guest count to check availability and reserve this stay.</p>
          <PropertyReservationForm
            enabled={propertyDatabaseIsConfigured && Boolean(stay.adminId)}
            initialCheckIn={typeof query?.checkIn === "string" ? query.checkIn : ""}
            initialCheckOut={typeof query?.checkOut === "string" ? query.checkOut : ""}
            initialGuests={Number.isInteger(Number(query?.guests)) && Number(query?.guests) > 0 ? Math.min(Number(query.guests), 100) : 2}
            initialRooms={Number.isInteger(Number(query?.rooms)) && Number(query?.rooms) > 0 ? Math.min(Number(query.rooms), 100) : 1}
            stay={stay}
          />
          <div className="booking-assurance">
            <span><Check size={15} /> Availability checked when booking</span>
            <span><Check size={15} /> No payment collected in test mode</span>
          </div>
        </aside>
      </div>

      <section className="detail-area-card">
        <div className="detail-area-mark"><MapPin size={20} /></div>
        <div>
          <span className="eyebrow">EXPLORE THE NEIGHBOURHOOD</span>
          <h2>See more of <em>{stay.city}.</em></h2>
          <p>Browse other example stays around this destination and discover what else is nearby.</p>
        </div>
        <Link className="button button-light" href={`/hotels?destination=${encodeURIComponent(stay.city)}`}>
          Explore {stay.city} <ArrowUpRight size={16} />
        </Link>
      </section>

      <section className="nearby-section">
        <div>
          <span className="eyebrow">KEEP EXPLORING</span>
          <h2>More around <em>{stay.city}.</em></h2>
        </div>
        <Link className="text-link" href={`/hotels?destination=${encodeURIComponent(stay.city)}`}>
          Browse nearby stays <ArrowUpRight size={16} />
        </Link>
      </section>
    </article>
  );
}
