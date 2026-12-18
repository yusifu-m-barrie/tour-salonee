"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";

export default function Newsletter() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  function submit(event) {
    event.preventDefault();
    setMessage("Thanks for your interest — newsletter sign-up will be available soon.");
    setEmail("");
  }

  return (
    <section aria-labelledby="newsletter-title" className="newsletter">
      <div>
        <span className="eyebrow eyebrow-light">A little Salone in your inbox</span>
        <h2 id="newsletter-title">Good places.<br />Good stories.</h2>
        <p>Get thoughtful travel notes and new corners of Sierra Leone to explore.</p>
      </div>
      <form className="newsletter-form" onSubmit={submit}>
        <label className="visually-hidden" htmlFor="newsletter-email">Your email address</label>
        <input
          autoComplete="email"
          id="newsletter-email"
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Your email address"
          required
          type="email"
          value={email}
        />
        <button aria-label="Join the newsletter" type="submit">
          <ArrowUpRight size={19} />
        </button>
        <span aria-live="polite" className="newsletter-message">{message}</span>
      </form>
      <div aria-hidden="true" className="newsletter-stamp">SALONE<br /><span>WEST AFRICA</span></div>
    </section>
  );
}
