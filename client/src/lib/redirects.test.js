import assert from "node:assert/strict";
import test from "node:test";
import { USER_ROLES } from "./access-control.js";
import { homePathForRole, safeRedirectPath } from "./redirects.js";

test("redirects stay on this site", () => {
  assert.equal(safeRedirectPath("/hotels/demo?guests=2"), "/hotels/demo?guests=2");
  for (const value of ["//evil.test", "/\\evil.test", "https://evil.test", "", undefined, ["/a"]]) {
    assert.equal(safeRedirectPath(value), "");
  }
});

test("each role lands on its own workspace", () => {
  assert.equal(homePathForRole(USER_ROLES.superAdmin), "/admin");
  assert.equal(homePathForRole(USER_ROLES.authorityAdmin), "/authority");
  assert.equal(homePathForRole(USER_ROLES.destinationManager), "/authority");
  assert.equal(homePathForRole(USER_ROLES.tourOperator), "/workspace");
  assert.equal(homePathForRole(USER_ROLES.tourist), "/workspace");
});
