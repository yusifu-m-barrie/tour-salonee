import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import FavoriteButton from "./favorite-button";
import { formatPrice } from "../data/format-price";

export default function StayCard({ stay, featured = false, viewMode = "grid", search = "" }) {
  const href = `/hotels/${stay.id}${search ? `?${search}` : ""}`;
  const isList = viewMode === "list";

  return (
    <article className={`stay-card${featured ? " stay-card-featured" : ""}${isList ? " stay-card-list" : ""}`}>
      <Link aria-label={`View ${stay.name}`} className="stay-image-link" href={href}>
        <div className="stay-image">
          <Image
            alt={stay.imageAlt}
            className="stay-photo"
            fill
            sizes="(max-width: 700px) 90vw, (max-width: 1100px) 45vw, 30vw"
            src={stay.image}
            unoptimized
          />
          <span className="stay-type">{stay.category}</span>
        </div>
      </Link>
      <FavoriteButton stayId={stay.id} />
      <div className="stay-info">
        <div className="stay-heading">
          <div>
            <h3><Link href={href}>{stay.name}</Link></h3>
            <p className="stay-location"><MapPin size={14} />{stay.location}</p>
            {isList && (
              <span className="stay-distance">
                <MapPin size={12} /> {stay.city}, Sierra Leone
              </span>
            )}
          </div>
          {typeof stay.rating === "number" && (
            <span className="stay-rating">
              <span className="stay-rating-copy">{stay.rating >= 4.8 ? "Exceptional" : stay.rating >= 4.5 ? "Excellent" : "Very good"}<small>{stay.reviews || 0} guest reviews</small></span>
              <span className="stay-rating-score">{stay.rating.toFixed(1)}</span>
            </span>
          )}
        </div>
        {isList && (
          <div className="stay-feature-list">
            {(stay.amenities || []).slice(0, 4).map((amenity) => <span key={amenity}>{amenity}</span>)}
          </div>
        )}
        <div className="stay-card-bottom">
          <span className="stay-price">{stay.roomTypes?.length > 1 && <span>From </span>}<strong>{formatPrice(stay.price, stay.currency)}</strong> {stay.price > 0 && <span>/ night</span>}</span>
          <Link aria-label={`See details for ${stay.name}`} className="stay-arrow" href={href}>
            {isList ? <>View property <ArrowUpRight size={16} /></> : <ArrowUpRight size={18} />}
          </Link>
        </div>
      </div>
    </article>
  );
}
