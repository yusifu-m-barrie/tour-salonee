"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, Pause, Play } from "lucide-react";
import PhotoCredit from "./photo-credit";

const SECONDS_PER_PHOTO = 7;

export default function HeroSlider({ slides }) {
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  // The slide stays put while someone is reading it or about to press its button.
  const [held, setHeld] = useState(false);
  // Photos are fetched one ahead of time, so the page does not load all of them at once.
  const [loaded, setLoaded] = useState(1);

  useEffect(() => {
    // People who ask their device for less motion get a still photo they can change themselves.
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    setLoaded((count) => Math.max(count, Math.min(current + 2, slides.length)));
    if (!playing || held || slides.length < 2) return undefined;
    const timer = setTimeout(() => setCurrent((current + 1) % slides.length), SECONDS_PER_PHOTO * 1000);
    return () => clearTimeout(timer);
  }, [current, held, playing, slides.length]);

  if (!slides.length) {
    return (
      <div className="hero-content page-width">
        <div className="hero-copy">
          <h1>Beaches, islands and places to stay</h1>
          <p>Search Sierra Leone by town, beach or island.</p>
        </div>
      </div>
    );
  }
  const slide = slides[current];

  return (
    <>
      <div aria-hidden="true" className="hero-slides">
        {slides.map((item, index) => (index < loaded || index === current) && (
          <Image
            alt=""
            className={index === current ? "is-current" : ""}
            fill
            key={item.image}
            priority={index === 0}
            sizes="100vw"
            src={item.image}
            style={{ objectPosition: item.position }}
            unoptimized
          />
        ))}
      </div>
      <div className="hero-content page-width">
        <div
          className="hero-copy"
          key={slide.slug}
          onBlur={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
        >
          <h1>{slide.title}</h1>
          <p>{slide.text}</p>
          <Link aria-label={`Book a visit to ${slide.name}`} className="hero-book" href={`/places/${slide.slug}#book`}><CalendarDays size={19} /> Book a visit</Link>
        </div>
      </div>
      <div className="hero-slider-bar page-width">
        <span className="hero-slide-caption">
          <PhotoCredit url={slide.image} />
        </span>
        {slides.length > 1 && (
          <span className="hero-slide-controls">
            {slides.map((item, index) => (
              <button aria-current={index === current} aria-label={`Show ${item.name}`} className="hero-dot" key={item.image} onClick={() => { setCurrent(index); setHeld(false); setPlaying(false); }} type="button" />
            ))}
            <button aria-label={playing ? "Pause the photos" : "Play the photos"} onClick={() => setPlaying(!playing)} type="button">
              {playing ? <Pause size={15} /> : <Play size={15} />}
            </button>
          </span>
        )}
      </div>
    </>
  );
}
