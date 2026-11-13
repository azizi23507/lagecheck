# Clickable prototype

`index.html` is one self-contained file: open it in a browser, no server needed.
It uses real API output for the three demo addresses (Leopoldstraße 50, Siegfriedstraße 11, Herzogstraße 61) and real OpenStreetMap geometry of Schwabing.

Shows: address suggestions, 4 business types, score with walking minutes, reasons that highlight places on the map, factor explanations, scores around the address (better spots nearby), compare two addresses, match an empty shop, PDF via the browser print dialog.

It is the design reference for the React app in `frontend/`. The React app should call the real API (`docs/api.md`) instead of embedded data.
