"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Compass } from "lucide-react";

export default function SiteFooter() {
  const pathname = usePathname();

  if (pathname.startsWith("/admin") || pathname === "/authority" || pathname === "/workspace") return null;

  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Link className="brand brand-light" href="/">
            <span className="brand-mark" aria-hidden="true">
              <Compass size={22} strokeWidth={1.8} />
            </span>
            <span className="brand-copy">
              <strong>tour salone</strong>
              <small>Find your Sierra Leone</small>
            </span>
          </Link>
          <p>For the roads less travelled, the stories worth sharing, and the places that stay with you.</p>
        </div>
        <div className="footer-links">
          <span className="footer-label">Discover</span>
          <Link href="/beaches">Beaches</Link>
          <Link href="/hotels">Hotels</Link>
          <Link href="/islands">Islands</Link>
          <Link href="/attractions">Things to do</Link>
          <Link href="/photo-credits">Photo credits</Link>
        </div>
        <div className="footer-note">
          <span className="footer-label">A little more Salone</span>
          <p>Travel thoughtfully. Meet warmly. Leave only good stories behind.</p>
          <Link className="footer-explore" href="/attractions">
            Start exploring <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Tour Salone</span>
        <span>Made for curious travellers.</span>
      </div>
    </footer>
  );
}
