"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";

const STORAGE_KEY = "tour-salone-favourites";

export default function FavoriteButton({ stayId }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const favourites = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    setSaved(favourites.includes(stayId));
  }, [stayId]);

  function toggleSaved(event) {
    event.preventDefault();
    event.stopPropagation();
    const favourites = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    const updated = saved
      ? favourites.filter((id) => id !== stayId)
      : [...new Set([...favourites, stayId])];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setSaved(!saved);
    window.dispatchEvent(new Event("tour-salone-favourites-updated"));
  }

  return (
    <button
      aria-label={saved ? "Remove from saved stays" : "Save this stay"}
      aria-pressed={saved}
      className={`favorite-button${saved ? " is-saved" : ""}`}
      onClick={toggleSaved}
      type="button"
    >
      <Heart fill={saved ? "currentColor" : "none"} size={18} />
    </button>
  );
}
