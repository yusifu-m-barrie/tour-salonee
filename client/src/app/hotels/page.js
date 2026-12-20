import StaysExplorer from "../../components/stays-explorer";
import { getPublishedDestinations } from "../../lib/destination-data";
import { getPublicStays, propertyDatabaseIsConfigured } from "../../lib/property-data";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Hotels and places to stay",
  description: "Hotels, beach resorts and guest houses in Freetown, Tokeh, the Banana Islands and beyond.",
};

export default async function HotelsPage({ searchParams }) {
  const query = await searchParams;
  const text = (value) => (typeof value === "string" ? value : "");
  const [stays, places] = await Promise.all([
    getPublicStays({ checkIn: text(query.checkIn), checkOut: text(query.checkOut) }),
    getPublishedDestinations(),
  ]);
  const parseCount = (value, fallback) => {
    const count = Number.parseInt(value, 10);
    return Number.isInteger(count) && count > 0 && count <= 20 ? count : fallback;
  };

  return (
    <StaysExplorer
      initialCategory={typeof query.category === "string" ? query.category : ""}
      initialCheckIn={typeof query.checkIn === "string" ? query.checkIn : ""}
      initialCheckOut={typeof query.checkOut === "string" ? query.checkOut : ""}
      initialDestination={typeof query.destination === "string" ? query.destination : ""}
      initialGuests={parseCount(query.guests, 2)}
      initialRooms={parseCount(query.rooms, 1)}
      places={places}
      propertyDatabaseIsConfigured={propertyDatabaseIsConfigured}
      stays={stays}
    />
  );
}
