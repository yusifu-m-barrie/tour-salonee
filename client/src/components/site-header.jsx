"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  BedDouble,
  CarFront,
  CircleHelp,
  Compass,
  MapPin,
  Menu,
  Plane,
  Ticket,
  X,
} from "lucide-react";

const links = [
  { href: "/hotels", label: "Stays", icon: BedDouble },
  { href: "/travel/flights", label: "Flights", icon: Plane },
  { href: "/travel/car-rental", label: "Car rental", icon: CarFront },
  { href: "/attractions", label: "Things to do", icon: Ticket },
  { href: "/travel/airport-transfers", label: "Airport transfers", icon: MapPin },
];

export default function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setMenuOpen(false), [pathname]);

  if (pathname.startsWith("/admin") || pathname === "/authority" || pathname === "/workspace") return null;

  return (
    <header className="site-header site-header-market">
      <div className="header-top page-width">
        <Link className="brand" href="/" aria-label="Tour Salone home">
          <span className="brand-mark" aria-hidden="true">
            <Compass size={23} strokeWidth={1.8} />
          </span>
          <span className="brand-copy">
            <strong>tour salone</strong>
            <small>FIND YOUR SIERRA LEONE</small>
          </span>
        </Link>

        <button
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          className="menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          type="button"
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>

        <div className="header-utilities">
          <span className="header-locale">
            <span aria-label="Sierra Leone flag" className="sierra-flag" role="img"><i /><i /><i /></span>
            <span>Sierra Leone · SLE</span>
          </span>
          <Link className="header-help" href="/help"><CircleHelp size={17} /> Help</Link>
          <Link className="header-property-link" href="/admin/login">List your property <ArrowUpRight size={14} /></Link>
          <Link className="header-account-link" href="/account?mode=register">Register</Link>
          <Link className="header-account-link" href="/account?mode=signin">Sign in</Link>
        </div>
      </div>

      <div className={`header-bottom${menuOpen ? " is-open" : ""}`}>
        <nav aria-label="Travel services" className="main-nav page-width">
          {links.map((link) => {
            const Icon = link.icon;
            const isActive = link.href === "/hotels"
              ? pathname.startsWith("/hotels")
              : link.href === "/attractions"
                ? pathname.startsWith("/attractions")
                : pathname.startsWith(link.href);

            return (
              <Link
                aria-current={isActive ? "page" : undefined}
                className={isActive ? "is-current" : ""}
                href={link.href}
                key={link.href}
                onClick={() => setMenuOpen(false)}
              >
                <Icon aria-hidden="true" size={17} />
                {link.label}
              </Link>
            );
          })}
          <div className="header-mobile-utilities">
            <Link href="/help" onClick={() => setMenuOpen(false)}><CircleHelp size={15} /> Help</Link>
            <Link href="/admin/login" onClick={() => setMenuOpen(false)}>List your property</Link>
            <Link href="/account?mode=register" onClick={() => setMenuOpen(false)}>Register</Link>
            <Link href="/account?mode=signin" onClick={() => setMenuOpen(false)}>Sign in</Link>
          </div>
          <Link className="nav-cta" href="/hotels" onClick={() => setMenuOpen(false)}>
            Explore Sierra Leone <ArrowUpRight size={15} />
          </Link>
        </nav>
      </div>
    </header>
  );
}
