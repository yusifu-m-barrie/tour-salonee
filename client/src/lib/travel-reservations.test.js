import assert from "node:assert/strict";
import test from "node:test";
import { nightsBetween, stayTotal, validateTravelReservationInput } from "./travel-reservations.js";

const destinationId = "36570248-993a-4a2d-90f3-0d85e7506f41";

test("validates a future accommodation reservation and calculates nights", () => {
  const result = validateTravelReservationInput({
    type: "accommodation",
    propertySlug: "tokeh-coast-retreat",
    checkIn: "2027-01-02",
    checkOut: "2027-01-05",
    guests: 2,
    units: 1,
  }, "2027-01-01");

  assert.equal(result.error, undefined);
  assert.equal(result.data.nights, 3);
  assert.equal(nightsBetween("2027-01-05", "2027-01-02"), 0);
});

test("multiplies the stay total by nights and rooms", () => {
  assert.equal(stayTotal(500, 3, 1), 1500);
  assert.equal(stayTotal(500, 3, 2), 3000);
});

test("rejects invalid dates, same-day stays and excessive guest counts", () => {
  const base = {
    type: "accommodation",
    propertySlug: "tokeh-coast-retreat",
    checkIn: "2027-01-02",
    checkOut: "2027-01-03",
    guests: 2,
    units: 1,
  };
  assert.match(validateTravelReservationInput({ ...base, checkIn: "2027-02-31" }, "2027-01-01").error, /valid check-in/i);
  assert.match(validateTravelReservationInput({ ...base, checkOut: "2027-01-02" }, "2027-01-01").error, /1 to 90 nights/i);
  assert.match(validateTravelReservationInput({ ...base, guests: 101 }, "2027-01-01").error, /guest count/i);
  assert.match(validateTravelReservationInput({ ...base, units: 101 }, "2027-01-01").error, /rooms or accommodation units/i);
});

test("validates published-destination visit request input", () => {
  const valid = validateTravelReservationInput({
    type: "destination_visit",
    destinationId,
    visitDate: "2027-01-02",
    guests: 3,
  }, "2027-01-01");
  const invalid = validateTravelReservationInput({
    type: "destination_visit",
    destinationId: "invalid",
    visitDate: "2027-01-02",
    guests: 3,
  }, "2027-01-01");

  assert.equal(valid.error, undefined);
  assert.equal(valid.data.guests, 3);
  assert.match(invalid.error, /published destination/i);
});
