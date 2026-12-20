import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <section className="not-found page-width">
      <span className="not-found-mark"><Compass size={29} /></span>
      <h1>We can&apos;t find<br />that place.</h1>
      <p>The page may have moved. Let&apos;s get you back to somewhere good.</p>
      <Link className="button button-dark" href="/hotels"><ArrowLeft size={16} /> Browse stays</Link>
    </section>
  );
}
