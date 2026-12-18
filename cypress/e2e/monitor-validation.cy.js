describe('monitor validation', () => {

  // pre-configured method that adds a monitor of a given ip
  Cypress.Commands.add('addMonitor', (ip) => {
    cy.get('#ip-input').clear()
    cy.get('#ip-input').type(ip)
    cy.get('#add-monitor-btn').click()
  })

  // pull up the site before each check
  beforeEach(() => {
    cy.visit('http://localhost:3000')
  })

  // ensures that the test is running without any existing monitors (for consistency)
  it('starts with no monitors', () => {
    cy.get('#monitors')
      .should('exist')
      .should('be.empty')
  })

  // creates a monitor and ensures it's displayed
  it('monitors can be created', () => {
    const ip = "127.0.0.1"
    cy.addMonitor(ip)
    cy.get('#monitors')
      .find('.monitor')
      .should('have.length', 1)
      .first()
      .find('h3')
      .should('have.text', ip)
  })

  // reads for the monitor that was created (since it's a different task, it separatelly pulls the site)
  it('monitors stay after reload', () => {
    const ip = "127.0.0.1"
    cy.get('#monitors')
      .find('.monitor')
      .should('have.length', 1)
      .first()
      .find('h3')
      .should('have.text', ip)
  })

  // removes the monitor and ensures it's gone
  it('monitors can be removed', () => {
    cy.get('#monitors')
      .find('.monitor')
      .first()
      .find('.remove-monitor-btn')
      .click()
    cy.get('#monitors')
      .should('be.empty')
  })

  // adds a monitor. waits 6 seconds for hte 5 second interval. ensures there's a segment
  it('monitors remember uptime history', () => {
    const ip = "8.8.8.8"
    cy.addMonitor(ip)
    cy.wait(6000)
    cy.get('#monitors')
      .find('.monitor')
      .first()
      .find('#uptimeBar')
      .find('.segment')
      .its('length')
      .as('oldSegmentLength')
    cy.get('#monitors')
      .find('.monitor')
      .first()
      .find('.remove-monitor-btn')
      .click()
    cy.addMonitor(ip)
    cy.get('#monitors')
      .find('.monitor')
      .first()
      .find('#uptimeBar')
      .find('.segment')
      .its('length')
      .as('newSegmentLength')
    cy.get('@oldSegmentLength').then((oldSegmentLength) => {
      cy.get('@newSegmentLength').should('eq', oldSegmentLength)
    })
  })
})