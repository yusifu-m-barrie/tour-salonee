import StaysExplorer from "../../components/stays-explorer";
import { getPublicStays, propertyDatabaseIsConfigured } from "../../lib/property-data";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Places to stay",
  description: "Explore preview stays across Freetown, Tokeh Beach and Sierra Leone.",
};

export default async function HotelsPage({ searchParams }) {
  const query = await searchParams;
  const stays = await getPublicStays();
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
      propertyDatabaseIsConfigured={propertyDatabaseIsConfigured}
      stays={stays}
    />
  );
}
