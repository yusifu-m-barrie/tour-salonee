import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import "./globals.css";
import SiteHeader from "../components/site-header";
import SiteFooter from "../components/site-footer";

const headingFont = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-heading", display: "swap" });
const bodyFont = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata = {
  title: {
    default: "Tour Salone | Find your Sierra Leone",
    template: "%s | Tour Salone",
  },
  description:
    "Discover coastlines, stays and unforgettable experiences across Sierra Leone with Tour Salone.",
};

export default function RootLayout({ children }) {
  return (
    <html className={`${headingFont.variable} ${bodyFont.variable}`} data-scroll-behavior="smooth" lang="en">
      <body>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
