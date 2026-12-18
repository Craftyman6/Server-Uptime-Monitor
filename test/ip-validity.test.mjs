import { expect, use } from "chai";
import chaiHttp, { request } from "chai-http";
import server from "../server.js";

use(chaiHttp);

describe("IP Validity", function () {
    // pings an ip and checks if it gives any response or not
    it("is capable of validating ips", function (done) {
        request.execute(server)
            .get('/api/ping')
            .query({ ip: "8.8.8.8" })
            .end((err, res) => {
                expect(err).to.equal(null);
                expect(res.status).to.equal(200);
                done();
            })
    })

    // pings an invalid ip and checks if it gives a bad response
    it("is capable of invalidating ips", function (done) {
        request.execute(server)
            .get('/api/ping')
            .query({ ip: "not an ip" })
            .end((err, res) => {
                expect(err).to.equal(null);
                expect(res.status).to.equal(400);
                done();
            })
    })

    // pings ips of various formats to see if they're respond in the expected way
    it("can validate ips of various formats", function (done) {
        const cases = [
            ['0.0.0.0', true],
            ['255.255.255.255', true],
            ['192.168.1.1', true],
            ['127.0.0.1', true],
            ['10.0.0.1', true],
            ['1.2.3.4', true],
            ['255.0.128.255', true],
            ['0.255.0.1', true],
            ['256.0.0.1', false],
            ['0.0.0.256', false],
            ['-1.2.3.4', false],
            ['1.2.3', false],
            ['1.2.3.4.5', false],
            ['1..3.4', false],
            ['0000.1.1.1', false],
            ['1.2.3.a', false]
        ]

        cases.forEach(([ip, validity]) => {
            request.execute(server)
            .get('/api/ping')
            .query({ ip: ip })
            .end((err, res) => {
                expect(err).to.equal(null);
                expect(res.status).to.equal(validity ? 200 : 400);
            })
        })
        done();
    })
});