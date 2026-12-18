import "./globals.css";
import SiteHeader from "../components/site-header";
import SiteFooter from "../components/site-footer";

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
    <html data-scroll-behavior="smooth" lang="en">
      <body>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
