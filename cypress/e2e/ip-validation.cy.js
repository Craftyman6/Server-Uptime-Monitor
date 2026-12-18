describe('ip validation', () => {
  // pull up the site before each check
  beforeEach(() => {
    cy.visit('http://localhost:3000')
  })

  // just check if the basic components are there
  it('has ip components', () => {
    cy.get('#ip-input').should('exist')
    cy.get('#ip-validity').should('exist')
  })

  // checking the validity display on if it updates correctly in the first place
  it('responds correctly to basic ips', () => {
    cy.get('#ip-input').type('0.0.0.0')
    cy.get('#ip-validity').should('have.text', 'Valid IP format')
    cy.get('#ip-input').clear()
    cy.get('#ip-input').type('hi')
    cy.get('#ip-validity').should('have.text', 'Enter a URL or IP address, then click Ping.')
  })

  // tests a bunch of ip formats to see if they give their expected response
  it('handles IP formats correctly', () => {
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
      cy.get('#ip-input').clear()
      cy.get('#ip-input').type(ip)
      cy.get('#ip-validity').should(
        'have.text',
        validity ? 'Valid IP format' : 'Enter a URL or IP address, then click Ping.'
      )
    })
  })
})