import PlacesExplorer from "../../components/places-explorer";
import { getPublishedDestinations } from "../../lib/destination-data";
import { placeFilters } from "../../lib/place-filters";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Islands",
  description: "Islands in Sierra Leone, including the Banana Islands, Bunce Island, Sherbro, Tiwai and the Turtle Islands.",
};

export default async function IslandsPage({ searchParams }) {
  const filters = placeFilters(await searchParams);
  return (
    <div className="places-page page-width">
      <h1>Islands</h1>
      <p className="places-intro">Every island is reached by boat. Arrange the crossing before you set off, and check the weather in the rainy season.</p>
      <PlacesExplorer category="island" places={await getPublishedDestinations()} {...filters} />
    </div>
  );
}
