# Buyable mapping — BUYMAP/1.0

`src/commerce/buyable-mapping.js` is the buyable layer over the canonical
public shelf (77 SKUs). It invents no SKU, price, or checkout:

- Every shelf SKU maps to one cluster (audit/monitor, agency white-label,
  done-for-you fix, citation monitor, hosted agent, hosted RAG, brand
  monitor, MCP credits, instant security, instant content/brand,
  professional build, enterprise kickoff, frontier protocol, industry OS,
  dropship desk) with an entry SKU whose checkout is the cluster bundle path.
- Each SKU row carries list price, live price, the `pricing-floors.js`
  payable floor for its category, BTC payable price, a sample link
  (`/samples/<category>`, or the `/samples` index for cheaper offers
  without a category sample), the service page, and the shelf card's own
  `/checkout/?plan=<sku>` link.
- Founding-assisted delivery (monitors, agency, DFY, hosted/RAG, brand,
  MCP credits, professional builds, enterprise kickoff, dropship desk) is
  labelled as operator-reviewed, never as fully automated.
- Completed customer/support modules (`module-duty.js`) buy through the
  shelf bundle path; a module file is not sold as a separate SKU.
- Prototypes, dormant/shim/alias/virtual/absent census rows, unfinished
  placeholders, and quantum-named modules get no fake SKU and no
  checkout: waitlist/quote only via `/enterprise#enterprise-contact`.
  Contract figures (platform license, acquisition, private cloud, …)
  are quote-only with the enterprise kickoff as the payable bundle path;
  free tools stay free.

`sheet()` returns the full mapping, `audit()` proves price >= floor,
sample/checkout link patterns, founding labels, and that no prototype or
quote-only row opens a cart. `routeHandler` is ready for the registry
front to publish (e.g. `GET /api/buyable-mapping`); this layer deliberately
does not edit the registry page front or any checkout/pricing code.
