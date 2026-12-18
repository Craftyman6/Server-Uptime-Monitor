import { expect, use } from "chai";
import chaiHttp, { request } from "chai-http";
import server from "../server.js";

use(chaiHttp);

describe("Monitor CRUD functions", function () {
    // ensures that the test is running without any existing monitors (for consistency)
    it("starts with an empty monitor list", function (done) {
        request.execute(server)
            .get('/api/monitor')
            .end((err, res) => {
                expect(err).to.equal(null);
                expect(res.body).to.be.an('array').that.is.empty;
                done();
            })
    })

    // creates a monitor and ensures it's there
    it("can create monitors", function (done) {
        request.execute(server)
            .post('/api/monitor?ip=8.8.8.8')
            .end((err, res) => {
                expect(err).to.equal(null);
                expect(res.body).to.be.a('object');
                expect(res.body.monitoring).to.equal(true);
            })
        
        request.execute(server)
            .get('/api/monitor')
            .end((err, res) => {
                expect(err).to.equal(null);
                expect(res.body).to.be.an('array').that.is.not.empty;
                expect(res.body[0]).to.equal('8.8.8.8');
                done();
            })
    })

    // waits 6 seconds for the monitor to ping. checks for the segments in the monitor's history
    it("can read monitor segments", async function () {
        this.timeout(10000);
        await new Promise(resolve => setTimeout(resolve, 6000));

        request.execute(server)
            .get('/api/history?ip=8.8.8.8')
            .end((err, res) => {
                expect(err).to.equal(null);
                expect(res.body).to.be.an('object').that.is.not.empty;
                expect(res.body.monitoring).to.equal(true);
                expect(res.body.history).to.be.an('array').that.is.not.empty;
            })
    })

    // removes the monitor. ensure's it's gone
    it("can remove/disable monitors", function (done) {
        request.execute(server)
            .delete('/api/monitor?ip=8.8.8.8')
            .end((err, res) => {
                expect(err).to.equal(null);
                expect(res.body).to.be.a('object');
                expect(res.body.monitoring).to.equal(false);
            })
        
        request.execute(server)
            .get('/api/monitor')
            .end((err, res) => {
                expect(err).to.equal(null);
                expect(res.body).to.be.an('array').that.is.empty;
                done();
            })
    })
});