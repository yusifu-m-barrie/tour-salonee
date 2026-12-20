import PlacesExplorer from "../../components/places-explorer";
import { getPublishedDestinations } from "../../lib/destination-data";
import { placeFilters } from "../../lib/place-filters";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Things to do",
  description: "Beaches, islands, wildlife and history across Sierra Leone.",
};

export default async function AttractionsPage({ searchParams }) {
  const filters = placeFilters(await searchParams);
  return (
    <div className="places-page page-width">
      <h1>Things to do</h1>
      <p className="places-intro">Beaches, islands, wildlife and history. Open a place to see its photos and reserve a visit.</p>
      <PlacesExplorer places={await getPublishedDestinations()} {...filters} />
    </div>
  );
}
