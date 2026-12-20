import PlacesExplorer from "../../components/places-explorer";
import { getPublishedDestinations } from "../../lib/destination-data";
import { placeFilters } from "../../lib/place-filters";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Beaches",
  description: "Beaches in Sierra Leone, from Lumley in Freetown to Tokeh, River Number Two and Bureh.",
};

export default async function BeachesPage({ searchParams }) {
  const filters = placeFilters(await searchParams);
  return (
    <div className="places-page page-width">
      <h1>Beaches</h1>
      <p className="places-intro">Most of the best-known beaches lie along the Freetown Peninsula, within a day trip of the capital.</p>
      <PlacesExplorer category="beach" places={await getPublishedDestinations()} {...filters} />
    </div>
  );
}
