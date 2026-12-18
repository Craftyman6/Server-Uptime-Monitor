import { expect, use } from "chai";
import chaiHttp, { request } from "chai-http";
import express from "express";
import server from "../server.js";

use(chaiHttp);

const clientId = "test-google-client";

// stubs a generic, non-existant google user purely for testing
function createAuthAgent(claimOverrides = {}) {
    let nonce;
    let receivedCredential;
    const app = express();
    app.use(express.json());
    app.use("/api/auth", server.createAuthRouter({
        clientId,
        verifyToken: async credential => {
            receivedCredential = credential;
            return {
                sub: "test-google-user",
                email: "tester@example.test",
                email_verified: true,
                exp: Math.floor(Date.now() / 1000) + 3600,
                nonce,
                ...claimOverrides,
            };
        },
    }));

    return {
        agent: request.agent(app),
        getReceivedCredential: () => receivedCredential,
        setNonce: value => { nonce = value; },
    };
}

describe("Google user authentication functions", function () {
    let agent;

    afterEach(function () {
        agent?.close();
    });

    // gets config and ensures unauthenticated elements are returned correctly
    it("returns an unauthenticated config and nonce", async function () {
        const testAuth = createAuthAgent();
        agent = testAuth.agent;

        const response = await agent.get("/api/auth/config");

        expect(response.status).to.equal(200);
        expect(response.body.clientId).to.equal(clientId);
        expect(response.body.nonce).to.be.a("string").that.is.not.empty;
        expect(response.body.user).to.equal(null);
    });

    // logs in and ensures sessions information is present and correct
    it("creates a session for a verified user", async function () {
        const testAuth = createAuthAgent();
        agent = testAuth.agent;

        const config = await agent.get("/api/auth/config");
        testAuth.setNonce(config.body.nonce);
        const login = await agent
            .post("/api/auth/google")
            .send({ credential: "stub-google-token" });

        expect(login.status).to.equal(200);
        expect(login.body.ok).to.equal(true);
        expect(testAuth.getReceivedCredential()).to.equal("stub-google-token");

        const session = await agent.get("/api/auth/config");
        expect(session.body.user).to.deep.equal({
            id: "test-google-user",
            email: "tester@example.test",
        });
    });

    // attempts to log in without setting the nonce, and ensures that it gets rejected
    it("rejects a token with a mismatched nonce", async function () {
        const testAuth = createAuthAgent({ nonce: "incorrect-nonce" });
        agent = testAuth.agent;

        await agent.get("/api/auth/config");
        const login = await agent
            .post("/api/auth/google")
            .send({ credential: "stub-google-token" });

        expect(login.status).to.equal(401);
        expect(login.body.ok).to.not.equal(true);
    });

    // attempts to log in without setting an email, and ensures that it gets rejected
    it("rejects a token with an unverified email", async function () {
        const testAuth = createAuthAgent({ email_verified: false });
        agent = testAuth.agent;

        const config = await agent.get("/api/auth/config");
        testAuth.setNonce(config.body.nonce);
        const login = await agent
            .post("/api/auth/google")
            .send({ credential: "stub-google-token" });

        expect(login.status).to.equal(401);
    });

    // logs in then out of user, ensuring the logout function returns everything it should
    it("clears the session on logout", async function () {
        const testAuth = createAuthAgent();
        agent = testAuth.agent;

        const config = await agent.get("/api/auth/config");
        testAuth.setNonce(config.body.nonce);
        await agent.post("/api/auth/google").send({ credential: "stub-google-token" });

        const logout = await agent.post("/api/auth/logout").send({});
        const session = await agent.get("/api/auth/config");

        expect(logout.status).to.equal(200);
        expect(logout.body.ok).to.equal(true);
        expect(session.body.user).to.equal(null);
    });

});