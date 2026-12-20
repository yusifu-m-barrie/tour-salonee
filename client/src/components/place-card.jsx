import Image from "next/image";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { PLACE_CATEGORIES } from "../data/places";

export default function PlaceCard({ place }) {
  const cover = place.images?.[0];
  return (
    <Link className="place-card" href={`/places/${place.slug}`}>
      <span className="place-card-image">
        {cover
          ? <Image alt={cover.alt || place.name} fill sizes="(max-width: 700px) 90vw, (max-width: 1000px) 45vw, 33vw" src={cover.url} unoptimized />
          : <span className="place-card-empty">Photo to be added</span>}
      </span>
      <span className="place-card-copy">
        <strong>{place.name}</strong>
        <small><MapPin aria-hidden="true" size={13} /> {place.district} <span className="place-card-type">{PLACE_CATEGORIES[place.category]?.label}</span></small>
        <span className="place-card-text">{place.description}</span>
      </span>
    </Link>
  );
}
