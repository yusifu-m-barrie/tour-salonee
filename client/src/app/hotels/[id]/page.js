import { cookies } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Check, MapPin, Star } from "lucide-react";
import PropertyReservationForm from "../../../components/property-reservation-form";
import PhotoCredit from "../../../components/photo-credit";
import FavoriteButton from "../../../components/favorite-button";
import { formatPrice } from "../../../data/format-price";
import { getViewer } from "../../../lib/admin-auth";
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
  const viewer = propertyDatabaseIsConfigured ? await getViewer(await cookies()) : "guest";
  const text = (key) => (typeof query?.[key] === "string" ? query[key] : "");
  const count = (key, fallback) => (Number.isInteger(Number(text(key))) && Number(text(key)) > 0 ? Math.min(Number(text(key)), 100) : fallback);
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
      </div>
      {photos[0].url.startsWith("/places/") && <p className="gallery-note">{photos[0].alt}. <PhotoCredit url={photos[0].url} /></p>}

      <div className="detail-highlights">
        <div><Star fill="currentColor" size={16} /><span><strong>{typeof stay.rating === "number" ? stay.rating.toFixed(1) : "New listing"}</strong><small>{stay.reviews || 0} guest reviews</small></span></div>
        <div><MapPin size={17} /><span><strong>{stay.city}</strong><small>Sierra Leone</small></span></div>
        <div><Check size={17} /><span><strong>{stay.category}</strong><small>Find a stay that suits your trip</small></span></div>
      </div>

      <div className="detail-content">
        <div className="detail-description">
          <h2>Make room for<br />the good parts.</h2>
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
          {!propertyDatabaseIsConfigured && <div className="preview-notice detail-notice">
            This is an illustrative stay preview. Connect PostgreSQL and publish verified property content through the admin dashboard.
          </div>}
        </div>
        <aside className="detail-booking-card" id="book">
          <h2>Book your stay.</h2>
          <div className="detail-price">{stay.roomTypes?.length > 1 && <span>From </span>}<strong>{formatPrice(stay.price, stay.currency)}</strong>{stay.price > 0 && <span> / night</span>}</div>
          {stay.price > 0 ? (
          <PropertyReservationForm
            enabled={propertyDatabaseIsConfigured && Boolean(stay.adminId)}
            initial={{ checkIn: text("checkIn"), checkOut: text("checkOut"), guests: count("guests", 2), rooms: count("rooms", 1), room: text("room"), notes: text("notes").slice(0, 500) }}
            stay={stay}
            viewer={viewer}
          />
          ) : <p>This hotel has not confirmed its rate with Tour Salone, so it cannot be booked here yet. Please contact the hotel directly.</p>}
        </aside>
      </div>

      <section className="detail-area-card">
        <div className="detail-area-mark"><MapPin size={20} /></div>
        <div>
          <h2>See more of {stay.city}.</h2>
          <p>Browse other stays in the area and discover what else is nearby.</p>
        </div>
        <Link className="button button-light" href={`/hotels?destination=${encodeURIComponent(stay.city)}`}>
          Explore {stay.city} <ArrowUpRight size={16} />
        </Link>
      </section>

      <section className="nearby-section">
        <div>
          <h2>More around {stay.city}.</h2>
        </div>
        <Link className="text-link" href={`/hotels?destination=${encodeURIComponent(stay.city)}`}>
          Browse nearby stays <ArrowUpRight size={16} />
        </Link>
      </section>
    </article>
  );
}
