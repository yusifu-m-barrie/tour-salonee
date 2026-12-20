import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { hotels, places } from "../data/places.js";
import { photoCredits } from "../data/photo-credits.js";
import { validatePropertyInput } from "./property-data.js";
import { filterPlaces, filterStays, matchesSearch, stayHasAmenity } from "./search.js";
import { validateDestinationInput } from "./tms-data.js";

const names = (items) => items.map((item) => item.name);
const lodge = { id: "lodge", name: "Lodge", city: "Freetown", location: "Hill Station", category: "Guest houses", price: 500, currency: "SLE", rating: 4, amenities: ["Swimming pool", "Free parking"], maxGuests: 3, availableUnits: 1 };
const villa = { id: "villa", name: "Villa", city: "Tokeh", location: "Tokeh Beach", category: "Beach stays", price: 90, currency: "USD", rating: 4.8, amenities: [], availableUnits: 4 };
const unpriced = { id: "unpriced", name: "Unpriced", city: "Tokeh", location: "Tokeh Beach", category: "Hotels", price: 0, currency: "SLE", amenities: [], featured: true };
const stays = [lodge, villa, unpriced];

test("search ignores case, punctuation, filler words and word order", () => {
  assert.ok(matchesSearch("beach TOKEH", ["Tokeh Beach"]));
  assert.ok(matchesSearch("hotels in Freetown, Sierra Leone", ["Roy's Hotel", "Freetown"]));
  assert.ok(matchesSearch("roys", ["Roy's Hotel"]));
  assert.ok(!matchesSearch("tokeh kenema", ["Tokeh Beach"]));
});

test("River No. 2 is found however it is typed", () => {
  for (const query of ["river no 2", "River No. 2", "river number two", "number 2 river"]) {
    assert.deepEqual(names(filterPlaces(places, { query, category: "beach" })).includes("River Number Two Beach"), true, query);
  }
});

test("places filter by type and district together", () => {
  const islands = filterPlaces(places, { category: "island", district: "Bonthe" });
  assert.deepEqual(names(islands).sort(), ["Sherbro Island and Bonthe", "Turtle Islands"]);
});

test("amenity filters match the wording used by the admin form", () => {
  assert.ok(stayHasAmenity(lodge, "Pool"));
  assert.ok(stayHasAmenity(lodge, "Parking"));
  assert.deepEqual(names(filterStays(stays, { amenities: ["Pool", "Parking"] })), ["Lodge"]);
});

test("a budget only compares listings that have a rate in that currency", () => {
  assert.deepEqual(names(filterStays(stays, { maxPrice: "600", currency: "SLE" })), ["Lodge"]);
  assert.deepEqual(names(filterStays(stays, { minPrice: "600", currency: "SLE" })), []);
});

test("price sorting puts listings without a rate last", () => {
  assert.deepEqual(names(filterStays(stays, { sortBy: "price-low" })), ["Villa", "Lodge", "Unpriced"]);
  assert.deepEqual(names(filterStays(stays, { sortBy: "price-high" })), ["Lodge", "Villa", "Unpriced"]);
});

test("guests, rooms and booked dates rule out places that are too small or full", () => {
  assert.deepEqual(names(filterStays(stays, { guests: 4, rooms: 1 })), ["Unpriced", "Villa"]);
  assert.deepEqual(names(filterStays(stays, { guests: 4, rooms: 2 })), ["Unpriced", "Villa"]);
  assert.deepEqual(names(filterStays([{ ...lodge, availableUnits: 0 }], {})), []);
});

test("seeded places and hotels are valid, and every photo exists and is credited", () => {
  for (const place of places) {
    assert.equal(validateDestinationInput({ ...place, status: "published" }).error, undefined, place.name);
  }
  for (const hotel of hotels) {
    assert.equal(validatePropertyInput({ ...hotel, price: 0, currency: "SLE", status: "published" }).error, undefined, hotel.name);
  }
  for (const { url } of [...places, ...hotels].flatMap((item) => item.images)) {
    assert.ok(existsSync(new URL(`../../public${url}`, import.meta.url)), url);
    assert.ok(photoCredits[url]?.author && photoCredits[url]?.licence && photoCredits[url]?.source, url);
  }
});
