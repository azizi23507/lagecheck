// MapLibre with its styles and worker: by far the largest part of the app's code. MapView loads
// this file with import(), so it gets its own build file and the page shows without waiting for it.
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

// MapLibre finds its worker next to its own file, which a bundler moves, so say where it is.
maplibregl.setWorkerUrl(workerUrl);

export default maplibregl;
