"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { AUTH_HOST, assertDemoEnvironment } = require("./service.cjs");

const fixtureRun = `fictional-${randomUUID()}`;

async function signIn(label, google = true) {
  assertDemoEnvironment();
  const identity = `${fixtureRun}-${label}`;
  const action = google ? "signInWithIdp" : "signUp";
  const body = google ? {
    requestUri: `http://${AUTH_HOST}`,
    postBody: new URLSearchParams({ providerId: "google.com", id_token: JSON.stringify({
      sub: identity, email: `${identity}@example.invalid`, email_verified: true
    }) }).toString(),
    returnSecureToken: true
  } : { returnSecureToken: true };
  const response = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:${action}?key=fake-api-key`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  assert.equal(response.status, 200, `Fictional ${label} login failed`);
  const { localId, idToken } = await response.json();
  return { uid: localId, token: idToken };
}

module.exports = { signIn };
