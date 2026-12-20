import assert from "node:assert/strict";
import test from "node:test";
import { addNights, peakUnits, roomsLeft, validateRoomTypes } from "./rooms.js";

const double = { name: "Standard double", bed: "double", price: "900", maxGuests: "2", units: "3" };

test("accepts room types, gives new rooms an id and keeps saved ids", () => {
  const { data, error } = validateRoomTypes([double]);
  assert.equal(error, undefined);
  assert.deepEqual({ ...data[0], id: "" }, { id: "", name: "Standard double", bed: "double", price: 900, maxGuests: 2, units: 3 });
  assert.equal(validateRoomTypes(data).data[0].id, data[0].id);
  assert.deepEqual(validateRoomTypes(undefined).data, []);
});

test("rejects incomplete, repeated and oversized room types", () => {
  assert.match(validateRoomTypes([{ ...double, bed: "hammock" }]).error, /bed type/i);
  assert.match(validateRoomTypes([{ ...double, bed: "toString" }]).error, /bed type/i);
  assert.match(validateRoomTypes([{ ...double, price: "" }]).error, /nightly price/i);
  assert.match(validateRoomTypes([{ ...double, units: 0 }]).error, /how many rooms/i);
  assert.match(validateRoomTypes([double, double]).error, /different name/i);
  assert.match(validateRoomTypes([{ ...double, units: 60 }, { ...double, name: "Twin", units: 60 }]).error, /100 rooms/i);
});

test("back-to-back stays use one room, overlapping stays use two", () => {
  const first = { checkIn: "2027-01-01", checkOut: "2027-01-03", units: 1 };
  const second = { checkIn: "2027-01-03", checkOut: "2027-01-05", units: 1 };
  assert.equal(peakUnits([first, second], "2027-01-01", "2027-01-05"), 1);
  assert.equal(peakUnits([first, { ...second, checkIn: "2027-01-02" }], "2027-01-01", "2027-01-05"), 2);
  assert.equal(peakUnits([first], "2027-01-03", "2027-01-05"), 0);
});

test("counts rooms left for each type and never more than the whole property", () => {
  const property = { inventoryUnits: 3, roomTypes: [{ id: "a", units: 1 }, { id: "b", units: 2 }] };
  const stay = { checkIn: "2027-01-01", checkOut: "2027-01-03" };
  assert.deepEqual(roomsLeft(property, [{ ...stay, units: 1, roomTypeId: "a" }], stay.checkIn, stay.checkOut), { total: 2, rooms: { a: 0, b: 2 } });
  // A reservation made before room types were entered still takes a room.
  assert.deepEqual(roomsLeft(property, [{ ...stay, units: 2, roomTypeId: null }], stay.checkIn, stay.checkOut), { total: 1, rooms: { a: 1, b: 1 } });
});

test("works out the check-out date from the number of nights", () => {
  assert.equal(addNights("2027-02-27", 3), "2027-03-02");
  assert.equal(addNights("", 3), "");
});
